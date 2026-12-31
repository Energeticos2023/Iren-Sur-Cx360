'use strict';
// CX360 – registro de correspondencia Aconex: pendientes, alertas tempranas, avisos de prueba y programa aceptado.
// Funciones puras, sin red ni DOM. El contenido llega del registro privado (RPC cx_cmt_review_snapshot).
// CX360 no consulta ni escribe en Aconex: todo dato vale a la fecha de corte del registro.
const pc = require('./plan-core.cjs');
const sc = require('./specialty-core.cjs');
const ag = require('./agenda-core.cjs');

const SOON_DAYS = 7;
const PARTIES = {CONTRATISTA: 'Contratista', SUPERVISION: 'Supervisión', ANIN: 'ANIN', TODOS: 'Todas las partes'};
const DECISIONS = {RECHAZADO: 'Rechazado', ACEPTADO_CON_COMENTARIOS: 'Aceptado con comentarios', ACEPTADO: 'Aceptado', EN_REVISION: 'En revisión'};
const AGREEMENTS = {ATENDIDO: ['Atendido', 'green'], FUERA_DE_PLAZO: ['Atendido fuera de plazo', 'orange'], PENDIENTE: ['Pendiente', 'red'], NO_VERIFICADO: ['Sin acreditar', 'orange'], EN_DESACUERDO: ['En desacuerdo', 'red']};
const fold = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const isDate = v => /^\d{4}-\d\d-\d\d$/.test(String(v || ''));
const dmy = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : '—'; };

// Último registro cargado. Los anteriores se conservan en la base.
function register(records) {
  const list = (records || []).filter(r => r.type === 'technical_reference' && r.payload?.kind === 'aconex_register');
  return list.sort((a, b) => String(b.payload.cut).localeCompare(String(a.payload.cut)))[0]?.payload || null;
}
const mailOf = (reg, ref) => (reg?.mails || []).find(m => m.ref === ref) || null;
// Solo enlaces HTTPS y sin credenciales; el identificador debe ser numérico.
function linkOf(reg, ref) {
  const m = mailOf(reg, ref), t = String(reg?.url_template || '');
  if (!m || !/^\d+$/.test(String(m.id || '')) || !/^https:\/\/[^@\s<>"]+$/.test(t) || !t.includes('{id}')) return '';
  return t.replace('{id}', m.id);
}

// ---------- Pendientes ----------
function dueStatus(due, today) {
  if (!isDate(due)) return {key: 'SIN_PLAZO', label: 'Sin plazo registrado', tone: 'orange', days: null};
  const days = pc.daysBetween(today, due);
  if (days < 0) return {key: 'VENCIDO', label: `Vencido hace ${-days} ${days === -1 ? 'día' : 'días'}`, tone: 'red', days};
  if (days === 0) return {key: 'HOY', label: 'Vence hoy', tone: 'red', days};
  if (days <= SOON_DAYS) return {key: 'POR_VENCER', label: `Faltan ${days} ${days === 1 ? 'día' : 'días'}`, tone: 'orange', days};
  return {key: 'EN_PLAZO', label: 'En plazo', tone: 'green', days};
}
function pending(records, today, specialty = '') {
  const reg = register(records), out = [];
  for (const p of ag.procedures(records)) {
    const x = p.aconex?.pending;
    if (x) out.push({id: p.code, by: x.by, what: x.what, title: p.title, ref: x.ref, due: x.due || null, note: p.aconex.note || '', refs: [], specialties: [p.specialty, ...p.also].filter(Boolean), systems: p.systems, procedure: p.code, revision: p.revision, acc: p.acc});
  }
  for (const x of reg?.pending || []) out.push({...x, title: '', refs: x.refs || [], specialties: x.specialties || [], systems: x.systems || []});
  const order = {VENCIDO: 0, HOY: 0, POR_VENCER: 1, SIN_PLAZO: 2, EN_PLAZO: 3};
  return out.filter(x => !specialty || !x.specialties.length || x.specialties.includes(specialty))
    .map(x => ({...x, state: dueStatus(x.due, today)}))
    .sort((a, b) => order[a.state.key] - order[b.state.key] || String(a.due || '9').localeCompare(String(b.due || '9')) || a.what.localeCompare(b.what));
}
const byParty = list => Object.keys(PARTIES).map(k => [k, list.filter(x => x.by === k)]).filter(([, xs]) => xs.length);
function totals(list) {
  const n = k => list.filter(x => x.state.key === k).length;
  return {total: list.length, late: n('VENCIDO'), today: n('HOY'), soon: n('POR_VENCER'), open: n('SIN_PLAZO')};
}

// ---------- Defectos notificados por la Supervisión (NOD) ----------
// `turn` indica quién debe el siguiente paso según el último correo del hilo. El cierre lo decide la Supervisión.
function defects(records, today, {specialty = '', systems = null, closed = false} = {}) {
  const order = {VENCIDO: 0, HOY: 0, POR_VENCER: 1, SIN_PLAZO: 2, EN_PLAZO: 3};
  return (register(records)?.defects || []).filter(d => (d.status === 'CERRADA') === closed)
    .filter(d => !specialty || !(d.specialties || []).length || d.specialties.includes(specialty))
    .filter(d => !systems || touches(d.systems, systems))
    .map(d => ({...d, specialties: d.specialties || [], systems: d.systems || [], state: dueStatus(d.due, today)}))
    .sort((a, b) => Boolean(b.priority) - Boolean(a.priority) || order[a.state.key] - order[b.state.key] || String(a.due || '9').localeCompare(String(b.due || '9')) || a.id.localeCompare(b.id));
}

// ---------- Vínculo con las actividades del cronograma ----------
const touches = (systems, own) => (systems || []).some(ref => own.some(code => sc.refIncludes(ref, code)));
// Condiciones oficiales que afectan a los sistemas indicados.
function conditions(records, systems) {
  const reg = register(records), sched = ag.schedules(records)[0], out = [];
  for (const a of reg?.alerts || []) if (touches(a.systems, systems)) out.push({tone: a.tone || 'orange', title: a.title, text: a.text, refs: a.refs || []});
  for (const d of reg?.defects || []) if (d.status !== 'CERRADA' && touches(d.systems, systems)) out.push({tone: 'red', title: `${d.id}: defecto abierto`, text: [`${d.title}.`, d.action].filter(Boolean).join(' '), refs: [d.last_ref || d.ref]});
  for (const o of sched?.official_review?.items || []) if (touches(o.systems, systems)) out.push({tone: o.severity === 'CRITICA' ? 'red' : 'orange', title: `ANIN observó el cronograma (${o.id})`, text: o.text, refs: [sched.official_review.ref]});
  return out;
}
function warningsFor(records, systems) {
  return (register(records)?.warnings || []).filter(w => touches(w.systems, systems));
}

// ---------- Programa aceptado frente a la propuesta ----------
// Días calendario: positivo si la propuesta va después de lo aceptado.
function againstAccepted(records, specialty = '') {
  const reg = register(records), cur = ag.schedules(records)[0];
  if (!reg?.accepted?.rows?.length) return null;
  const acts = cur?.activities || [];
  const rows = reg.accepted.rows.filter(r => !specialty || !r.specialty || r.specialty === specialty).map(r => {
    const set = r.match?.length ? acts.filter(a => r.match.includes(a.source_code)) : r.kind === 'COMISIONAMIENTO' ? acts.filter(a => a.specialty === r.specialty) : [];
    const valid = set.filter(a => isDate(a.proposed_start) && isDate(a.proposed_finish));
    if (!valid.length) return {...r, proposed: null};
    const start = valid.map(a => a.proposed_start).sort()[0], finish = valid.map(a => a.proposed_finish).sort().at(-1);
    return {...r, proposed: {start, finish, count: valid.length, startShift: isDate(r.start) ? pc.daysBetween(r.start, start) : null, finishShift: isDate(r.finish) ? pc.daysBetween(r.finish, finish) : null}};
  });
  return {...reg.accepted, rows, schedule: cur};
}
const acceptedFor = (records, activity) => (register(records)?.accepted?.rows || []).filter(r => r.match?.includes(activity.source_code));

// ---------- Búsqueda en el índice de correos ----------
function search(records, query) {
  const reg = register(records), q = fold(query);
  if (!reg) return [];
  if (!q) return reg.mails || [];
  const words = q.split(' ');
  return (reg.mails || []).filter(m => { const t = fold([m.ref, m.subject, m.status, dmy(m.on)].join(' ')); return words.every(w => t.includes(w)); });
}
const partyOf = ref => /^JYS-/i.test(ref) ? 'CONTRATISTA' : /^CNCI-/i.test(ref) ? 'SUPERVISION' : /^ANIN-/i.test(ref) ? 'ANIN' : '';

// ---------- Respuestas directas del asistente ----------
const SPEC_TERMS = [['IIEE', /\biiee\b|electric[ao]s?|media tension|tableros?|electrogeno|transformador/], ['IISS', /\biiss\b|sanitari[ao]s?|desague|agua (fria|caliente|blanda)/], ['IIMM', /\biimm\b|mecanic[ao]s?|gases|climatizacion|ventilacion/], ['TIC', /\btic\b|comunicaciones|tecnologias?|perifoneo|alarma de incendio|\bdaci\b/], ['EM', /\bem\b|equipamiento|equipos? medicos?|biomedic|traslado/], ['SSOMA', /\bssoma\b|seguridad y salud/]];
const WHO = [['CONTRATISTA', /contratista|\bjys\b/], ['SUPERVISION', /supervision|supervisor|\bcci\b/], ['ANIN', /\banin\b|gerente de proyecto|\bgp\b/]];
const METHOD = /\b(como|criterios?|que pruebas|instrumentos?|herramientas?|epp|valores?|limites?|anticipacion|contiene|contener)\b/;
function intent(question) {
  const q = fold(question), raw = String(question || '');
  const code = raw.match(/\b(?:(?:JYS|ANIN|CNCI)-[A-Z]+-)?(PCom|CCom|SMC|QSC|EWN|RESEWN|EXT|REXT|TRN|TIN|NOD|PMI|RNCE)-\s?(\d{3,6})\b/i) || raw.match(/\b(?:(?:JYS|ANIN|CNCI)-[A-Z]+-)?(PCom|CCom|SMC|QSC|EWN|RESEWN|EXT|REXT|TRN|TIN)\s?(\d{3,6})\b/i);
  const by = WHO.find(([, re]) => re.test(q))?.[0] || '', specialty = SPEC_TERMS.find(([, re]) => re.test(q))?.[0] || '';
  if (code) return {kind: 'correo', code: `${code[1]}-${code[2].padStart(6, '0')}`, by, specialty};
  const nod = q.match(/\b(?:nods?|defectos?)\s*(?:n\s*o?\s*)?0*(\d{1,3})\b/);
  if (nod || /\bnods?\b|(?<!\bpor )\bdefectos?\b/.test(q)) return {kind: 'defecto', id: nod?.[1] || '', by, specialty};
  const nat = q.match(/\b(?:nat|alerta(?: temprana)?)\s*(?:n\s*o?\s*)?(\d{1,3})\b/);
  if (nat) return {kind: 'alerta', id: nat[1], by, specialty};
  if (/\bnpi\b|\bnrp\b|aviso(s)? de prueba|\bfat\b|pruebas? en fabrica/.test(q)) return {kind: 'pruebas', by, specialty};
  if (METHOD.test(q) && !/\bcomo (va|van|esta|estan|sigue|siguen)\b/.test(q)) return null;
  if (/alertas? tempranas?|\bnats?\b/.test(q)) return {kind: 'alerta', id: '', by, specialty};
  if (/\bquien(es)?\b.*\b(es|son|esta|ve|revisa|atiende|designad\w*|responsables?|especialistas?|supervisor(es)?|jefe|coordinador)\b|\b(equipo|especialistas?) (de comisionamiento|designad\w*)|\bdesignad[ao]s\b/.test(q) && !/debe|pendiente|vencid/.test(q)) return {kind: 'equipo', by, specialty};
  if (/\b(vencid[ao]s?|por vencer|sin respuesta|falta(n)? responder|deben? (responder|contestar|presentar|entregar|levantar)|pendientes? de respuesta|respuestas? pendientes?)\b|\bpendientes?\b.*\b(contratista|supervision|anin|jys|aconex)\b|\b(contratista|supervision|anin|jys)\b.*\bpendientes?\b/.test(q)) return {kind: 'pendientes', by, specialty};
  if (/\bsc3\b|\bkd6\b|programa aceptado|cronograma aceptado|\bseal\b/.test(q)) return {kind: 'programa', by, specialty};
  if (/plan de comisionamiento|plan (de )?cx/.test(q) && /estado|acepta|aproba|rechaz|observ|vigente/.test(q)) return {kind: 'plan', by, specialty};
  return null;
}
function answer(question, {cmt, today, specialty = ''}) {
  const records = cmt?.records, reg = register(records), it = intent(question);
  if (!reg || !it) return null;
  const foot = `\n\nFuente: correspondencia Aconex consultada el ${dmy(reg.cut)}. Verifique en Aconex si hubo movimientos posteriores.`;
  const done = lines => ({answer: lines.join('\n') + foot, intent: it});
  if (it.kind === 'correo') {
    const hits = (reg.mails || []).filter(m => m.ref.toLowerCase().endsWith(it.code.toLowerCase()));
    if (!hits.length) return done([`**${it.code} no está en el índice de comisionamiento.** Búsquelo en Aconex: el índice solo reúne la correspondencia oficial de comisionamiento.`]);
    return done(hits.map(m => `- **${m.ref}** · ${dmy(m.on)} · ${m.subject}. Estado: ${m.status.toLowerCase()}${m.due ? `, respuesta hasta el ${dmy(m.due)}` : ''}.`));
  }
  if (it.kind === 'alerta') {
    const list = (reg.warnings || []).filter(w => !it.id || w.id.replace(/\D/g, '') === it.id);
    if (!list.length) return done([`**La NAT ${it.id} no está en el registro de comisionamiento.**`]);
    return done(list.flatMap(w => [`- **${w.id}** · ${w.title} (${w.ref}, ${dmy(w.opened)}). ${w.summary}`, ...(it.id ? (w.agreements || []).map(a => `- ${PARTIES[a.owner] || a.owner}${a.due ? `, ${dmy(a.due)}` : ''}: ${a.what}. ${(AGREEMENTS[a.result] || [a.result])[0]}.`) : []), ...(it.id && w.dispute ? [`- ${w.dispute}`] : [])]));
  }
  if (it.kind === 'defecto') {
    if (!reg.defects) return null;
    if (it.id) {
      const d = reg.defects.find(x => x.id.replace(/\D/g, '').replace(/^0+/, '') === it.id);
      if (!d) return done([`**La NOD ${it.id} no está en el registro.** Solo se cargan los defectos que afectan a sistemas por comisionar.`]);
      return done([`- **${d.id}** · ${d.title} (${d.ref}, ${dmy(d.opened)}). ${d.status === 'CERRADA' ? 'Cerrada' : 'Abierta'}. ${[d.summary, d.action].filter(Boolean).join(' ')}`, ...(d.status === 'CERRADA' ? [] : [`- Sigue: ${PARTIES[d.turn] || d.turn}${d.due ? `, plazo ${dmy(d.due)} (${dueStatus(d.due, today).label.toLowerCase()})` : ''}. Último correo: ${d.last_ref}.`])]);
    }
    const own = ag.systemsIn(question), spec = own.length ? '' : it.specialty || (it.by ? '' : specialty), list = defects(records, today, {specialty: sc.SPECS[spec] ? spec : '', systems: own.length ? own : null}).filter(d => !it.by || d.turn === it.by);
    if (!list.length) return done(['**Sin defectos abiertos para esa consulta en el registro.**']);
    return done([`**${list.length} ${list.length === 1 ? 'defecto abierto' : 'defectos abiertos'}:**`, ...list.map(d => `- **${d.id}** · ${d.title}. Sigue: ${PARTIES[d.turn] || d.turn}${d.due ? `, ${dmy(d.due)} (${d.state.label.toLowerCase()})` : ''} · ${d.last_ref}`)]);
  }
  if (it.kind === 'pruebas') {
    const t = reg.tests;
    if (!t) return null;
    const spec = it.specialty, list = (t.results || []).filter(r => !spec || r.specialties.includes(spec));
    return done([t.npi_commissioning ? `**${t.npi_commissioning} avisos de prueba de comisionamiento** entre los ${t.npi_count} revisados.` : `**No se encontró ningún aviso (NPI) de pruebas de comisionamiento.** ${t.note}`, '', '**Resultados (NRP) registrados:**', ...list.map(r => `- ${r.nrp} · ${r.title}: ${(DECISIONS[r.result] || r.result).toLowerCase()}, ACC #${r.acc}.`)]);
  }
  if (it.kind === 'equipo') {
    const list = (reg.team || []).filter(m => (!it.by || m.org === it.by) && (!it.specialty || m.specialty === it.specialty) && (!/\bjefe\b|\bcoordinador\b/.test(fold(question)) || /jefe|coordinador/i.test(m.role)));
    if (!list.length) return null;
    return done(list.map(m => `- **${m.name}** · ${PARTIES[m.org]}${m.specialty ? ` · ${m.specialty}` : ''} · ${m.role} (${m.ref}).`));
  }
  if (it.kind === 'programa') {
    const c = againstAccepted(records, it.specialty);
    if (!c) return null;
    const q = fold(question), only = /\bsc3\b/.test(q) ? c.rows.filter(r => /SC3/.test(r.title)) : /\bkd6\b/.test(q) ? c.rows.filter(r => /KD6/.test(r.title)) : /\bseal\b/.test(q) ? c.rows.filter(r => /SEAL/.test(r.title)) : c.rows;
    const lines = only.map(r => `- **${r.title}**: ${r.start ? `${dmy(r.start)} al ` : ''}${dmy(r.finish)}${r.proposed ? `. El cronograma de comisionamiento propone ${dmy(r.proposed.start)} al ${dmy(r.proposed.finish)}` : ''}.`);
    if (/\bseal\b/.test(q) && reg.seal && !reg.seal.confirmed) lines.push(`- **No se encontró la confirmación de SEAL.** El Contratista pidió la inspección para el ${dmy(reg.seal.requested_for)} (${reg.seal.request_ref}).`);
    return done([`${c.title}, aceptado por el GP el ${dmy(c.decided_on)} (${c.ref}):`, '', ...lines, '', c.note]);
  }
  if (it.kind === 'plan') {
    const p = reg.plan;
    if (!p) return null;
    return done([`**${p.title}: ${(DECISIONS[p.status] || p.status).toLowerCase()}** el ${dmy(p.decided_on)} (${p.ref}, ACC #${p.acc}), con ${p.unresolved} incidencias sin resolver.`, '', ...p.trail.map(x => `- ${dmy(x.on)} · ${x.ref} · ${x.what}.`)]);
  }
  const spec = it.specialty || (it.by ? '' : specialty), all = pending(records, today, sc.SPECS[spec] ? spec : '').filter(x => !it.by || x.by === it.by);
  const late = /vencid/.test(fold(question)), list = late ? all.filter(x => ['VENCIDO', 'HOY'].includes(x.state.key)) : all;
  if (!list.length) return done([`**Sin respuestas ${late ? 'vencidas' : 'pendientes'} para esa consulta en el registro.**`]);
  return done(byParty(list).flatMap(([k, xs]) => [`**${PARTIES[k]}: ${xs.length}**`, ...xs.map(x => `- ${x.title ? x.title + '. ' : ''}${x.what}${x.due ? `. Plazo: ${dmy(x.due)}` : ''} (${x.state.label.toLowerCase()}) · ${x.ref}`), '']));
}

module.exports = {SOON_DAYS, PARTIES, DECISIONS, AGREEMENTS, register, mailOf, linkOf, dueStatus, pending, byParty, totals, defects, conditions, warningsFor, againstAccepted, acceptedFor, search, partyOf, intent, answer, dmy};
