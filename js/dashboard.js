// Dashboard configuration and state
const metrics = {
  rank: {
    label: 'Record ranking', title: 'Overall standing by week', axis: 'Overall rank', ranked: true,
    description: `All ${teams.length} positions, ranked by record, then cumulative points for. Rank 1 is best.`
  },
  prank: {
    label: 'Points ranking', title: 'Scoring rank by week', axis: 'Points rank', ranked: true,
    description: `All ${teams.length} positions, ranked only by cumulative points for. Rank 1 is best.`
  },
  points: {
    label: 'Cumulative points', title: 'Cumulative points for', axis: 'Cumulative points',
    description: 'Running season scoring totals for every team.'
  },
  weekly: {
    label: 'Weekly points', title: 'Points scored each week', axis: 'Weekly points',
    description: 'Individual weekly scores rather than season totals.'
  }
};

const range = n => Array.from({length: n}, (_, i) => i + 1);
const weeks = range(teams[0].record.length);
const last = weeks.length - 1;
const ids = Object.keys(teams).map(Number);
const selected = new Set();
let metric = 'rank';

const $ = id => document.getElementById(id);
const elements = Object.fromEntries(['tabs', 'chart', 'charttitle', 'description', 'summary',
  'teams', 'search', 'conference', 'selection', 'reset'].map(id => [id, $(id)]));
const format = n => n.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const final = (team, key) => team[key][last];
const eligible = i => !elements.conference.value || teams[i].conf === elements.conference.value;
const visibleIds = () => ids.filter(eligible);
const color = i => `hsl(${Math.round((i * 137.508) % 360)},${i % 2 ? 65 : 76}%,${i % 3 === 0 ? 38 : 46}%)`;

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function toggle(i) {
  selected.has(i) ? selected.delete(i) : selected.add(i);
  render();
}

// Sidebar and selection summaries
function teamButton(i) {
  const t = teams[i];
  const button = node('button', selected.has(i) ? 'team selected' : 'team');
  const swatch = node('span', 'swatch');
  swatch.style.background = color(i);
  const names = node('span', 'names');
  names.append(node('strong', '', t.owner), node('span', 'sub', `${t.name} · ${t.conf}`));
  const score = metric === 'rank' ? final(t, 'record') : format(final(t, metric === 'prank' ? 'points' : metric));
  button.append(node('span', 'rank', final(t, metric === 'prank' ? 'prank' : 'rank')),
    swatch, names, node('span', 'score', score));
  button.setAttribute('aria-pressed', selected.has(i));
  button.onclick = () => toggle(i);
  return button;
}

function renderList() {
  const query = elements.search.value.toLowerCase().trim();
  const direction = metrics[metric].ranked ? 1 : -1;
  const matches = visibleIds()
    .filter(i => `${teams[i].owner} ${teams[i].name}`.toLowerCase().includes(query))
    .sort((a, b) => direction * (final(teams[a], metric) - final(teams[b], metric)));
  elements.teams.replaceChildren(...matches.map(teamButton));
  elements.selection.textContent = selected.size
    ? `${selected.size} highlighted · ${matches.length} matching teams`
    : `${matches.length} teams · none highlighted`;
}

function renderSummary() {
  const cards = [...selected].filter(eligible).map(i => {
    const t = teams[i];
    const card = node('div', 'stat');
    card.append(node('small', '', `${t.owner} · Week ${weeks.length}`),
      node('strong', '', `#${final(t, 'rank')} · ${final(t, 'record')}`),
      node('small', '', `${format(final(t, 'points'))} PF · Points rank #${final(t, 'prank')}`));
    return card;
  });
  elements.summary.replaceChildren(...cards);
}

// Chart construction: one shared trace and layout for every metric.
const hoverFields = [
  'Week %{x}', 'Record: %{customdata[1]}', 'Weekly PF: %{customdata[2]:,.2f}',
  'Total PF: %{customdata[3]:,.2f}', 'Overall rank: #%{customdata[4]}',
  'Points rank: #%{customdata[5]}'
];

function trace(i) {
  const t = teams[i];
  const highlighted = selected.has(i);
  const muted = selected.size > 0 && !highlighted;
  return {
    type: 'scatter', mode: 'lines+markers', name: t.owner, x: weeks, y: t[metric], meta: i,
    customdata: weeks.map((_, j) => [t.name, t.record[j], t.weekly[j], t.points[j], t.rank[j], t.prank[j]]),
    line: {color: muted ? '#b6c1cd' : color(i), width: highlighted ? 3.7 : 1.4},
    marker: {size: highlighted ? 7 : 4},
    opacity: muted ? .23 : highlighted ? 1 : .8,
    hovertemplate: [`<b>${t.owner}</b>`, '%{customdata[0]}', ...hoverFields].join('<br>') + '<extra></extra>'
  };
}

function renderChart() {
  const m = metrics[metric];
  const traces = visibleIds().sort((a, b) => Number(selected.has(a)) - Number(selected.has(b))).map(trace);
  const axis = {gridcolor: '#e9edf2', zeroline: false};
  const yTicks = m.ranked
    ? {range: [teams.length + .5, .5], tickmode: 'array', tickvals: range(teams.length), tickfont: {size: 11}, fixedrange: false}
    : {rangemode: 'tozero', tickformat: ',.0f'};
  Plotly.react(elements.chart, traces, {
    height: m.ranked ? 970 : 710,
    margin: {l: 66, r: 24, t: 24, b: 55},
    paper_bgcolor: '#ffffff', plot_bgcolor: '#ffffff', showlegend: false,
    hovermode: 'closest', hoverdistance: 18, dragmode: 'zoom',
    font: {family: 'system-ui, sans-serif', color: '#334155', size: 12},
    xaxis: {...axis, title: 'Week', tickmode: 'array', tickvals: weeks, range: [.7, weeks.length + .3]},
    yaxis: {...axis, ...yTicks, title: m.axis},
    hoverlabel: {bgcolor: '#142436', font: {color: '#ffffff', size: 13}},
    uirevision: metric
  }, {
    responsive: true, displaylogo: false, scrollZoom: false,
    modeBarButtonsToRemove: ['select2d', 'lasso2d'],
    toImageButtonOptions: {filename: `fantasy_${metric}_week${weeks.length}`, scale: 2}
  });
}

function render() {
  const m = metrics[metric];
  elements.charttitle.textContent = m.title;
  elements.description.textContent = m.description;
  for (const button of elements.tabs.children) {
    const active = button.dataset.metric === metric;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', active);
  }
  renderList();
  renderSummary();
  renderChart();
}

// Wire controls once; rendering is entirely driven by the shared state.
for (const [key, m] of Object.entries(metrics)) {
  const button = node('button', '', m.label);
  button.dataset.metric = key;
  button.onclick = () => { metric = key; render(); };
  elements.tabs.append(button);
}
elements.search.oninput = renderList;
elements.conference.onchange = () => {
  for (const i of selected) if (!eligible(i)) selected.delete(i);
  render();
};
elements.reset.onclick = () => {
  selected.clear();
  elements.conference.value = elements.search.value = '';
  render();
};
render();
elements.chart.on('plotly_click', ({points}) => {
  const i = points[0]?.data.meta;
  if (Number.isInteger(i)) toggle(i);
});
