// Raw CSV loading, validation and season calculations. No stored derived metrics.
'use strict';
function parseCSV(text) {
  const rows = []; let row = [], field = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  const finish = () => { row.push(field); if (row.some(v => v !== '')) rows.push(row); row = []; field = ''; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i+1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i+1] === '\n') i++; finish(); }
    else field += c;
  }
  if (quoted) throw new Error('Unclosed quoted CSV field.');
  if (row.length || field) finish();
  const headers = rows.shift();
  if (!headers || new Set(headers).size !== headers.length) throw new Error('Invalid CSV header.');
  return rows.map((r,i) => {
    if (r.length !== headers.length) throw new Error(`CSV row ${i+2}: wrong number of fields.`);
    return Object.fromEntries(headers.map((h,j) => [h,r[j]]));
  });
}

function calculateSeasonStats(metadata, results) {
  const ensure = (ok, message) => { if (!ok) throw new Error(message); };
  const integer = s => /^\d+$/.test(s || '') ? Number(s) : NaN;
  const cents = s => /^-?\d+(\.\d{1,2})?$/.test(s || '') ? Math.round(Number(s)*100) : NaN;
  const mean = a => a.length ? a.reduce((s,v) => s+v,0)/a.length : 0;
  const rounded = n => Math.round(n*1e6)/1e6;
  const owners = new Set();
  const roster = new Map(metadata.map(r => {
    const id = integer(r.team_id);
    ensure(id>0 && r.owner && r.team_name && r.conference && r.division && !owners.has(r.owner), 'Invalid or duplicate team metadata.');
    owners.add(r.owner);
    return [id,{teamId:id,owner:r.owner,name:r.team_name,conf:r.conference,division:r.division,record:[],weekly:[],points:[],rank:[],prank:[],outcomes:[],weeklyRank:[],weeklyExpected:[],wins:0,losses:0,ties:0,totalCents:0,expectedConf:0}];
  }));
  ensure(roster.size===metadata.length && roster.size>=2, 'Duplicate team IDs or missing teams.');
  const byWeek = new Map();
  for (const r of results) {
    const w=integer(r.week), id=integer(r.team_id), opp=integer(r.opponent_id), pf=cents(r.points_for), pa=cents(r.points_against);
    ensure(w>0 && roster.has(id) && roster.has(opp) && id!==opp && Number.isSafeInteger(pf) && Number.isSafeInteger(pa), 'Invalid result row.');
    if (!byWeek.has(w)) byWeek.set(w,new Map());
    const games=byWeek.get(w);
    ensure(!games.has(id), `Week ${w}: duplicate result for team ${id}.`);
    games.set(id,{opp,pf,pa});
  }
  const all=[...roster.values()], N=byWeek.size;
  ensure(N>0,'No completed weeks.');
  const byOwner=(a,b)=>a.owner.localeCompare(b.owner,'en-US');
  for (let w=1;w<=N;w++) {
    const games=byWeek.get(w);
    ensure(games?.size===all.length, `Week ${w}: missing or incomplete results.`);
    for (const t of all) {
      const g=games.get(t.teamId), other=games.get(g.opp);
      ensure(other?.opp===t.teamId && other.pf===g.pa && other.pa===g.pf, `Week ${w}: non-reciprocal matchup for ${t.owner}.`);
      const out=g.pf>g.pa?'W':g.pf<g.pa?'L':'T';
      t.wins+=Number(out==='W'); t.losses+=Number(out==='L'); t.ties+=Number(out==='T'); t.totalCents+=g.pf;
      t.outcomes.push(out); t.record.push(`${t.wins}-${t.losses}${t.ties?`-${t.ties}`:''}`);
      t.weekly.push(g.pf/100); t.points.push(t.totalCents/100);
      const peers=all.filter(o=>o!==t), conference=peers.filter(o=>o.conf===t.conf);
      const probability=pool=>mean(pool.map(o=>g.pf>games.get(o.teamId).pf?1:g.pf===games.get(o.teamId).pf ? .5 : 0));
      t.weeklyExpected.push(probability(peers)); t.expectedConf+=probability(conference);
      t.weeklyRank.push(1+peers.filter(o=>games.get(o.teamId).pf>g.pf).length);
    }
    [...all].sort((a,b)=>(b.wins+b.ties*.5)-(a.wins+a.ties*.5)||b.totalCents-a.totalCents||byOwner(a,b)).forEach((t,i)=>t.rank.push(i+1));
    [...all].sort((a,b)=>b.totalCents-a.totalCents||byOwner(a,b)).forEach((t,i)=>t.prank.push(i+1));
  }
  return all.map(t=>{
    const w=t.weekly, r=t.rank, avg=mean(w), recentWeeks=Math.min(4,Math.max(1,N-1));
    const early=mean(w.slice(0,N-recentWeeks)), recent=mean(w.slice(-recentWeeks));
    let rise=[0,1,1], fall=[0,1,1];
    if (N>1) { rise=[-Infinity,1,2]; fall=[Infinity,1,2]; }
    for(let i=0;i<N;i++) for(let j=i+1;j<N;j++) { const d=r[i]-r[j]; if(d>rise[0])rise=[d,i+1,j+1]; if(d<fall[0])fall=[d,i+1,j+1]; }
    let winStreak=0,lossStreak=0,run=0,prev='';
    for(const out of t.outcomes){run=out===prev?run+1:1;prev=out;if(out==='W')winStreak=Math.max(winStreak,run);if(out==='L')lossStreak=Math.max(lossStreak,run);}
    const expected=t.weeklyExpected.reduce((s,x)=>s+x,0), expectedConf=t.expectedConf;
    return {...t,expected:rounded(expected),expectedConf:rounded(expectedConf),luck:rounded(t.wins-expected),luckConf:rounded(t.wins-expectedConf),early,recent,momentum:recent-early,avg,sd:Math.sqrt(mean(w.map(s=>(s-avg)**2))),floor:Math.min(...w),ceiling:Math.max(...w),change:r[0]-r.at(-1),gap:r.at(-1)-t.prank.at(-1),rise,fall,winStreak,lossStreak,currentStreak:`${prev}${run}`,top10:t.weeklyRank.filter(x=>x<=10).length};
  }).sort((a,b)=>a.rank.at(-1)-b.rank.at(-1));
}

async function loadCSV(path) {
  const response = await fetch(path, {cache:'no-cache'});
  if (!response.ok) throw new Error(`Unable to load ${path} (HTTP ${response.status}).`);
  return parseCSV(await response.text());
}
