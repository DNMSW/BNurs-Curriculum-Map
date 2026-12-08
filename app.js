/* BNurs / MNurs Curriculum Mapping – University of Manchester
 *
 * Data (data/*.json) is built from the approved unit specifications by
 * spec-extract-2026-12/build_data.py. Two kinds of mapping are kept apart everywhere:
 *   confirmed  NMC refs printed in the approved unit specification     (solid colours)
 *   suggested  drafted from the outcome wording, NOT in any spec       (amber, "requires confirmation")
 * Programme outcome links are never in the unit specifications, so all of them are "suggested".
 */
let nmc = [], units = [], programme = [], pathways = {}, pare = [], progInfo = {};
let currentView = 'nmc';
let previousView = null;
let selectedUnit = null;
let filters = { pathway: 'bnurs', year: 'all', field: 'all', search: '', suggested: true };

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const STATUS_LABEL = { core: 'Core', discovery: 'Discovery (option)', mnurs: 'MNurs only' };

async function loadData() {
  try {
    [programme, nmc, units, pathways, pare, progInfo] = await Promise.all([
      fetch('data/programmeOutcomes.json').then(r => r.json()),
      fetch('data/nmcStandards.json').then(r => r.json()),
      fetch('data/units.json').then(r => r.json()),
      fetch('data/pathways.json').then(r => r.json()).then(r => r.pathways),
      fetch('data/pareStandards.json').then(r => r.json()).then(r => r.standards),
      fetch('data/programme.json').then(r => r.json())
    ]);
    updateYear4Visibility();
    render();
  } catch (e) {
    console.error(e);
    document.getElementById('content').innerHTML =
      '<div class="empty"><p>Error loading data. Open this file via a local server (e.g. <code>npx serve .</code>) rather than directly in the browser.</p></div>';
  }
}

function updateYear4Visibility() {
  const year4Btn = document.getElementById('year4-btn');
  if (filters.pathway === 'mnurs') {
    year4Btn.style.display = 'inline-block';
  } else {
    year4Btn.style.display = 'none';
    if (filters.year === '4') {
      filters.year = 'all';
      document.querySelectorAll('.filter-btn[data-filter="year"]').forEach(b => b.classList.toggle('active', b.dataset.value === 'all'));
    }
  }
}

function setView(v, btn) {
  previousView = null;
  selectedUnit = null;
  currentView = v;
  document.querySelectorAll('.nav-btn[data-view]').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  render();
}

function showUnitDetail(code) {
  previousView = currentView;
  selectedUnit = code;
  currentView = 'unit-detail';
  document.querySelectorAll('.nav-btn[data-view]').forEach(b => b.classList.remove('active'));
  render();
  window.scrollTo(0, 0);
}

function goBack() {
  currentView = previousView || 'nmc';
  previousView = null;
  selectedUnit = null;
  document.querySelectorAll('.nav-btn[data-view]').forEach(b => {
    if (b.dataset.view === currentView) b.classList.add('active');
  });
  render();
}

/* ── Mapping helpers ──────────────────────────────────── */
const nmcConfirmed = o => o.nmc || [];
const nmcSuggested = o => filters.suggested ? (o.nmcSuggested || []) : [];
const poSuggested  = o => filters.suggested ? (o.poSuggested || []) : [];

function inPathway(u, pw) { return (u.pathways || []).includes(pw || filters.pathway); }

function getFilteredUnits() {
  const q = filters.search.toLowerCase();
  return units.filter(u => {
    if (!inPathway(u)) return false;
    if (filters.year !== 'all' && u.year !== +filters.year) return false;
    if (filters.field !== 'all') {
      const f = u.fields || [];
      if (!f.includes(filters.field) && !f.includes('All')) return false;
    }
    if (q) {
      const refs = u.outcomes.flatMap(o => [...(o.nmc || []), ...(o.nmcSuggested || []), ...(o.poSuggested || [])]).map(x => x.toLowerCase());
      const hit = u.code.toLowerCase().includes(q) || u.title.toLowerCase().includes(q) ||
        refs.some(r => r.includes(q)) || u.outcomes.some(o => o.text.toLowerCase().includes(q));
      if (!hit) return false;
    }
    return true;
  });
}

/* coverage[ref] = { confirmed: [units], suggested: [units] } */
function coverage(unitList, kind) {
  const cov = {};
  const add = (ref, u, type) => {
    cov[ref] = cov[ref] || { confirmed: [], suggested: [] };
    if (!cov[ref][type].find(x => x.code === u.code)) cov[ref][type].push(u);
  };
  unitList.forEach(u => u.outcomes.forEach(o => {
    if (kind === 'nmc') {
      nmcConfirmed(o).forEach(r => add(r, u, 'confirmed'));
      nmcSuggested(o).forEach(r => add(r, u, 'suggested'));
    } else {
      poSuggested(o).forEach(r => add(r, u, 'suggested'));
    }
  }));
  Object.values(cov).forEach(c => { c.suggested = c.suggested.filter(u => !c.confirmed.find(x => x.code === u.code)); });
  return cov;
}

function statusOf(c) {
  if (c && c.confirmed.length) return 'confirmed';
  if (c && c.suggested.length) return 'suggested';
  return 'gap';
}

const BADGE = {
  confirmed: '<span class="badge badge-ok">confirmed</span>',
  suggested: '<span class="badge badge-confirm" title="Only suggested mappings: not in any approved unit specification">requires confirmation</span>',
  gap: '<span class="badge badge-gap">gap</span>'
};

function ycls(year) { return ['', 'y1', 'y2', 'y3', 'y4'][year] || ''; }

function unitChip(u, suggested) {
  const d = u.status === 'discovery' ? ' discovery' : '';
  const s = suggested ? ' chip-suggested' : '';
  const t = esc(u.title) + (suggested ? ' (suggested mapping, requires confirmation)' : '');
  return `<span class="chip ${ycls(u.year)}${d}${s} chip-link" title="${t}" onclick="showUnitDetail('${u.code}')">${u.code}</span>`;
}

function chipRows(c) {
  if (!c) return '';
  let h = '';
  if (c.confirmed.length) h += `<div class="chip-row">${c.confirmed.map(u => unitChip(u, false)).join('')}</div>`;
  if (c.suggested.length) h += `<div class="chip-row"><span class="suggest-row-label">Suggested</span>${c.suggested.map(u => unitChip(u, true)).join('')}</div>`;
  return h;
}

function refSpan(id, type, suggested) {
  const cls = type === 'nmc' ? 'nmc-ref' : type === 'po' ? 'po-ref' : 'pare-ref';
  return `<span class="${cls}${suggested ? ' ref-suggested' : ''} ref-link" title="${suggested ? 'Suggested: requires confirmation' : 'In the approved unit specification'}" onclick="showRefPopup('${id}','${type}')">${id}${suggested ? '?' : ''}</span>`;
}

function outcomeHTML(o, u) {
  const nc = nmcConfirmed(o).map(n => refSpan(n, 'nmc', false)).join('');
  const ns = nmcSuggested(o).map(n => refSpan(n, 'nmc', true)).join('');
  const ps = poSuggested(o).map(p => refSpan(p, 'po', true)).join('');
  const noNmc = !nc && !ns;
  const needsConfirm = !nc && (ns || (o.nmcSuggested || []).length);
  const poNote = u.placement && !(o.poSuggested || []).length ? '<span class="ref-none">Placement outcome: not mapped to programme outcomes</span>' : '';
  return `<div class="outcome-item${needsConfirm ? ' outcome-unconfirmed' : ''}${noNmc && !needsConfirm ? ' outcome-flagged' : ''}">
    <div class="outcome-cat">${o.specCode ? `<span class="spec-code">${esc(o.specCode)}</span> ` : ''}${esc(o.category)}</div>
    <div class="outcome-text">${esc(o.text)}</div>
    <div class="nmc-ref-row"><span class="ref-label">NMC</span>${nc}${ns}${noNmc ? '<span class="ref-none">none in specification</span>' : ''}</div>
    <div class="nmc-ref-row" style="margin-top:0.2rem"><span class="ref-label">PO</span>${ps || poNote || '<span class="ref-none">none</span>'}</div>
  </div>`;
}

function unitInfoGrid(u) {
  const fieldMap = { MH: 'Mental Health', CYP: 'Children & Young People' };
  const fieldsText = (u.fields || []).map(f => fieldMap[f] || f).join(' · ');
  const pw = u.pathways.length === 2 ? 'BNurs and MNurs' : u.pathways[0] === 'mnurs' ? 'MNurs only' : 'BNurs only';
  return `<div class="unit-info-grid">
    <div class="unit-info-item"><span class="unit-info-label">Year</span><span class="unit-info-value">Year ${u.year}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">FHEQ level</span><span class="unit-info-value">Level ${u.level}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">Credits</span><span class="unit-info-value">${u.credits}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">Semester</span><span class="unit-info-value">${esc(u.semester || '–')}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">Status</span><span class="unit-info-value status-${u.status}">${STATUS_LABEL[u.status]}${u.placement ? ' · Placement' : ''}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">Pathway</span><span class="unit-info-value">${pw}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">Fields</span><span class="unit-info-value">${fieldsText}</span></div>
    <div class="unit-info-item"><span class="unit-info-label">Specification</span><span class="unit-info-value">${esc(u.spec.version || 'undated')}${u.spec.archiveOnly ? ' <span class="archive-tag">archive copy</span>' : ''}</span></div>
  </div>`;
}

function notesHTML(u) {
  return (u.notes || []).map(n => `<p class="unit-note">&#9888; ${esc(n)}</p>`).join('');
}

function legendHTML() {
  return `<div class="legend">
    <span class="legend-item"><span class="nmc-ref">1.7</span> In the approved unit specification</span>
    <span class="legend-item"><span class="nmc-ref ref-suggested">1.7?</span> Suggested: requires confirmation</span>
    <label class="legend-toggle"><input type="checkbox" ${filters.suggested ? 'checked' : ''} onchange="filters.suggested=this.checked;render()"> Include suggested mappings</label>
  </div>`;
}

/* ── Render dispatcher ────────────────────────────────── */
function render() {
  const c = document.getElementById('content');
  const fu = getFilteredUnits();
  if      (currentView === 'nmc')         renderNMC(c, fu);
  else if (currentView === 'programme')   renderProgramme(c, fu);
  else if (currentView === 'units')       renderUnits(c, fu);
  else if (currentView === 'pare')        renderPARE(c);
  else if (currentView === 'gaps')        renderGaps(c, fu);
  else if (currentView === 'assessments') renderAssessments(c, fu);
  else if (currentView === 'foi')         renderFOI(c);
  else if (currentView === 'unit-detail') renderUnitDetail(c);
}

function statsBar(items) {
  return `<div class="stats-bar">${items.map(([n, l, cls]) =>
    `<div class="stat ${cls || ''}"><div class="stat-num">${n}</div><div class="stat-label">${l}</div></div>`).join('')}</div>`;
}

/* ── NMC Standards view ───────────────────────────────── */
function stdItem(id, text, c) {
  const st = statusOf(c);
  return `<div class="std-item ${st === 'confirmed' ? 'covered' : st === 'suggested' ? 'unconfirmed' : 'gap'}">
    <div class="std-row"><span class="std-id">${id}</span><span class="std-text">${esc(text)}</span>${BADGE[st]}</div>
    ${chipRows(c)}
  </div>`;
}

function renderNMC(c, fu) {
  const cov = coverage(fu, 'nmc');
  const counts = { confirmed: 0, suggested: 0, gap: 0 };
  nmc.forEach(s => counts[statusOf(cov[s.id])]++);
  let html = legendHTML() + statsBar([
    [nmc.length, 'NMC proficiencies'], [counts.confirmed, 'Confirmed', 'covered'],
    [counts.suggested, 'Requires confirmation', 'unconfirmed'], [counts.gap, 'Gaps', 'gap'], [fu.length, 'Units shown']]);
  const mainStds = nmc.filter(s => typeof s.platform === 'number');
  [...new Set(mainStds.map(s => s.platform))].sort((a, b) => a - b).forEach(p => {
    const stds = mainStds.filter(s => s.platform === p);
    html += `<div class="section-hd">Platform ${p}: ${esc(stds[0].platformTitle)}</div>`;
    stds.forEach(s => html += stdItem(s.id, s.text, cov[s.id]));
  });
  const annex = nmc.filter(s => s.platform === 'Annexe');
  if (annex.length) {
    html += '<div class="section-hd">Annexes</div>';
    annex.forEach(s => html += stdItem(s.id, s.text, cov[s.id]));
  }
  c.innerHTML = html;
}

/* ── Programme Outcomes view ──────────────────────────── */
function renderProgramme(c, fu) {
  const cov = coverage(fu, 'po');
  const pos = programme.filter(p => p.programme === 'BNurs' || filters.pathway === 'mnurs');
  const counts = { confirmed: 0, suggested: 0, gap: 0 };
  pos.forEach(p => counts[statusOf(cov[p.id])]++);
  let html = legendHTML() +
    '<div class="assess-note">Unit specifications do not map their outcomes to programme outcomes, so every link here is a suggestion that requires confirmation. MNurs programme outcomes (MA1 to MD7) are shown for the MNurs pathway.</div>' +
    statsBar([[pos.length, 'Programme outcomes'], [counts.suggested, 'Suggested only', 'unconfirmed'], [counts.gap, 'Gaps', 'gap'], [fu.length, 'Units shown']]);
  [...new Set(pos.map(p => p.category))].forEach(cat => {
    const list = pos.filter(p => p.category === cat);
    html += `<div class="section-hd">${list[0].programme === 'MNurs' ? 'MNurs ' : 'BNurs '}${cat.replace('M', '')}: ${esc(list[0].categoryTitle.replace('MNurs: ', ''))}</div>`;
    list.forEach(p => html += stdItem(p.id, p.text, cov[p.id]));
  });
  c.innerHTML = html;
}

/* ── Units Overview ───────────────────────────────────── */
function unitCard(u, opts = {}) {
  return `<div class="unit-card">
    <div class="unit-card-hd">
      <div class="unit-code">${u.code}</div>
      <div class="unit-title">${esc(u.title)}</div>
      ${unitInfoGrid(u)}
    </div>
    <div class="unit-card-body">
      ${notesHTML(u)}
      ${u.outcomes.map(o => outcomeHTML(o, u)).join('')}
      <div class="assessment-block"><strong>Assessment (as stated in the unit specification):</strong><pre class="assess-pre">${esc(u.assessment) || 'Not stated'}</pre></div>
      ${opts.full ? fullSpecHTML(u) : ''}
    </div>
  </div>`;
}

function renderUnits(c, fu) {
  if (!fu.length) { c.innerHTML = '<div class="empty"><p>No units match the current filters.</p></div>'; return; }
  let html = legendHTML();
  for (let yr = 1; yr <= 4; yr++) {
    const yUnits = fu.filter(u => u.year === yr);
    if (!yUnits.length) continue;
    html += `<div class="section-hd">Year ${yr} – Level ${yr + 3}</div>`;
    yUnits.forEach(u => html += unitCard(u));
  }
  c.innerHTML = html;
}

/* ── PARE view ────────────────────────────────────────── */
function renderPARE(c) {
  const pl = units.filter(u => u.placement && inPathway(u));
  let html = statsBar([[pare.length, 'PARE proficiencies'], [0, 'Mapped', 'covered'], [pare.length, 'Not yet mapped', 'unconfirmed'], [pl.length, 'Placement units']]);
  html += `<div class="assess-note">PARE proficiencies have not yet been mapped to placement units. The placement unit specifications map their outcomes directly to the NMC proficiencies instead (see NMC Standards). Placement units on this pathway: ${pl.map(u => unitChip(u)).join(' ')}</div>`;
  [...new Set(pare.map(p => p.category))].forEach(cat => {
    html += `<div class="section-hd">${esc(cat)}</div>`;
    pare.filter(p => p.category === cat).forEach(p => {
      html += `<div class="std-item unconfirmed"><div class="std-row"><span class="std-id">${p.id}</span><span class="std-text">${esc(p.title)}</span>${BADGE.suggested.replace('requires confirmation', 'not yet mapped')}</div></div>`;
    });
  });
  c.innerHTML = html;
}

/* ── Coverage Gaps view ───────────────────────────────── */
function renderGaps(c, fu) {
  const ncov = coverage(fu, 'nmc');
  const pcov = coverage(fu, 'po');
  const pos = programme.filter(p => p.programme === 'BNurs' || filters.pathway === 'mnurs');
  const nGap = nmc.filter(s => statusOf(ncov[s.id]) === 'gap');
  const nSug = nmc.filter(s => statusOf(ncov[s.id]) === 'suggested');
  const pGap = pos.filter(p => statusOf(pcov[p.id]) === 'gap');
  const unconfirmedUnits = fu.filter(u => u.outcomes.some(o => !(o.nmc || []).length));
  let html = legendHTML() + statsBar([
    [nGap.length, 'NMC: no mapping', 'gap'], [nSug.length, 'NMC: suggested only', 'unconfirmed'],
    [pGap.length, 'Programme outcome gaps', 'gap'], [unconfirmedUnits.length, 'Units with unconfirmed outcomes', 'unconfirmed']]);
  const list = (title, arr, badge) => arr.length ? `<div class="section-hd">${title} (${arr.length})</div>` +
    arr.map(s => `<div class="std-item ${badge === 'gap' ? 'gap' : 'unconfirmed'}"><div class="std-row"><span class="std-id">${s.id}</span><span class="std-text">${esc(s.text)}</span>${BADGE[badge]}</div>${chipRows(ncov[s.id] || pcov[s.id])}</div>`).join('') : '';
  html += list('NMC proficiencies with no mapping at all', nGap, 'gap');
  html += list('NMC proficiencies covered only by suggested mappings', nSug, 'suggested');
  html += list('Programme outcomes with no mapping', pGap, 'gap');
  html += `<div class="section-hd">Units whose specification gives no NMC references for some outcomes (${unconfirmedUnits.length})</div>`;
  html += '<div class="chip-row" style="padding:0.5rem 0">' + unconfirmedUnits.map(u => {
    const n = u.outcomes.filter(o => !(o.nmc || []).length).length;
    return `<span title="${n} of ${u.outcomes.length} outcomes have no NMC refs in the specification">${unitChip(u, true)}</span>`;
  }).join('') + '</div>';
  c.innerHTML = html;
}

/* ── Assessment view ──────────────────────────────────── */
function renderAssessments(c, fu) {
  let html = '<div class="assess-note">Assessment details exactly as stated in each approved unit specification. The specifications do not state which individual outcomes each assessment task covers.</div>';
  html += '<table class="struct-table"><thead><tr><th>Unit</th><th>Year</th><th>Credits</th><th>Status</th><th>Assessment</th><th>Spec version</th></tr></thead><tbody>';
  fu.forEach(u => {
    html += `<tr><td>${unitChip(u)} ${esc(u.title)}</td><td>${u.year}</td><td>${u.credits}</td><td>${STATUS_LABEL[u.status]}</td><td><pre class="assess-pre">${esc(u.assessment) || 'Not stated'}</pre></td><td>${esc(u.spec.version)}</td></tr>`;
  });
  c.innerHTML = html + '</tbody></table>';
}

/* ── Unit Detail ──────────────────────────────────────── */
function fullSpecHTML(u) {
  const ch = u.contactHours || {};
  const chText = [['lectures', 'Lectures'], ['practicals', 'Practical classes & workshops'], ['tutorials', 'Tutorials'], ['independent', 'Independent study'], ['notional', 'Notional hours'], ['ects', 'ECTS']]
    .filter(([k]) => ch[k]).map(([k, l]) => `${l}: ${ch[k]}`).join(' · ');
  const block = (t, body) => body ? `<div class="spec-block"><div class="spec-block-hd">${t}</div><div class="spec-block-body">${esc(body)}</div></div>` : '';
  return `<div class="spec-detail">
    ${block('Aims', u.aims)}
    ${block('Brief description', u.description)}
    ${u.indicativeContent ? block('Indicative content', u.indicativeContent) : '<div class="spec-block"><div class="spec-block-hd">Indicative content</div><div class="spec-block-body muted">No separate indicative content section in this specification; see the brief description.</div></div>'}
    ${block('Learning and teaching processes', u.teaching)}
    ${chText ? block('Contact and study hours', chText) : ''}
    ${block('Unit lead (specification)', u.spec.lead)}
    ${block('Source document', u.spec.file + (u.spec.archiveOnly ? ' (archive copy)' : ''))}
  </div>`;
}

function renderUnitDetail(c) {
  const u = units.find(x => x.code === selectedUnit);
  if (!u) { c.innerHTML = '<div class="empty"><p>Unit not found.</p></div>'; return; }
  const backLabels = { nmc: 'NMC Standards', programme: 'Programme Outcomes', units: 'Units Overview', pare: 'PARE Proficiencies', gaps: 'Coverage Gaps', assessments: 'Assessments', foi: 'Information Request' };
  c.innerHTML = `<div class="unit-detail-nav"><button class="back-btn" onclick="goBack()">&#8592; ${backLabels[previousView] || 'Back'}</button></div>` +
    legendHTML() + unitCard(u, { full: true });
}

/* ── Information request view (integrated master's) ───── */
function renderFOI(c) {
  const mn = units.filter(u => inPathway(u, 'mnurs'));
  const p = progInfo;
  let h = `<div class="foi-actions no-print"><button class="back-btn" onclick="window.print()">&#128424; Print / save as PDF</button>
    <span class="muted">MNurs (integrated master's) pathway. Suggested mappings ${filters.suggested ? 'are included and marked "requires confirmation"' : 'are hidden'}.</span></div>`;
  h += `<div class="foi-doc">
  <h2>Integrated master's nursing programme: information summary</h2>
  <p><strong>${esc(p.title)}</strong><br>${esc(p.codes)}<br>Accreditation: ${esc(p.accreditation)}<br>${esc(p.awards)}</p>
  <p class="muted">Sources: ${(p.sources || []).map(s => `${esc(s.doc)} (${esc(s.date)})`).join('; ')}.</p>
  <p class="unit-note">&#9888; ${esc(p.structureWarning)}</p>

  <h3>1. Programme structure</h3>
  <p>${esc(p.coreStatement)}</p><p>${esc(p.mnursStatement)}</p>`;
  for (let yr = 1; yr <= 4; yr++) {
    const yu = mn.filter(u => u.year === yr);
    const total = yu.filter(u => u.status !== 'discovery').reduce((a, u) => a + (u.credits || 0), 0);
    h += `<h4>Year ${yr} (FHEQ Level ${yr + 3})</h4><table class="struct-table"><thead><tr><th>Code</th><th>Unit</th><th>Level</th><th>Credits</th><th>Semester</th><th>Core / optional</th><th>Assessment (summary)</th></tr></thead><tbody>`;
    yu.forEach(u => {
      const firstLine = (u.assessment || '').split('\n').slice(0, 3).join(' ');
      h += `<tr><td>${u.code}</td><td>${esc(u.title)}${u.placement ? ' <span class="muted">(placement)</span>' : ''}</td><td>${u.level}</td><td>${u.credits}</td><td>${esc(u.semester)}</td><td>${u.status === 'discovery' ? 'Optional (discovery)' : 'Core'}</td><td class="small">${esc(firstLine)}</td></tr>`;
    });
    h += `</tbody></table><p class="muted small">Core credits listed: ${total}${yr === 2 ? ' plus two 10-credit discovery units (or one discovery unit and one UCIL unit)' : ''}. 0-credit units are professional development requirements.</p>`;
  }

  const l67 = mn.filter(u => u.level >= 6);
  h += `<h3>2. Unit specifications: Level 6 and Level 7 units</h3>`;
  l67.forEach(u => {
    h += `<div class="foi-unit"><h4>${u.code} ${esc(u.title)}</h4>
      <p class="small">Level ${u.level} · ${u.credits} credits · ${u.status === 'discovery' ? 'Optional' : 'Core'} (${u.pathways.length === 2 ? 'BNurs and MNurs' : 'MNurs only'}) · Specification: ${esc(u.spec.version)}${u.spec.archiveOnly ? ' (archive copy)' : ''}</p>
      ${notesHTML(u)}
      <p><strong>Learning outcomes</strong></p><ol class="foi-ilos">${u.outcomes.map(o =>
        `<li>${o.specCode ? `<strong>${esc(o.specCode)}</strong> ` : ''}${esc(o.text)} ${nmcConfirmed(o).length ? `<span class="small">[NMC ${nmcConfirmed(o).join(', ')}]</span>` : ''}${nmcSuggested(o).length ? ` <span class="small sugg-text">[suggested NMC ${nmcSuggested(o).join(', ')}: requires confirmation]</span>` : ''}</li>`).join('')}</ol>
      ${fullSpecHTML(u)}
      <div class="spec-block"><div class="spec-block-hd">Assessment</div><pre class="assess-pre">${esc(u.assessment)}</pre></div></div>`;
  });

  const cov = coverage(mn, 'nmc');
  h += `<h3>3. Mapping to NMC Platform 5 and Platform 6</h3>
    <p class="small">Confirmed = the NMC reference is printed against a learning outcome in the approved unit specification. Suggested = drafted from the outcome wording and requires confirmation by the programme team.</p>
    <table class="struct-table"><thead><tr><th>Proficiency</th><th>Confirmed in unit specifications</th><th>Suggested (requires confirmation)</th></tr></thead><tbody>`;
  nmc.filter(s => s.platform === 5 || s.platform === 6).forEach(s => {
    const cc = cov[s.id] || { confirmed: [], suggested: [] };
    const fmt = arr => arr.map(u => `${u.code} (L${u.level})`).join(', ') || '–';
    h += `<tr class="${statusOf(cc) === 'confirmed' ? '' : statusOf(cc) === 'suggested' ? 'row-unconfirmed' : 'row-gap'}"><td><strong>${s.id}</strong> ${esc(s.text)}</td><td>${fmt(cc.confirmed)}</td><td class="sugg-text">${fmt(cc.suggested)}</td></tr>`;
  });
  h += '</tbody></table>';

  const l7p = mn.filter(u => ['NURS41000', 'NURS41010'].includes(u.code));
  h += `<h3>4. Level 7 project and placement</h3><p>The approved documents held for these are the unit specifications below. Module handbooks and placement guidance are separate documents and are not included here.</p>`;
  l7p.forEach(u => {
    h += `<div class="foi-unit"><h4>${u.code} ${esc(u.title)} (${u.credits} credits, Level ${u.level})</h4>${fullSpecHTML(u)}<div class="spec-block"><div class="spec-block-hd">Assessment</div><pre class="assess-pre">${esc(u.assessment)}</pre></div></div>`;
  });
  h += '</div>';
  c.innerHTML = h;
}

/* ── Reference popup ──────────────────────────────────── */
function showRefPopup(id, type) {
  const body = document.getElementById('ref-modal-body');
  let item, subtitle, labelClass, label;
  if (type === 'nmc') {
    item = nmc.find(s => s.id === id); if (!item) return;
    subtitle = typeof item.platform === 'number' ? `Platform ${item.platform}: ${item.platformTitle}` : item.platformTitle;
    labelClass = 'popup-label-nmc'; label = 'NMC Standard';
  } else if (type === 'po') {
    item = programme.find(p => p.id === id); if (!item) return;
    subtitle = item.categoryTitle; labelClass = 'popup-label-po'; label = `${item.programme} Programme Outcome`;
  } else {
    item = pare.find(p => p.id === id); if (!item) return;
    subtitle = item.category; labelClass = 'popup-label-pare'; label = 'PARE Proficiency';
  }
  body.innerHTML = `<div class="popup-label ${labelClass}">${label}</div><div class="popup-id">${item.id}</div>
    <div class="popup-subtitle">${esc(subtitle)}</div><div class="popup-text">${esc(item.text || item.title)}</div>`;
  document.getElementById('ref-modal').classList.add('active');
}

function closeRefPopup(e) {
  if (e && e.target !== document.getElementById('ref-modal')) return;
  document.getElementById('ref-modal').classList.remove('active');
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') document.getElementById('ref-modal').classList.remove('active');
});

/* ── Filter wiring ────────────────────────────────────── */
document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', function () {
    const ft = this.dataset.filter;
    document.querySelectorAll(`.filter-btn[data-filter="${ft}"]`).forEach(b => b.classList.remove('active'));
    this.classList.add('active');
    filters[ft] = this.dataset.value;
    if (ft === 'pathway') updateYear4Visibility();
    render();
  });
});

document.getElementById('search').addEventListener('input', function () {
  filters.search = this.value.trim();
  render();
});

loadData();
