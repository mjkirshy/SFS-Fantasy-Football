#!/usr/bin/env python3
"""Convert a cumulative SFS weekly workbook into the dashboard's two CSV files."""
import argparse
import csv
import re
from decimal import Decimal
from pathlib import Path
from collections import Counter
from openpyxl import load_workbook

ROOT = Path(__file__).resolve().parents[1]
CONFERENCES = {'Eastern': 'East', 'Northern': 'North', 'Southern': 'South', 'Western': 'West'}
OWNER_ALIASES = {"Narch": "Nick Narchus"}  # Week 4 matchup label in original workbook

def score(value):
    n = Decimal(str(value))
    if not n.is_finite() or abs(n - n.quantize(Decimal('.01'))) > Decimal('.000001'):
        raise ValueError(f'Invalid score: {value!r}')
    return n.quantize(Decimal('.01'))

def extract(path):
    book = load_workbook(path, read_only=True, data_only=True)
    sheets = sorted((int(m[1]), name) for name in book.sheetnames if (m := re.fullmatch(r'Results - Week (\d+)', name)))
    if not sheets or [w for w, _ in sheets] != list(range(1, sheets[-1][0]+1)):
        raise ValueError('Workbook must contain consecutive Results - Week N tabs starting at Week 1.')
    latest = {}; games = []; totals = {}; roster = None
    for week, name in sheets:
        rows = list(book[name].values)
        metadata = {}; matches = []; conf = None
        for i, row in enumerate(rows):
            title = str(row[0] or '')
            m = re.fullmatch(r'SFS (Eastern|Northern|Southern|Western) Conference', title)
            if m: conf = CONFERENCES[m[1]]
            if row[1:5] == ('Team A', 'Score A', 'Team B', 'Score B'):
                for r in rows[i+1:i+6]:
                    a, sa, b, sb = r[1:5]
                    a, b = OWNER_ALIASES.get(a,a), OWNER_ALIASES.get(b,b)
                    matches.extend([(a,b,score(sa),score(sb),conf),(b,a,score(sb),score(sa),conf)])
            if row[1:5] == ('Rank', 'Owner', 'Team', 'Win'):
                division = rows[i-1][0]
                for r in rows[i+1:i+6]:
                    owner, team, wins, losses, ties = r[2:7]
                    if not owner or owner in metadata: raise ValueError(f'Week {week}: invalid/duplicate owner {owner!r}')
                    metadata[owner] = dict(owner=owner,team_name=team,conference=conf,division=division)
                    totals.setdefault(owner, [0,0,0,Decimal(0),Decimal(0)])
                    # verify after accumulating scores below
                    metadata[owner]['check'] = [int(wins),int(losses),int(ties),score(r[8]),score(r[9])]
        if len(metadata)!=40 or len(matches)!=40 or set(Counter(a for a,*_ in matches).values())!={1} or set(a for a,*_ in matches)!=set(metadata):
            raise ValueError(f'Week {week}: expected 40 unique teams and 20 matchups.')
        if roster is None: roster = {a:(v['conference'],v['division']) for a,v in metadata.items()}
        if roster != {a:(v['conference'],v['division']) for a,v in metadata.items()}: raise ValueError(f'Week {week}: roster or conference/division changed; review manually.')
        for a,b,sa,sb,c in matches:
            if metadata[a]['conference']!=c or metadata[b]['conference']!=c or a==b: raise ValueError(f'Week {week}: invalid conference matchup.')
            v=totals[a]; v[0]+=sa>sb; v[1]+=sa<sb; v[2]+=sa==sb; v[3]+=sa; v[4]+=sb
            if v!=metadata[a].pop('check'): raise ValueError(f'Week {week}, {a}: matchup totals disagree with standings.')
            games.append((week,a,b,sa,sb))
        latest=metadata
    book.close()
    return latest,games

def main():
    p=argparse.ArgumentParser(description=__doc__); p.add_argument('workbook', type=Path); p.add_argument('--output', type=Path, default=ROOT/'data'); args=p.parse_args()
    teams,games=extract(args.workbook); out=args.output; out.mkdir(parents=True,exist_ok=True)
    previous={}
    if (out/'teams.csv').exists():
        with (out/'teams.csv').open(encoding='utf-8',newline='') as f: previous={r['owner']:int(r['team_id']) for r in csv.DictReader(f)}
        if set(previous)!=set(teams): raise ValueError('Existing roster differs; use a fresh output directory for a new season.')
    if (out/'results.csv').exists():
        with (out/'results.csv').open(encoding='utf-8',newline='') as f: old=max((int(r['week']) for r in csv.DictReader(f)),default=0)
        if old>max(g[0] for g in games): raise ValueError('Refusing to discard later weeks already imported.')
    ids=previous or {a:i for i,a in enumerate(sorted(teams),1)}
    def write(name,header,rows):
        with (out/name).open('w',encoding='utf-8',newline='') as f:
            w=csv.writer(f,lineterminator='\n'); w.writerow(header); w.writerows(rows)
    write('teams.csv',['team_id','owner','team_name','conference','division'],([ids[a],*map(teams[a].get,['owner','team_name','conference','division'])] for a in sorted(teams,key=ids.get)))
    write('results.csv',['week','team_id','opponent_id','points_for','points_against'],([w,ids[a],ids[b],f'{sa:.2f}',f'{sb:.2f}'] for w,a,b,sa,sb in sorted(games,key=lambda g:(g[0],ids[g[1]]))))
    print(f'Imported {len(teams)} teams, {len(games)} team-week results, through Week {max(g[0] for g in games)} into {out}')

if __name__=='__main__': main()
