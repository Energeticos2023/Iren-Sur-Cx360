'use strict';
// CX360 – agenda del equipo: cronograma de referencia, versiones, estado del procedimiento y avisos.
// Funciones puras, sin red ni DOM. Los datos llegan del registro privado (RPC cx_cmt_review_snapshot).
// Nada de lo calculado aquí libera una prueba ni equivale a programa aceptado.
const pc = require('./plan-core.cjs');
const sc = require('./specialty-core.cjs');
const sp = require('./scope-core.cjs');

const NOTICE_DAYS = 14;      // Anexo 12, num. 3 o: mínimo 2 semanas para pruebas acordadas para presenciar.
const STALE_DAYS = 15;       // Un corte de ACC con más días debe volver a consultarse.
const HORIZON = 14;
const fold = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const isDate = v => /^\d{4}-\d\d-\d\d$/.test(String(v || ''));
const dayOf = v => String(v || '').slice(0, 10);

// ---------- Cronogramas ----------
const issuedOn = p => dayOf(p.issued_on || p.data_cut);
function schedules(records) {
  return (records || []).filter(r => r.type === 'schedule_review' && Array.isArray(r.payload?.activities) && r.payload.activities.length)
    .map(r => ({code: r.code, source_ref: r.source_ref, ...r.payload, issued: issuedOn(r.payload)}))
    .sort((a, b) => b.issued.localeCompare(a.issued) || String(b.code).localeCompare(String(a.code)));
}
const activityKey = a => a.key || fold(a.title);

// Cambio de cada actividad frente a una versión anterior (días calendario del inicio y del fin).
function compare(previous, next) {
  const before = new Map((previous?.activities || []).map(a => [activityKey(a), a]));
  const after = new Set((next?.activities || []).map(activityKey));
  const shift = (a, b) => isDate(a) && isDate(b) ? pc.daysBetween(a, b) : null;
  const rows = new Map();
  for (const a of next?.activities || []) {
    const old = before.get(activityKey(a));
    rows.set(activityKey(a), old
      ? {start: shift(old.proposed_start, a.proposed_start), finish: shift(old.proposed_finish, a.proposed_finish), from: old, moved: old.specialty !== a.specialty ? old.specialty : null}
      : {added: true});
  }
  return {rows, removed: (previous?.activities || []).filter(a => !after.has(activityKey(a)))};
}

// ---------- Procedimientos (revisiones ACC registradas) ----------
const CLOSED = /^(cerrado|closed)$/i, ANSWERED = /^(completado|respondido)$/i, NOT_IN_ACC = /no registrad|no acreditad|sin registro|hallazgo interno/i;
function issueCounts(list) {
  const out = {total: list.length, open: 0, answered: 0, closed: 0, internal: 0, critical: 0, serious: 0};
  for (const i of list) {
    const st = String(i.status || i.state || '');
    if (CLOSED.test(st)) { out.closed++; continue; }
    if (NOT_IN_ACC.test(st)) out.internal++; else if (ANSWERED.test(st)) out.answered++; else out.open++;
    if (/^cr[ií]tica$/i.test(i.severity || '')) out.critical++;
    if (/^grave$/i.test(i.severity || '')) out.serious++;
  }
  out.pending = out.total - out.closed;
  return out;
}
function procedures(records) {
  const map = new Map();
  for (const r of records || []) {
    const p = r.payload || {};
    if (r.type !== 'technical_reference' || !p.document_code) continue;
    const full = p.kind === 'acc_snapshot', issues = p.issues || p.acc_issues || [];
    const item = {
      code: r.code, document: p.document_code, revision: p.document_revision || p.revision || '',
      title: p.short_title || p.title || p.document_code, specialty: p.specialty || '',
      also: p.also_specialties || [], systems: p.systems || [p.system_code || p.system].filter(Boolean), covers: p.covers || '',
      acc: p.acc_review_number || p.acc_review || '', opinion: p.opinion || '', opinion_note: p.opinion_note || '',
      decision: p.final_decision || 'NO_VERIFICADA', decision_ref: p.final_decision_ref || '', decided: dayOf(p.final_decision_on), aconex: p.aconex || null, next: p.next_action || p.critical_control || '',
      issues, counts: issueCounts(issues),
      captured: dayOf(p.issue_snapshot_on || p.source_captured_on || p.date), due: p.review_due_on || '', issued: dayOf(p.document_date), full,
    };
    const key = fold(item.document) + '|' + fold(item.revision), old = map.get(key);
    if (!old || (full && !old.full) || (full === old.full && item.captured > old.captured)) map.set(key, item);
  }
  return [...map.values()].sort((a, b) => b.captured.localeCompare(a.captured));
}
const splitCodes = ref => String(ref || '').split(/[,;]/).map(s => s.trim()).filter(Boolean);
function proceduresFor(activity, procs) {
  const own = splitCodes(activity.catalog_system);
  return procs.filter(p => p.systems.some(ref => own.some(code => sc.refIncludes(ref, code)))
    && !(activity.no_procedure_for || []).some(x => p.document.endsWith(x)));
}

// Estado documental de la actividad. Nunca devuelve «liberada»: la liberación exige más que el procedimiento.
const DOC_STATES = {
  sin: {label: 'Sin procedimiento registrado', tone: 'red', hint: 'No figura en CX360. Compruebe en ACC y Aconex: la ausencia aquí no prueba que no exista.'},
  rechazado: {label: 'Procedimiento rechazado', tone: 'red', hint: 'El Gerente de Proyecto lo devolvió. Falta que el Contratista presente la nueva revisión. No usar para ejecutar.'},
  observado: {label: 'Procedimiento observado', tone: 'red', hint: 'Tiene observaciones sin cerrar o recomendación de rechazo. No usar para ejecutar.'},
  revision: {label: 'Procedimiento en revisión', tone: 'orange', hint: 'Falta el pronunciamiento de los especialistas y la decisión del Gerente de Proyecto.'},
  comentarios: {label: 'Procedimiento aceptado con comentarios', tone: 'orange', hint: 'El Gerente de Proyecto lo aceptó con comentarios. Faltan levantar las incidencias y los demás requisitos de la prueba.'},
  aceptado: {label: 'Procedimiento aceptado', tone: 'green', hint: 'Faltan los demás requisitos: liberación previa, instrumentos, SSOMA, personal y testigos.'},
};
// La decisión final registrada manda sobre la recomendación individual y sobre las incidencias cargadas.
function procedureState(p) {
  if (p.decision === 'ACEPTADO') return 'aceptado';
  if (/^ACEPTADO/.test(p.decision)) return 'comentarios';
  if (/RECHAZ/i.test(p.decision)) return 'rechazado';
  if (/RECHAZ/i.test(p.opinion) || p.counts.pending > 0) return 'observado';
  return 'revision';
}
function documentState(activity, procs) {
  const list = proceduresFor(activity, procs);
  if (!list.length) return {key: 'sin', ...DOC_STATES.sin, list};
  const order = ['rechazado', 'observado', 'revision', 'comentarios', 'aceptado'];
  const key = order.find(k => list.some(p => procedureState(p) === k));
  return {key, ...DOC_STATES[key], list};
}

// ---------- Agenda ----------
function notice(activity, today) {
  if (!isDate(activity.proposed_start)) return null;
  const by = pc.addDays(activity.proposed_start, -NOTICE_DAYS), days = pc.daysBetween(today, by);
  return {by, days, status: days < 0 ? 'VENCIDO' : days <= 7 ? 'POR VENCER' : 'EN PLAZO'};
}
// Una actividad corresponde a su especialidad de origen y a la que tiene el sistema en el catálogo.
function specialtiesOf(activity, records) {
  const set = new Set([activity.specialty]);
  for (const code of splitCodes(activity.catalog_system)) {
    const sys = (records || []).find(r => r.kind === 'system' && r.payload?.code === code);
    if (sys?.specialty) set.add(sys.specialty);
  }
  return [...set].filter(Boolean);
}
function agenda({cmt, records, today, specialty = '', horizon = HORIZON}) {
  const list = schedules(cmt?.records), current = list[0] || null, previous = list[1] || null, first = list.length > 1 ? list[list.length - 1] : null;
  const procs = procedures(cmt?.records);
  if (!current) return {current: null, previous, first, versions: list, procs, items: [], now: [], next: [], later: [], past: [], today, horizon};
  const delta = compare(first, current), end = pc.addDays(today, horizon);
  const items = current.activities.map(a => {
    const valid = isDate(a.proposed_start) && isDate(a.proposed_finish) && a.proposed_start <= a.proposed_finish;
    const phase = !valid ? 'invalid' : a.proposed_finish < today ? 'past' : a.proposed_start <= today ? 'now' : a.proposed_start <= end ? 'next' : 'later';
    return {activity: a, key: activityKey(a), phase, specs: specialtiesOf(a, records), doc: documentState(a, procs), notice: notice(a, today),
      change: first ? delta.rows.get(activityKey(a)) : null, systems: splitCodes(a.catalog_system)};
  }).filter(x => !specialty || x.specs.includes(specialty))
    .sort((a, b) => String(a.activity.proposed_start).localeCompare(String(b.activity.proposed_start)) || String(a.activity.source_code).localeCompare(String(b.activity.source_code)));
  const by = p => items.filter(x => x.phase === p);
  const mine = p => !specialty || p.specialty === specialty || p.also.includes(specialty) || items.some(x => x.doc.list.includes(p));
  return {current, previous, first, versions: list, removed: delta.removed, procs: procs.filter(mine), items, now: by('now'), next: by('next'), later: by('later'), past: by('past'), invalid: by('invalid'), today, end, horizon};
}
// Sistemas del catálogo que ninguna actividad del cronograma menciona.
function uncovered(current, records, specialty = '') {
  if (!current) return [];
  const used = new Set(current.activities.flatMap(a => splitCodes(a.catalog_system)));
  return (records || []).filter(r => r.kind === 'system' && !['REVOCADO', 'ARCHIVADO'].includes(r.state) && (!specialty || r.specialty === specialty) && !used.has(r.payload.code))
    .sort((a, b) => String(a.payload.code).localeCompare(String(b.payload.code)));
}
// Qué comprobar antes de la prueba, tomado de la matriz de alcance privada.
function checklist(item, scope) {
  const systems = scope?.systems || {};
  return item.systems.map(code => {
    const d = systems[code];
    if (!d) return null;
    const pre = sp.groupsFor(d, 'pre'), pru = sp.groupsFor(d, 'pru');
    return {code, title: d.title || code, groups: [...pre, ...pru], pending: d.pendientes || [], interfaces: d.interfaces || []};
  }).filter(Boolean);
}
const isStale = (captured, today) => isDate(captured) && pc.daysBetween(captured, today) > STALE_DAYS;

// ---------- Respuestas directas del asistente ----------
const TERMS = [
  ['EL-01', /puesta a tierra|pozos? a tierra|pararrayos|spda/], ['EL-02', /media tension|subestacion|transformador seco|celdas? de mt/],
  ['EL-03', /grupo electrogeno|transferencia|\btta\b/], ['EL-04', /tableros?/], ['EL-05', /\bsai\b|\bups\b|aislamiento/], ['EL-06', /iluminacion|alumbrado|mecanismos|tomacorriente/],
  ['ME-01', /ventilacion|inyeccion|inyectores?|extraccion de aire/], ['ME-02', /climatizacion|aire acondicionado|split|\bvrv\b|\bvrf\b/], ['ME-03', /gases|oxigeno|vacio|aire medicinal|aire industrial|anestesic/],
  ['ME-04', /montacarga|ascensor/], ['ME-05', /diesel|combustible/], ['CI-01', /contra ?incendios?\b|\baci\b/],
  ['SA-04', /agua fria/], ['SA-05', /agua blanda/], ['SA-06', /agua caliente|calentador/], ['SA-07', /desague|drenaje|pluvial/],
  ['TI-00', /energia ininterrumpida/], ['TI-01', /cableado/], ['TI-02', /conectividad|seguridad informatica|\bred lan\b/], ['TI-03', /procesamiento|almacenamiento|servidores/], ['TI-04', /relojes?/],
  ['TI-05', /telefonia/], ['TI-06', /cctv|videovigilancia|video vigilancia|camaras/], ['TI-07', /deteccion|alarma de incendio|\bdaci\b/], ['TI-08', /sonido|perifoneo/], ['TI-09', /radio/], ['TI-10', /iptv|television|catv/],
  ['TI-11', /asistencia|control de acceso/], ['TI-14', /teleconsulta|telesalud/], ['EQ-01', /lavachatas?/],
];
const SPEC_TERMS = [['IIEE', /\biiee\b|electric[ao]s?/], ['IISS', /\biiss\b|sanitari[ao]s?/], ['IIMM', /\biimm\b|mecanic[ao]s?/], ['TIC', /\btic\b|comunicaciones|tecnologias? de (la )?informacion/], ['EM', /\bem\b|equipamiento|equipos? medicos?|biomedic/]];
const WHEN = /\b(hoy|manana|semana|proxim[ao]s?|toca|programad[ao]s?|cronograma|agenda|cuando|que fecha|fechas?|calendario)\b/;
const STATUS = /\b(incidencias?|observacion(es)?|observad[ao]s?|rechazad[ao]s?|estado|revision(es)?|acc|procedimientos?)\b/;
// Preguntas de método («¿cómo se mide…?») van siempre a los documentos, no a la agenda.
const METHOD = /\b(como|criterios?|que pruebas|que se hace|instrumentos?|herramientas?|epp|equipos se usan|precomisionamiento|valores?|limites?|manual|capacita\w*|avis\w*|anticipacion|contener|contiene)\b/;

// Sistemas que nombra una pregunta, por código o por término habitual.
const systemsIn = question => { const q = fold(question); return [...new Set([...(String(question).toUpperCase().match(/\b(?:EL|SA|CI|ME|TI|EQ)-\d{2}\b/g) || []), ...TERMS.filter(([, re]) => re.test(q)).map(([c]) => c)])]; };
function intent(question) {
  const q = fold(question), systems = systemsIn(question);
  const specialty = SPEC_TERMS.find(([, re]) => re.test(q))?.[0] || '';
  if (METHOD.test(q) && !/\bcomo (va|van|esta|estan|sigue|siguen)\b/.test(q)) return null;
  if (WHEN.test(q)) return {kind: 'agenda', systems, specialty};
  if (STATUS.test(q) && (systems.length || /procedimientos?|incidencias?/.test(q))) return {kind: 'procedimiento', systems, specialty};
  return null;
}
const dmy = iso => { const [y, m, d] = dayOf(iso).split('-'); return d ? `${d}/${m}/${y}` : '—'; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function countsText(c) {
  const parts = [];
  if (c.open) parts.push(plural(c.open, 'abierta', 'abiertas'));
  if (c.answered) parts.push(plural(c.answered, 'respondida sin cierre', 'respondidas sin cierre'));
  if (c.internal) parts.push(plural(c.internal, 'hallazgo no publicado en ACC', 'hallazgos no publicados en ACC'));
  if (c.closed) parts.push(plural(c.closed, 'cerrada', 'cerradas'));
  return parts.join(', ') || 'sin incidencias registradas';
}
// Total oficial al cierre del flujo, si consta; el detalle cargado puede ser parcial.
const officialText = p => p.aconex && Number.isInteger(p.aconex.unresolved) ? `${plural(p.aconex.unresolved, 'incidencia sin resolver', 'incidencias sin resolver')} en ACC${p.decided ? ' al ' + dmy(p.decided) : ''}` : '';
const range = a => a.proposed_start === a.proposed_finish ? dmy(a.proposed_start) : `${dmy(a.proposed_start)} al ${dmy(a.proposed_finish)}`;
function answer(question, input) {
  const it = intent(question);
  if (!it) return null;
  const specialty = it.specialty || (it.systems.length ? '' : input.specialty || '');
  const g = agenda({...input, specialty});
  if (!g.current) return null;
  const match = x => !it.systems.length || x.systems.some(s => it.systems.includes(s));
  const ref = g.current.source_code || String(g.current.code_label || '').split(',')[0] || 'del Contratista';
  const foot = `Fuente: cronograma ${ref} del ${dmy(g.current.issued)}, propuesta en revisión. No es programa aceptado ni libera pruebas.`;
  if (it.kind === 'procedimiento') {
    const procs = g.procs.filter(p => !it.systems.length || p.systems.some(ref => it.systems.some(s => sc.refIncludes(ref, s))));
    if (!procs.length) return {answer: `**No hay un procedimiento registrado en CX360 para esa consulta.** Compruebe en ACC y Aconex: la ausencia aquí no prueba que no exista.\n\n${foot}`, intent: it};
    const lines = procs.map(p => `- **${p.title}** (${p.document.slice(-9)}, ${p.revision}${p.acc ? ', ACC #' + p.acc : ''}): ${DOC_STATES[procedureState(p)].label.toLowerCase()}. ${officialText(p) ? officialText(p) + '. Detalle cargado: ' : ''}${countsText(p.counts)}. Corte del ${dmy(p.captured)}${!p.decision_ref && isStale(p.captured, input.today) ? ', vuelva a consultar ACC' : ''}.${p.aconex?.pending ? `\n- Responde: ${{CONTRATISTA: 'Contratista', SUPERVISION: 'Supervisión', ANIN: 'ANIN'}[p.aconex.pending.by] || p.aconex.pending.by}. ${p.aconex.pending.what}${p.aconex.pending.due ? `. Plazo: ${dmy(p.aconex.pending.due)}` : ''} (${p.aconex.pending.ref}).` : ''}${p.next ? '\n- Siguiente acción: ' + p.next : ''}`);
    return {answer: lines.join('\n'), intent: it};
  }
  const line = x => `- **${x.activity.title}** · ${range(x.activity)} · ${x.doc.label.toLowerCase()}${x.notice && x.phase !== 'now' ? ` · aviso al Supervisor a más tardar el ${dmy(x.notice.by)}${x.notice.status === 'VENCIDO' ? ' (vencido)' : ''}` : ''}`;
  if (it.systems.length) {
    const xs = g.items.filter(match);
    return {answer: (xs.length ? xs.map(line).join('\n') : '**El cronograma no incluye una actividad para ese sistema.**') + `\n\n${foot}`, intent: it};
  }
  const out = [], name = specialty ? ` de ${sc.SPECS[specialty].name}` : '';
  out.push(g.now.length ? `**Para hoy, ${dmy(input.today)}${name}:**` : `**Hoy, ${dmy(input.today)}, el cronograma no programa actividades${name}.**`);
  out.push(...g.now.map(line), '');
  if (g.next.length) out.push(`**Próximos ${g.horizon} días:**`, ...g.next.map(line), '');
  else if (g.later.length) out.push('**Lo siguiente:**', line(g.later[0]), '');
  out.push(foot);
  return {answer: out.join('\n'), intent: it};
}

module.exports = {NOTICE_DAYS, HORIZON, STALE_DAYS, DOC_STATES, schedules, compare, activityKey, issueCounts, procedures, proceduresFor, procedureState, documentState, notice, specialtiesOf, agenda, uncovered, checklist, isStale, systemsIn, intent, answer, countsText, officialText, splitCodes};
