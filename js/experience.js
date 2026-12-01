// Interactive league experience views. Uses the same validated CSV data as existing analytics.
function createLeagueExperienceUI(model,config={},publishedSchedule=[],openProfile,go) {
  const $=id=>document.getElementById(id), N=model.count, roster=model.roster;
  const state={week:N,team:roster[0].teamId,scope:'conference',borrowed:roster[0].teamId,sort:'standing',dir:1,playEnd:config.regularSeasonEndWeek??'',spots:config.playoffSpots??'',mode:config.qualificationMode??'conference',division:config.divisionWinners===true,scheduleMode:publishedSchedule.length?'actual':'',window:Math.min(4,N),trials:3000,uploaded:null,simulation:null,error:'',uploadName:'',animation:null};
  const e=(tag,cls='',txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=String(txt);return n;};
  const f=(n,d=2)=>Number(n).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
  const pf=c=>f(c/100), signed=(n,d=0)=>(n>0?'+':'')+f(n,d), average=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:0;
  const teamName=t=>`${t.owner} — ${t.name}`;
  const btn=(text,fn,cls='smallbtn')=>{const b=e('button',cls,text);b.type='button';b.onclick=fn;return b;};
  const section=(title,sub)=>{const s=e('section','experience-section');s.append(e('h3','',title));if(sub)s.append(e('p','muted',sub));$('a-content').append(s);return s;};
  const note=(txt,parent=$('a-content'))=>parent.append(e('p','a-note',txt));
  const cards=(items,parent=$('a-cards'))=>{for(const [label,val,sub,id] of items){const c=e('div','analytics-card');c.append(e('small','',label));const v=id?btn(val,()=>openProfile(id),'experience-cardlink'):e('strong','',val);c.append(v,e('span','',sub));parent.append(c);}};
  const choice=(parent,label,options,value,change)=>{const l=e('label','experience-field',label),s=e('select');for(const [v,t] of options)s.append(new Option(t,v));s.value=String(value);s.onchange=()=>change(s.value);l.append(s);parent.append(l);return s;};
  const number=(parent,label,value,min,max,change)=>{const l=e('label','experience-field',label),n=e('input');n.type='number';n.min=min;n.max=max;n.step=1;n.value=value;n.oninput=()=>change(n.value);l.append(n);parent.append(l);return n;};
  const controls=()=>{const n=e('div','experience-controls');$('a-options').append(n);return n;};
  const refresh=view=>{['a-options','a-cards','a-content'].forEach(id=>$(id).replaceChildren());view();};
  const filteredIds=rows=>new Set(rows.map(t=>t.teamId));
  const owner=t=>{const b=btn(t.owner,()=>openProfile(t.teamId),'ownerlink');b.append(e('small','',`${t.name} · ${t.conf}`));return b;};
  const delta=n=>e('span',n>0?'positive':n<0?'negative':'',signed(n));
  function table(parent,headers,rows) {
    const wrap=e('div','table-wrap'),table=e('table','analytics-table experience-table'),head=e('thead'),hr=e('tr'),body=e('tbody');
    headers.forEach(h=>{const th=e('th');if(typeof h==='string')th.textContent=h;else th.append(h);hr.append(th);});head.append(hr);
    rows.forEach(row=>{const tr=e('tr');row.forEach(v=>{const td=e('td');if(v instanceof Node)td.append(v);else td.textContent=String(v);tr.append(td);});body.append(tr);});
    table.append(head,body);wrap.append(table);parent.append(wrap);return table;
  }
  function stop(){if(state.animation!==null){clearInterval(state.animation);state.animation=null;}}
  function weekControl(redraw,animated=false) {
    const p=controls(),label=e('label','experience-week',`Through Week ${state.week} of ${N}`),s=e('input');s.type='range';s.min=1;s.max=N;s.step=1;s.value=state.week;s.setAttribute('aria-label','Completed week');s.oninput=()=>{stop();state.week=+s.value;redraw();};label.append(s);
    // Keep slider DOM stable while dragging: use change to rebuild, input updates only its caption.
    s.oninput=()=>{stop();label.firstChild.nodeValue=`Through Week ${s.value} of ${N}`;};s.onchange=()=>{state.week=+s.value;redraw();};
    p.append(btn('Previous',()=>{stop();state.week=Math.max(1,state.week-1);redraw();}),label,btn('Next',()=>{stop();state.week=Math.min(N,state.week+1);redraw();}),btn('Latest',()=>{stop();state.week=N;redraw();}));
    if(animated)p.append(btn(state.animation===null?'Play season':'Pause',()=>{if(state.animation!==null){stop();redraw();return;}if(state.week===N)state.week=1;state.animation=setInterval(()=>{if(state.week>=N){stop();redraw();return;}state.week++;redraw();},750);redraw();}));
  }
  function home(rows) {
    const redraw=()=>refresh(()=>home(rows));weekControl(redraw);
    const wk=state.week, all=model.standings(wk), visible=filteredIds(rows), selected=all.filter(t=>visible.has(t.teamId));
    const leader=all[0], high=[...all].sort((a,b)=>b.score-a.score)[0], hot=[...all].filter(t=>t.streak.startsWith('W')).sort((a,b)=>+b.streak.slice(1)-+a.streak.slice(1)||a.standing-b.standing)[0];
    const avg=average(all.map(t=>t.score))/100, prev=wk>1?average(all.map(t=>model.game(wk-1,t.teamId).pf))/100:null;
    const mover=[...all].sort((a,b)=>b.move-a.move)[0];
    cards([['League leader',leader.owner,`${leader.recordText} · ${pf(leader.pf)} PF`,leader.teamId],['Scorer of the week',high.owner,`${pf(high.score)} points`,high.teamId],['Longest active win streak',hot?.owner??'None',hot?`${hot.streak.slice(1)} consecutive wins`:'No active win streak',hot?.teamId],['League scoring average',f(avg),prev===null?'Opening week':`${signed(avg-prev,2)} points vs prior week`],['Biggest weekly climb',wk===1?'Opening week':mover.owner,wk===1?'No previous standings':`${signed(mover.move)} places`,wk>1?mover.teamId:null]]);
    const progress=section(`Week ${wk} recap`,`${wk} of ${N} completed weeks available. League-wide leaders above are unaffected by filters.`);
    const links=e('div','experience-links');for(const [v,label,sub] of [['standings','Standings','Explore every completed week'],['schedule','Schedule simulator','See how other schedules change records'],['playoffs','Playoff picture','Run configurable season scenarios'],['progression','Season trends','Visualize the entire season'],['power','Power rankings','Find the hottest scorers'],['luck','Luck index','Compare actual and expected wins']]){const b=btn(label,()=>go(v),'experience-navcard');b.append(e('small','',sub));links.append(b);}progress.append(links);
    const recap=section('Weekly matchups','Results for the selected week; a matchup is shown when either team matches the filters.');
    const pairs=all.filter(t=>t.teamId<t.opponent&&(visible.has(t.teamId)||visible.has(t.opponent))).map(t=>[t,all.find(x=>x.teamId===t.opponent)]);
    pairs.sort((a,b)=>Math.max(b[0].score,b[1].score)-Math.max(a[0].score,a[1].score));
    table(recap,['Team A','Score','Result','Score','Team B','Margin'],pairs.map(([a,b])=>[owner(a),pf(a.score),a.weeklyOutcome==='T'?'Tie':`${a.weeklyOutcome==='W'?a.owner:b.owner} wins`,pf(b.score),owner(b),pf(Math.abs(a.score-b.score))]));
    if(!pairs.length)note('No matching matchups.',recap);
    if(wk>1&&selected.length){const s=section('Biggest ranking moves','Compared with the previous week.');table(s,['Team','Previous','Current','Change'],[...selected].sort((a,b)=>Math.abs(b.move)-Math.abs(a.move)).slice(0,10).map(t=>[owner(t),`#${t.standing+t.move}`,`#${t.standing}`,delta(t.move)]));}
  }
  function standings(rows) {
    const redraw=()=>refresh(()=>standings(rows));weekControl(redraw,true);
    const wk=state.week, visible=filteredIds(rows), all=model.standings(wk), selected=all.filter(t=>visible.has(t.teamId));
    const groups=[...new Set(all.map(t=>t.conf))];
    cards([['Overall leader',all[0].owner,`${all[0].recordText} · ${pf(all[0].pf)} PF`,all[0].teamId],['Scoring leader',[...all].sort((a,b)=>b.pf-a.pf)[0].owner,`${pf(Math.max(...all.map(t=>t.pf)))} PF`],['Completed weeks',wk,`${all.length} teams · ${groups.length} conferences`]]);
    const cols=[['Rank','standing'],['Record','record'],['PF','pf'],['PA','pa'],['PF/game','avg'],['Division record','divisionRecord'],['Weekly movement','move'],['Streak','streak']];
    const val=(t,k)=>k==='record'?model.points(t):k==='avg'?t.pf/wk:k==='divisionRecord'?Number(t.divisionRecord.split('-')[0]):k==='streak'?(t.streak[0]==='W'?1:t.streak[0]==='L'?-1:0)*Number(t.streak.slice(1)):t[k];
    const headers=['Team / owner',...cols.map(([label,key])=>btn(`${label}${state.sort===key?(state.dir===1?' ↑':' ↓'):''}`,()=>{state.dir=state.sort===key?-state.dir:key==='standing'?1:-1;state.sort=key;redraw();},'experience-sort'))];
    selected.sort((a,b)=>state.dir*(val(a,state.sort)-val(b,state.sort))||a.standing-b.standing);
    table($('a-content'),headers,selected.map(t=>[owner(t),`#${t.standing}`,t.recordText,pf(t.pf),pf(t.pa),pf(t.pf/wk),t.divisionRecord,wk>1?delta(t.move):'—',t.streak]));
    note('Ranks are league-wide through the selected week; conference and search filters never rerank the league. Record uses wins plus half credit for ties, then points for. Division record uses games against teams in the same division. Use Play season to animate week-by-week standings.');
  }
  function schedule(rows) {
    const redraw=()=>refresh(()=>schedule(rows));weekControl(redraw);
    if(!rows.length){note('No teams match your search.');return;}
    if(!rows.some(t=>t.teamId===state.team)){state.team=rows[0].teamId;state.borrowed=state.team;}
    const p=controls(), wk=state.week;
    choice(p,'Team',[...rows].sort((a,b)=>a.owner.localeCompare(b.owner)).map(t=>[t.teamId,teamName(t)]),state.team,v=>{state.team=+v;state.borrowed=state.team;redraw();});
    choice(p,'Schedule comparison pool',[['conference','Within conference'],['league','League-wide']],state.scope,v=>{state.scope=v;redraw();});
    const stats=model.scheduleStats(state.team,state.scope,wk), scenarios=stats.scenarios;
    if(!scenarios.some(s=>s.borrowed.teamId===state.borrowed))state.borrowed=state.team;
    choice(p,'Borrow schedule from',scenarios.map(s=>[s.borrowed.teamId,teamName(s.borrowed)]),state.borrowed,v=>{state.borrowed=+v;redraw();});
    const alt=scenarios.find(s=>s.borrowed.teamId===state.borrowed), actual=stats.actual, best=scenarios[0], worst=scenarios.at(-1);
    cards([['Actual record',actual.recordText,`Through Week ${wk}`],['Alternate record',alt.recordText,`${signed(model.points(alt)-model.points(actual),1)} win-equivalent change`],['Best observed schedule',best.recordText,best.borrowed.owner],['Worst observed schedule',worst.recordText,worst.borrowed.owner],['All-play record',stats.all.recordText,`${f(stats.all.expected)} expected wins`],['Strength of schedule',f(stats.sos),`Actual opponent points/game`]]);
    const s=section('Schedule distribution',`All ${scenarios.length} observed schedules, including the selected team's actual schedule. Results use actual weekly scores.`);
    const max=wk;for(const x of scenarios){const r=e('div','schedule-barrow'),b=btn(x.borrowed.owner,()=>{state.borrowed=x.borrowed.teamId;redraw();},'ownerlink'),track=e('div','schedule-bar'),fill=e('div',x.borrowed.teamId===state.borrowed?'schedule-fill chosen':'schedule-fill');fill.style.width=`${model.points(x)/max*100}%`;track.append(fill);r.append(b,track,e('strong','',x.recordText),e('span','muted',`${signed(model.points(x)-model.points(actual),1)}`));s.append(r);}
    const detail=section(`Weekly breakdown — ${alt.borrowed.owner}'s schedule`,'When the borrowed schedule would make a team face itself, the other team takes its place. This exchanges schedule identities without changing historical scores.');
    table(detail,['Week','Opponent','Points for','Points against','Actual','Alternate'],alt.rows.map(r=>[r.week,owner(r.opponent),pf(r.pf),pf(r.pa),r.actual,e('span',r.outcome==='W'?'positive':r.outcome==='L'?'negative':'',r.outcome)]));
    note('Best and worst are observed team schedules, not theoretical schedules assembled week by week. All-play counts every eligible opponent each week; ties count as half a win for expected wins and comparisons. Strength of schedule is actual average opponent scoring, not a forecast.');
  }
  function playoffs(rows) {
    const redraw=()=>refresh(()=>playoffs(rows));
    const p=controls(), invalidate=()=>{state.simulation=null;state.error='';$('playoff-output')?.replaceChildren();};
    const end=number(p,'Regular-season final week',state.playEnd,N,N+30,v=>{state.playEnd=v;invalidate();});
    end.placeholder='Enter week';
    const spots=number(p,'Playoff spots per qualification group',state.spots,1,roster.length,v=>{state.spots=v;invalidate();});spots.placeholder='Enter spots';
    choice(p,'Qualification groups',[['conference','Each conference'],['league','Entire league']],state.mode,v=>{state.mode=v;invalidate();});
    choice(p,'Qualification rule',[['false','Top records, then points'],['true','Division winners + wildcards']],String(state.division),v=>{state.division=v==='true';invalidate();});
    choice(p,'Score sample',[...new Set([Math.min(4,N),Math.min(8,N),N])].map(x=>[x,`Last ${x} completed weeks`]),state.window,v=>{state.window=+v;invalidate();});
    const actual=state.uploaded??publishedSchedule;
    choice(p,'Remaining schedule',[['','Choose schedule model'],['actual',actual.length?'Provided schedule CSV':'Provided schedule CSV (upload required)'],['random','Random within-conference pairings (scenario)']],state.scheduleMode,v=>{state.scheduleMode=v;invalidate();});
    const upload=e('label','experience-field','Upload future schedule CSV'),file=e('input');file.type='file';file.accept='.csv,text/csv';file.onchange=async()=>{try{if(!file.files[0])return;state.uploaded=parseCSV(await file.files[0].text());state.uploadName=file.files[0].name;state.scheduleMode='actual';state.error='';state.simulation=null;}catch(err){state.error=err.message;}redraw();};upload.append(file);p.append(upload);
    if(state.uploadName)p.append(e('span','muted',state.uploadName));
    p.append(btn('Run 3,000 simulations',()=>{
      try{
        const finalWeek=Number(state.playEnd), slots=Number(state.spots), source=state.uploaded??publishedSchedule;
        if(state.playEnd===''||state.spots==='')throw Error('Enter the official or hypothetical regular-season end week and playoff spots.');
        if(finalWeek>N&&!state.scheduleMode)throw Error('Choose a remaining schedule model.');
        if(finalWeek>N&&state.scheduleMode==='actual'&&!source.length)throw Error('Upload a complete future schedule CSV or explicitly select the random-schedule scenario.');
        const settings={end:finalWeek,spots:slots,mode:state.mode,divisionWinners:state.division,schedule:finalWeek>N&&state.scheduleMode==='actual'?source:null,window:state.window,trials:state.trials};
        state.simulation={settings,results:model.simulate(settings),scheduleLabel:finalWeek===N?'No future games':state.scheduleMode==='actual'?'Provided remaining matchups':'Random within-conference pairings'};
        state.error='';
      }catch(err){state.simulation=null;state.error=err.message;}redraw();
    },'experience-primary'));
    const help=section('Playoff scenario builder','No official odds are claimed until the league rules and remaining schedule are supplied. Set the qualification rules explicitly; random pairings are hypothetical, not the actual schedule.');
    note('CSV format: week,team_id,opponent_id. One row per matchup is sufficient (reciprocal rows are also accepted). Include every team for every remaining regular-season week. Team IDs are available in the roster CSV.',help);
    const a=e('a','', 'View team IDs (teams.csv)');a.href='data/teams.csv';a.target='_blank';a.rel='noopener';help.append(a);
    const output=e('div');output.id='playoff-output';$('a-content').append(output);
    if(state.error){const err=e('p','negative',state.error);err.setAttribute('role','alert');output.append(err);}
    if(!state.simulation)return;
    const {settings,results,scheduleLabel}=state.simulation, ids=filteredIds(rows), remaining=settings.end-N;
    const title=e('h3','',`Scenario results · ${scheduleLabel}`);output.append(title);
    note(`${settings.trials.toLocaleString()} seeded simulations · ${remaining} remaining games per team · ${settings.spots} slots ${settings.mode==='league'?'league-wide':'per conference'} · ${settings.divisionWinners?'division winners + wildcards':'top records then PF'} · resampling each team's last ${settings.window} actual weekly scores. Future team scores are drawn independently; no player/roster projections.`,output);
    function status(t) {
      if(settings.divisionWinners)return '—';
      const peers=results.map(x=>x.team).filter(o=>o.teamId!==t.teamId&&(settings.mode==='league'||o.conf===t.conf));
      const w=model.points(t);
      if(peers.filter(o=>model.points(o)>w+remaining).length>=settings.spots)return 'Eliminated by record';
      if(peers.filter(o=>model.points(o)+remaining>=w).length<settings.spots)return 'Clinched by record';
      return 'Contending / tiebreakers';
    }
    table(output,['Team','Current record','Playoff chance','Projected win equivalents','Projected overall rank','Record-only bound'],results.filter(x=>ids.has(x.team.teamId)).map(x=>{
      const p=e('div','odds-cell'),bar=e('div','schedule-bar'),fill=e('div','schedule-fill');fill.style.width=`${x.probability*100}%`;bar.append(fill);p.append(e('strong','',`${f(x.probability*100,1)}%`),bar);
      return [owner(x.team),x.team.recordText,p,f(x.projectedWins),f(x.projectedRank,1),status(x.team)];
    }));
    note('A simulated 0% or 100% is not proof of elimination or clinching. Record-only bounds are conservative and do not resolve points tiebreakers; they are not calculated for division-winner rules. Filters only change displayed rows, not the simulation.',output);
  }
  return {home,standings,schedule,playoffs,stop};
}
