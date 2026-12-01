// Shared pure calculations for the weekly recap, standings, alternate schedules and playoff scenarios.
function leagueExperienceData(roster, raw) {
  const byId=new Map(roster.map(t=>[t.teamId,t])), games=new Map(), mean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
  const count=roster[0].weekly.length;
  for(const r of raw) {
    const id=+r.team_id,w=+r.week;
    games.set(`${w}:${id}`,{week:w,id,opponent:+r.opponent_id,pf:Math.round(+r.points_for*100),pa:Math.round(+r.points_against*100)});
  }
  const game=(w,id)=>games.get(`${w}:${id}`);
  const outcome=(a,b)=>a>b?'W':a<b?'L':'T';
  const tally=out=>({wins:out.filter(x=>x==='W').length,losses:out.filter(x=>x==='L').length,ties:out.filter(x=>x==='T').length});
  const record=r=>`${r.wins}-${r.losses}${r.ties?`-${r.ties}`:''}`;
  const points=(r)=>r.wins+r.ties/2;
  const rank=(a,b)=>points(b)-points(a)||b.pf-a.pf||a.owner.localeCompare(b.owner,'en-US');
  function standings(week=count) {
    if(!Number.isInteger(week)||week<1||week>count)throw Error('Invalid completed week.');
    return roster.map(t=>{
      const g=Array.from({length:week},(_,i)=>game(i+1,t.teamId));
      const outs=g.map(x=>outcome(x.pf,x.pa)), r=tally(outs);
      const division=tally(g.filter(x=>byId.get(x.opponent).division===t.division && byId.get(x.opponent).conf===t.conf).map(x=>outcome(x.pf,x.pa)));
      const run=outs.at(-1);let streak=0;for(let i=outs.length-1;i>=0&&outs[i]===run;i--)streak++;
      return {...t,...r,recordText:record(r),divisionRecord:record(division),pf:g.reduce((s,x)=>s+x.pf,0),pa:g.reduce((s,x)=>s+x.pa,0),streak:`${run}${streak}`,standing:t.rank[week-1],move:week>1?t.rank[week-2]-t.rank[week-1]:0,score:g.at(-1).pf,opponent:g.at(-1).opponent,weeklyOutcome:run};
    }).sort(rank);
  }
  function alternate(id,borrowed,week=count) {
    const team=byId.get(id), schedule=byId.get(borrowed);
    if(!team||!schedule)throw Error('Unknown team.');
    const rows=Array.from({length:week},(_,i)=>{
      const w=i+1,actual=game(w,id), source=game(w,borrowed);
      // Exchange the two teams' schedule identities, rather than having a team play itself.
      const opp=source.opponent===id?borrowed:source.opponent;
      const pa=game(w,opp).pf;
      return {week:w,opponent:byId.get(opp),pf:actual.pf,pa,outcome:outcome(actual.pf,pa),actual:outcome(actual.pf,actual.pa)};
    });
    const r=tally(rows.map(x=>x.outcome));
    return {...r,recordText:record(r),pa:rows.reduce((s,x)=>s+x.pa,0),rows,borrowed:schedule};
  }
  function allPlay(id,scope='league',week=count) {
    const team=byId.get(id), peers=roster.filter(t=>t.teamId!==id&&(scope==='league'||t.conf===team.conf));
    const outs=[];let expected=0;
    for(let w=1;w<=week;w++){const x=peers.map(t=>outcome(game(w,id).pf,game(w,t.teamId).pf));outs.push(...x);expected+=mean(x.map(o=>o==='W'?1:o==='T'?.5:0));}
    const r=tally(outs);return {...r,recordText:record(r),expected};
  }
  function scheduleStats(id,scope='league',week=count) {
    const t=byId.get(id);
    const scenarios=roster.filter(x=>scope==='league'||x.conf===t.conf).map(x=>alternate(id,x.teamId,week)).sort((a,b)=>points(b)-points(a)||a.pa-b.pa||a.borrowed.owner.localeCompare(b.borrowed.owner));
    const actual=alternate(id,id,week), all=allPlay(id,scope,week);
    return {actual,all,scenarios,meanWins:mean(scenarios.map(points)),sos:actual.pa/100/week};
  }
  function validateSchedule(rows,start,end) {
    const map=new Map();
    for(const row of rows){
      const w=Number(row.week),a=Number(row.team_id),b=Number(row.opponent_id);
      if(!Number.isInteger(w)||w<1||!byId.has(a)||!byId.has(b)||a===b)throw Error('Schedule contains an invalid week or team ID.');
      if(w<start||w>end)continue;
      if(!map.has(w))map.set(w,new Map());
      const m=map.get(w);
      if((m.has(a)&&m.get(a)!==b)||(m.has(b)&&m.get(b)!==a))throw Error(`Conflicting opponents in Week ${w}.`);
      m.set(a,b);m.set(b,a);
    }
    for(let w=start;w<=end;w++)if(map.get(w)?.size!==roster.length)throw Error(`Week ${w}: schedule must contain one matchup for every team.`);
    return map;
  }
  function simulate({end,spots,mode='conference',divisionWinners=false,schedule=null,trials=3000,window=count,seed=1729}) {
    if(!Number.isInteger(end)||end<count||end>count+30)throw Error('Enter a regular-season end week between the latest week and 30 weeks later.');
    if(!['conference','league'].includes(mode)||!Number.isInteger(spots)||spots<1||!Number.isInteger(trials)||trials<1||trials>10000||!Number.isInteger(window)||window<1||window>count)throw Error('Invalid simulation settings.');
    const base=standings(), groups=mode==='league'?[base]:[...new Set(base.map(t=>t.conf))].map(c=>base.filter(t=>t.conf===c));
    if(groups.some(g=>spots>g.length))throw Error('Playoff spots exceed the number of teams in a qualification group.');
    if(divisionWinners&&groups.some(g=>new Set(g.map(t=>`${t.conf}:${t.division}`)).size>spots))throw Error('Not enough playoff spots for all division winners.');
    const pairGroups=[...new Set(base.map(t=>t.conf))].map(c=>base.filter(t=>t.conf===c));
    if(!schedule&&end>count&&pairGroups.some(g=>g.length%2))throw Error('Random conference schedules require an even number of teams in each conference.');
    const scheduleMap=schedule?validateSchedule(schedule,count+1,end):null;
    const indexes=new Map(base.map((t,i)=>[t.teamId,i])), groupsIdx=groups.map(g=>g.map(t=>indexes.get(t.teamId))), pairIdx=pairGroups.map(g=>g.map(t=>indexes.get(t.teamId)));
    let rng=seed>>>0;
    const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
    const shuffle=a=>{a=[...a];for(let j=a.length-1;j>0;j--){const k=Math.floor(random()*(j+1));[a[j],a[k]]=[a[k],a[j]];}return a;};
    const counts=base.map(()=>0), sumWins=base.map(()=>0), sumRanks=base.map(()=>0);
    const samples=base.map(t=>t.weekly.slice(-window).map(x=>Math.round(x*100)));
    for(let k=0;k<trials;k++){
      const wins=base.map(t=>points(t)), pf=base.map(t=>t.pf);
      for(let w=count+1;w<=end;w++){
        const scores=samples.map(a=>a[Math.floor(random()*a.length)]);
        scores.forEach((s,i)=>pf[i]+=s);
        const pairs=scheduleMap?[...scheduleMap.get(w)].filter(([a,b])=>a<b).map(([a,b])=>[indexes.get(a),indexes.get(b)]):pairIdx.flatMap(g=>{const a=shuffle(g),p=[];for(let i=0;i<a.length;i+=2)p.push([a[i],a[i+1]]);return p;});
        for(const [a,b] of pairs){if(scores[a]>scores[b])wins[a]++;else if(scores[b]>scores[a])wins[b]++;else{wins[a]+=.5;wins[b]+=.5;}}
      }
      const cmp=(a,b)=>wins[b]-wins[a]||pf[b]-pf[a]||base[a].owner.localeCompare(base[b].owner,'en-US');
      [...base.keys()].sort(cmp).forEach((i,j)=>sumRanks[i]+=j+1);
      wins.forEach((w,i)=>sumWins[i]+=w);
      for(const group of groupsIdx){
        const sorted=[...group].sort(cmp), selected=new Set();
        if(divisionWinners){const seen=new Set();for(const i of sorted){const d=`${base[i].conf}:${base[i].division}`;if(!seen.has(d)){seen.add(d);selected.add(i);}}}
        for(const i of sorted){if(selected.size>=spots)break;selected.add(i);}
        selected.forEach(i=>counts[i]++);
      }
    }
    return base.map((t,i)=>({team:t,probability:counts[i]/trials,projectedWins:sumWins[i]/trials,projectedRank:sumRanks[i]/trials})).sort((a,b)=>b.probability-a.probability||a.projectedRank-b.projectedRank);
  }
  return {roster,byId,count,game,standings,alternate,allPlay,scheduleStats,validateSchedule,simulate,record,points};
}
if (typeof module !== 'undefined') module.exports = {leagueExperienceData};
