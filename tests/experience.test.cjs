const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const {leagueExperienceData}=require('../js/experience-data.js');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(root,'js/data.js'),'utf8'),ctx);
const meta=ctx.parseCSV(fs.readFileSync(path.join(root,'data/teams.csv'),'utf8'));
const raw=ctx.parseCSV(fs.readFileSync(path.join(root,'data/results.csv'),'utf8'));
const teams=ctx.calculateSeasonStats(meta,raw);
const model=leagueExperienceData(teams,raw);
test('Every historical standing matches the existing engine',()=>{
  for(let w=1;w<=model.count;w++)for(const t of model.standings(w)){
    assert.equal(t.recordText,t.record[w-1]);
    assert.equal(t.pf,Math.round(t.points[w-1]*100));
    assert.equal(t.standing,t.rank[w-1]);
  }
});
test('Actual schedules reproduce every team record; alternate schedules never face self',()=>{
  for(const t of teams){
    const stats=model.scheduleStats(t.teamId);
    assert.equal(stats.actual.recordText,t.record.at(-1));
    assert.equal(stats.actual.pa,model.standings().find(x=>x.teamId===t.teamId).pa);
    assert.ok(Math.abs(stats.all.expected-t.expected)<0.000001);
    for(const x of stats.scenarios)for(const r of x.rows)assert.notEqual(r.opponent.teamId,t.teamId);
  }
});
test('Seeded playoff simulations conserve qualification slots and reproduce results',()=>{
  const settings={end:model.count+2,spots:4,trials:100,window:4};
  const a=model.simulate(settings),b=model.simulate(settings);
  assert.deepEqual(a,b);
  const confs=new Set(teams.map(t=>t.conf));
  for(const c of confs)assert.ok(Math.abs(a.filter(x=>x.team.conf===c).reduce((n,x)=>n+x.probability,0)-4)<1e-8);
  assert.throws(()=>model.simulate({...settings,schedule:[]}),/schedule must contain/);
});
test('A supplied complete schedule validates and deterministic final-week qualification works',()=>{
  const w=model.count+1;
  const schedule=teams.map(t=>({week:w,team_id:t.teamId,opponent_id:model.game(model.count,t.teamId).opponent}));
  assert.equal(model.validateSchedule(schedule,w,w).get(w).size,teams.length);
  const a=model.simulate({end:model.count,spots:4,trials:3});
  assert.ok(a.every(x=>x.probability===0||x.probability===1));
  assert.equal(a.filter(x=>x.probability===1).length,4*new Set(teams.map(t=>t.conf)).size);
});
