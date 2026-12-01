# SFS Fantasy Football — Season Analytics

Static, client-side dashboard. No framework, API, database, credentials, npm install, or build step. All eleven views use the same raw data and bundled Plotly library. The initial dataset contains 40 teams and Weeks 1–12.

## Deploy to Vercel

1. Extract this folder and commit its contents (including the dotfiles) to a GitHub repository. Keep `index.html` at the repository root.
2. Import the repository in Vercel. Select **Other** as the Framework Preset, leave the root at the repository root, and leave Build Command, Install Command and Output Directory at their defaults (no build; serve the root).
3. Deploy. Future pushes to the production branch update the site automatically. `vercel.json` asks browsers to revalidate CSV data instead of retaining stale scores.

The same files work on GitHub Pages, Netlify, or Cloudflare Pages without a build. Relative asset paths also work under a GitHub Pages repository subpath. The dashboard and CSVs are public unless hosting access controls are configured; a private Git repository alone does not make the deployed site private.

## Local development

From the project root:

```sh
python -m http.server 8000
```

Open http://localhost:8000. CSV loading uses `fetch`, so double-clicking `index.html` using a `file://` URL is not supported. No internet is needed once the project is downloaded and served locally.

## Update the results each week

Install the importer dependency once (optionally in a virtual environment):

```sh
python -m pip install -r requirements.txt
```

Use the new **cumulative** SFS workbook, containing consecutive completed `Results - Week N` tabs from Week 1 onward in the original dashboard format:

```sh
python scripts/import_results.py "Fantasy Football Results - Week 13.xlsx"
git add data/teams.csv data/results.csv
git commit -m "Add Week 13 results"
git push
```

The importer reads matchup scores and team metadata, validates one game per team per week and verifies the resulting wins, losses, ties, points for and points against against every weekly standings tab. It replaces the two CSVs only after validation, preserves existing team IDs, and rejects a workbook that would remove previously imported weeks or change the roster. An explicit alias maps the original Week 4 matchup label `Narch` to `Nick Narchus`. Owner names are assumed unique and stable across this season; current team names are taken from the latest standings. For a new roster, start with an empty output directory (`--output path`) and replace the season's CSVs intentionally.

## Data contract

`data/teams.csv`: `team_id,owner,team_name,conference,division`. One row per team; stable numeric IDs.

`data/results.csv`: `week,team_id,opponent_id,points_for,points_against`. One row per team per completed week (two reciprocal rows per matchup), scores to two decimal places. Weeks must start at 1 and be consecutive. Do not add incomplete/future weeks. Manual CSV edits are supported; the browser checks complete weeks, unique IDs, and reciprocal scores before rendering.

All standings, scoring ranks, expected wins, streaks, rank swings, recent scoring, consistency, and heatmap cells are calculated in JavaScript at page load. Record ranking uses win percentage (ties count as half a win) then cumulative PF, then owner name. With no ties this is equivalent to wins then PF. Expected wins use half credit for equal scores and are a schedule-neutral comparison, not a prediction. Original Week 12 results have no ties. The default recent window is four weeks, or fewer if insufficient history is available. The importer targets the original four-conference, 40-team workbook layout; playoff formats with byes or new layouts need an importer/data-model adjustment.

## Project structure

- `index.html`, `css/styles.css`: existing presentation and layout.
- `js/data.js`: CSV parser, validation and pure season calculations.
- `js/main.js`: async initialization and load errors.
- `js/dashboard.js`: interactive season-progression charts.
- `js/analytics.js`: power rankings, luck, momentum, consistency, heatmap and team profiles.
- `data/`: only raw team metadata and matchup scores.
- `vendor/plotly.min.js`: existing Plotly 3.3.1 distribution (MIT).
- `scripts/import_results.py`: local Excel-to-CSV importer; not needed on the host.
- `tests/data.test.cjs`: dependency-free data tests (`node --test tests/data.test.cjs`).

There is no hosted backend. Updating the two CSVs and redeploying is sufficient for the next completed regular-season week.

## Weekly league experience

The default homepage shows a recap of any completed week, matchup results, league leaders and ranking movement. Standings support historical snapshots, column sorting and season playback. The schedule simulator compares a team's actual weekly scores against other observed team schedules, swapping identities to avoid self-matchups. It includes all-play records, opponent scoring and weekly comparisons.

The playoff view is a configurable scenario simulator, not official odds. No official playoff qualification rules or future schedule were supplied. Edit `data/league-config.json` to prefill the regular-season final week, playoff slots per qualification group, qualification mode (`conference` or `league`), and whether division winners are guaranteed a spot. Null values intentionally require user input. Populate `data/schedule.csv` with `week,team_id,opponent_id` for all remaining regular-season games; one row per matchup is enough. Alternatively, upload a CSV in the browser or explicitly choose random within-conference pairings. Future scores are sampled independently from each team's historical scores; results are seeded for repeatability, and rank uses wins plus half-credit ties, cumulative PF, then owner name. Record-only clinching/elimination bounds are conservative; division-winner rules disable those bounds. The simulator does not account for any other official tiebreakers, roster changes or byes.

The existing seven analytics views remain available. The new calculations are isolated in `js/experience-data.js`, the UI in `js/experience.js`. Run `node --test tests/*.test.cjs` for the data tests.
