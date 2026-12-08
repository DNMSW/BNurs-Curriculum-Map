function exportCSV() {
  const fu = getFilteredUnits();
  const rows = [[
    'Unit Code', 'Unit Title', 'Year', 'Level', 'Credits', 'Semester', 'Status', 'Pathways', 'Placement',
    'Spec Version', 'Outcome Code', 'Category', 'Outcome Text',
    'NMC (in approved specification)', 'NMC (suggested, requires confirmation)', 'Programme Outcomes (suggested, requires confirmation)', 'Assessment'
  ]];
  fu.forEach(u => u.outcomes.forEach(o => rows.push([
    u.code, u.title, u.year, u.level, u.credits, u.semester, u.status, (u.pathways || []).join('; '), u.placement ? 'Yes' : 'No',
    u.spec.version, o.specCode || '', o.category, o.text,
    (o.nmc || []).join('; '), (o.nmcSuggested || []).join('; '), (o.poSuggested || []).join('; '), u.assessment
  ])));
  const csv = rows.map(r => r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `curriculum_mapping_${filters.pathway}.csv`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}
