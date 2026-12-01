// Wait for both CSVs before starting the existing dashboard scripts.
let teams, leagueExperience, leagueConfig = {}, futureSchedule = [];
async function loadScript(path) {
  return new Promise((resolve,reject)=>{
    const script=document.createElement('script'); script.src=path;
    script.onload=resolve; script.onerror=()=>reject(new Error(`Unable to load ${path}.`));
    document.body.append(script);
  });
}
(async()=>{
  const status=document.getElementById('load-status'), main=document.querySelector('main');
  try {
    const [metadata,results]=await Promise.all([loadCSV('data/teams.csv'),loadCSV('data/results.csv')]);
    teams=calculateSeasonStats(metadata,results);
    const configResponse=await fetch('data/league-config.json',{cache:'no-cache'});
    if(!configResponse.ok)throw new Error('Unable to load league configuration.');
    leagueConfig=await configResponse.json();
    futureSchedule=await loadCSV('data/schedule.csv');
    await loadScript('js/experience-data.js');
    leagueExperience=leagueExperienceData(teams,results);
    await loadScript('js/experience.js');
    const count=teams.length, weeks=teams[0].weekly.length;
    const conferences=[...new Set(teams.map(t=>t.conf))].sort();
    document.getElementById('season-summary').textContent=`${count} teams · ${conferences.length} conferences · Weeks 1–${weeks}`;
    for(const id of ['conference','a-conf']) {
      const select=document.getElementById(id);
      select.replaceChildren(new Option('All conferences',''),...conferences.map(c=>new Option(c,c)));
    }
    main.hidden=false;
    await loadScript('js/dashboard.js'); await loadScript('js/analytics.js');
    status.hidden=true;
  } catch(error) {
    main.hidden=true; status.hidden=false;
    status.textContent=`Could not load dashboard: ${error.message} Serve the project over HTTP (see README).`;
    status.setAttribute('role','alert'); console.error(error);
  }
})();
