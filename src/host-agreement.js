const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmtDate = (value, options = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) =>
  value ? new Date(value + 'T12:00').toLocaleDateString('en-US', options) : '';
const clock = (value) =>
  value ? new Date('2000-01-01T' + value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '';
const moment = (value) => (value ? fmtDate(value.slice(0, 10)) + ' · ' + clock(value.slice(11)) : '');
const hours = (t) => (t.start ? clock(t.start) + ' – ' + clock(t.end) : 'All day');
const range = (a, b) => (a === b || !b ? fmtDate(a) : fmtDate(a) + ' – ' + fmtDate(b));
const windowLabel = (a, b) =>
  a ? moment(a) + ' – ' + (a.slice(0, 10) === b.slice(0, 10) ? clock(b.slice(11)) : moment(b)) : 'Not requested';
const button = (action, label, style = '') =>
  '<button type="button" class="ha-btn ' + style + '" data-host="' + action + '">' + escape(label) + '</button>';
const group = (label, value) => '<div><dt>' + escape(label) + '</dt><dd>' + escape(value) + '</dd></div>';
const facts = (items) => '<dl class="ha-facts">' + items.map(([k, v]) => group(k, v)).join('') + '</dl>';
export const roleDue = (r) => r.due || (r.status === 'Pending' ? 'FIELD' : null);
export function agreementStatus(r) {
  const due = roleDue(r);
  if (due === 'LEAGUE') return 'League reviewing changes';
  if (due === 'FIELD') return r.offer ? 'Venue reviewing changes' : 'Awaiting venue approval';
  return r.status === 'Approved'
    ? 'Host agreement approved'
    : r.status === 'Cancelled'
      ? 'Reservation cancelled'
      : 'Request declined';
}
export function agreementCalendarSessions(r, date) {
  const rows = [];
  if (r.status !== 'Approved') return rows;
  if (date >= r.date && date <= (r.endDate || r.date)) rows.push('Competition · ' + hours(r));
  for (const [label, a, b] of [
    ['Setup', r.setupFrom, r.setupUntil],
    ['Teardown', r.teardownFrom, r.teardownUntil],
  ]) {
    if (a && b && a < date + 'T24:00' && b > date + 'T00:00')
      rows.push(
        label +
          ' · ' +
          (a.slice(0, 10) === date ? clock(a.slice(11)) : 'Midnight') +
          ' – ' +
          (b.slice(0, 10) === date ? clock(b.slice(11)) : 'Midnight'),
      );
  }
  return rows;
}
function allTerms(t) {
  return [
    ['Event name', t.title],
    ['Competition', range(t.date, t.endDate)],
    ['Competition hours', hours(t)],
    ['Playing area', t.area || 'Whole venue'],
    ['Setup access', moment(t.setupFrom) || 'Not requested'],
    ['Setup ends', moment(t.setupUntil) || 'Not requested'],
    ['Teardown access', moment(t.teardownFrom) || 'Not requested'],
    ['Teardown ends', moment(t.teardownUntil) || 'Not requested'],
    ['Divisions', t.divisions || 'To confirm'],
    ['Expected teams', t.teams || 'To confirm'],
    ['Expected attendance', t.attendance ? t.attendance + ' people' : 'To confirm'],
    ['Host responsibilities', t.responsibilities || 'None specified'],
    ['Venue time zone', t.zone || 'America/Chicago'],
  ];
}
function differences(r) {
  const before = allTerms(r.previous || r),
    after = allTerms(r.offer);
  const changes = [],
    same = [];
  after.forEach(([label, next], i) => {
    const old = before[i][1];
    if (old === next) same.push([label, next]);
    else changes.push({ label, before: old, after: next });
  });
  const source = roleDue(r) === 'LEAGUE' ? 'Venue proposal' : 'League proposal';
  return (
    '<section class="ha-review"><div class="ha-section-head"><h2>Review changes</h2><span>' +
    changes.length +
    ' changed ' +
    (changes.length === 1 ? 'term' : 'terms') +
    '</span></div>' +
    '<div class="ha-diff-head"><span>Term</span><span>Previous proposal</span><span>' +
    source +
    '</span></div>' +
    changes
      .map(
        (c) =>
          '<div class="ha-diff"><strong>' +
          escape(c.label) +
          '</strong><div><small>Previously</small>' +
          escape(c.before) +
          '</div><div><small>' +
          source +
          '</small>' +
          escape(c.after) +
          '</div></div>',
      )
      .join('') +
    '</section><details class="ha-disclosure"><summary>Unchanged terms (' +
    same.length +
    ')</summary>' +
    facts(same) +
    '</details>'
  );
}
function venueFacts(t) {
  return facts([
    ['Reserved area', t.area || 'Whole venue'],
    ['Competition access', hours(t)],
    ['Setup access', windowLabel(t.setupFrom, t.setupUntil)],
    ['Teardown access', windowLabel(t.teardownFrom, t.teardownUntil)],
    ['Expected teams', t.teams || 'To confirm'],
    ['Expected attendance', t.attendance ? t.attendance + ' people' : 'To confirm'],
  ]);
}
function brandImage(url) {
  if (!url || !/^(https:\/\/|\/(?!\/)|data:image\/(png|jpeg|webp);base64,)/i.test(url)) return '';
  const src = url;
  return '<img alt="" src="' + escape(src) + '">';
}
function header(r, role, brand) {
  const t = r.status === 'Approved' ? r : r.offer || r;
  return (
    '<header class="ha-header"><div class="ha-meta"><span>Host agreement</span><span>' +
    (role === 'FIELD' ? 'Venue operations' : 'League operations') +
    '</span></div>' +
    '<h1>' +
    escape(t.title) +
    '</h1><p class="ha-match-date">' +
    escape(range(t.date, t.endDate)) +
    ' <span>·</span> ' +
    brandImage(brand.fieldLogo) +
    escape(r.fieldName) +
    '</p>' +
    '<div class="ha-signatories"><span>' +
    brandImage(brand.leagueLogo) +
    escape(r.leagueName) +
    '</span></div></header>'
  );
}
export function agreementView({ agreement: r, brand = {}, readiness = {} }, role, prepare = false) {
  const due = roleDue(r),
    mine = due === role,
    approved = r.status === 'Approved',
    active = approved || r.status === 'Pending',
    league = role === 'LEAGUE',
    t = r.offer || r;
  let body = '',
    actions = '';
  if (prepare && approved && !r.offer) {
    const access = [
      ['Setup', windowLabel(r.setupFrom, r.setupUntil)],
      ['Competition', range(r.date, r.endDate) + ' · ' + hours(r)],
      ['Teardown', windowLabel(r.teardownFrom, r.teardownUntil)],
    ];
    body =
      '<section class="ha-section"><h2>Venue preparation</h2><ol class="ha-run">' +
      access
        .filter(([, v]) => v !== 'Not requested')
        .map(([label, v]) => '<li><strong>' + label + '</strong><span>' + escape(v) + '</span></li>')
        .join('') +
      '</ol>' +
      '<h3>Host responsibilities</h3><p class="ha-note">' +
      escape(r.responsibilities || 'None specified') +
      '</p>' +
      facts([
        ['Reserved area', r.area || 'Whole venue'],
        ['Expected attendance', r.attendance ? r.attendance + ' people' : 'To confirm'],
        ['Expected teams', r.teams || 'To confirm'],
        ['Divisions', r.divisions || 'To confirm'],
      ]) +
      '</section>';
  } else if (r.offer) body = differences(r);
  else if (approved && league)
    body =
      '<section class="ha-section"><h2>Tournament readiness</h2>' +
      facts([
        ['Divisions', readiness.divisions?.join(' / ') || r.divisions || 'To configure'],
        ['Team capacity', readiness.capacity ? readiness.capacity + ' places' : 'To configure'],
        ['Registration', readiness.registrationOpen ? 'Released to players' : 'Closed'],
        ['Match schedule', readiness.schedule || 'Not generated'],
      ]) +
      '</section>';
  else
    body =
      '<section class="ha-section"><h2>' +
      (prepare ? 'Venue preparation' : approved ? 'Venue brief' : 'Requested reservation') +
      '</h2>' +
      venueFacts(t) +
      '<h3>Host responsibilities</h3><p class="ha-note">' +
      escape(t.responsibilities || 'None specified') +
      '</p></section>';
  if (mine)
    actions =
      button('accept', r.offer ? 'Accept changes' : 'Approve request', 'ha-primary') +
      button('revise', r.offer ? 'Revise proposal' : 'Suggest changes') +
      button('decline', approved ? 'Decline changes' : 'Decline', 'ha-text');
  else if (approved && !r.offer)
    actions = league
      ? button('setup', 'Open tournament setup', 'ha-primary')
      : button(prepare ? 'print' : 'prepare', prepare ? 'Print venue brief' : 'Prepare venue', 'ha-primary');
  const secondary =
    approved && !r.offer
      ? button('revise', 'Suggest changes', 'ha-text') +
        (league && readiness.announced
          ? button(
              'registration',
              readiness.registrationOpen ? 'Close registration' : 'Open registration',
              'ha-text',
            )
          : '')
      : '';
  const summary = approved
    ? 'Reserved · ' + (r.area || 'Whole venue') + ' · ' + hours(r)
    : 'Proposed · ' + (t.area || 'Whole venue') + ' · ' + hours(t);
  return (
    '<article class="ha">' +
    button('list', '‹ Date requests', 'ha-back') +
    header(r, role, brand) +
    '<div class="ha-state ' +
    (due ? 'ha-pending' : '') +
    '"><span class="ha-state-dot"></span><div><strong>' +
    escape(agreementStatus(r)) +
    '</strong><span>' +
    escape(summary) +
    '</span></div></div>' +
    (approved && r.offer
      ? '<p class="ha-retained">The current reservation stays in place while these changes are reviewed.</p>'
      : '') +
    (!r.offer && actions ? '<div class="ha-actions">' + actions + '</div>' : '') +
    (!r.offer ? '<p role="alert" data-error></p>' : '') +
    body +
    (r.offer && actions ? '<div class="ha-actions">' + actions + '</div>' : '') +
    (r.offer ? '<p role="alert" data-error></p>' : '') +
    (!r.offer
      ? '<details class="ha-disclosure"><summary>Agreement terms</summary>' + facts(allTerms(r)) + '</details>'
      : '') +
    (approved && r.offer
      ? '<details class="ha-disclosure"><summary>Current reservation</summary>' + facts(allTerms(r)) + '</details>'
      : '') +
    '<div class="ha-footer">' +
    secondary +
    (approved ? button('calendar', 'View calendar', 'ha-text') : '') +
    (active && (approved || league)
      ? button('cancel', approved ? 'Cancel reservation' : 'Withdraw request', 'ha-text')
      : '') +
    button('refresh', 'Refresh', 'ha-text') +
    '</div></article>'
  );
}
const field = (name, label, type, value, attrs = '') =>
  '<label>' +
  escape(label) +
  '<input name="' +
  name +
  '" type="' +
  type +
  '" value="' +
  escape(value) +
  '" ' +
  attrs +
  '></label>';
const option = (value, label, selected) =>
  '<option value="' +
  escape(value) +
  '"' +
  (selected === value ? ' selected' : '') +
  '>' +
  escape(label) +
  '</option>';
export function agreementForm(t, fields, editing, role, drafts = []) {
  const label = editing ? 'Propose changes' : 'Request a host venue';
  const parts = (prefix, name) =>
    '<fieldset><legend>' +
    name +
    '</legend><div class="ha-pair">' +
    field(prefix + 'From', 'From', 'datetime-local', t[prefix + 'From']) +
    field(prefix + 'Until', 'Until', 'datetime-local', t[prefix + 'Until']) +
    '</div></fieldset>';
  return (
    '<article class="ha ha-form">' +
    button(editing ? 'return' : 'list', '‹ ' + (editing ? 'Agreement' : 'Date requests'), 'ha-back') +
    '<header class="ha-header"><div class="ha-meta">PBN Field Manager <span>Host agreement</span></div><h1>' +
    label +
    '</h1></header>' +
    '<form data-host-form>' +
    (!editing && drafts.length
      ? '<label>Tournament draft<select name="eventId">' +
        option('', 'Start with a short proposal', t.eventId) +
        drafts.map((d) => option(d.id, d.name, t.eventId)).join('') +
        '</select></label>'
      : '') +
    field('title', 'Event name', 'text', t.title, 'required maxlength="100"') +
    (editing
      ? '<p class="ha-fixed">Host venue <strong>' + escape(t.fieldName) + '</strong></p>'
      : '<label>Host venue<select name="fieldId" required>' +
        option('', 'Select a verified venue', t.fieldId) +
        fields
          .map((v) => option(v.id, [v.name, v.city, v.state].filter(Boolean).join(' · '), t.fieldId))
          .join('') +
        '</select></label>') +
    '<div class="ha-pair">' +
    field('date', 'Competition date', 'date', t.date, 'required') +
    field('area', 'Playing area', 'text', t.area, 'maxlength="120" placeholder="Whole venue"') +
    '</div>' +
    '<details class="ha-disclosure" ' +
    (editing ? 'open' : '') +
    '><summary>Hours, attendance & host responsibilities</summary>' +
    field('endDate', 'Last competition day (if different)', 'date', t.endDate === t.date ? '' : t.endDate) +
    '<div class="ha-pair">' +
    field('start', 'Daily start', 'time', t.start) +
    field('end', 'Daily end', 'time', t.end) +
    '</div>' +
    field(
      'zone',
      'Venue time zone',
      'text',
      t.zone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      'required list="ha-zones"',
    ) +
    '<datalist id="ha-zones">' +
    ['America/Chicago', 'America/New_York', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles']
      .map((z) => option(z, z))
      .join('') +
    '</datalist>' +
    parts('setup', 'Setup access') +
    parts('teardown', 'Teardown access') +
    field(
      'divisions',
      'Divisions (comma separated)',
      'text',
      t.divisions,
      'placeholder="D4, D5" maxlength="980"',
    ) +
    '<div class="ha-pair">' +
    field('teams', 'Expected teams', 'number', t.teams || '', 'min="0" max="100000"') +
    field('attendance', 'Expected attendance', 'number', t.attendance || '', 'min="0" max="100000"') +
    '</div>' +
    '<label>What will the host provide?<textarea name="responsibilities" maxlength="2000">' +
    escape(t.responsibilities) +
    '</textarea></label></details>' +
    '<p role="alert" data-error></p><div class="ha-actions"><button class="ha-btn ha-primary" type="submit">' +
    (editing ? 'Send changes' : 'Send venue request') +
    '</button></div></form></article>'
  );
}
