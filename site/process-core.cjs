'use strict';
// CX360 – estado del proceso: Plan, procedimientos, cronograma, pruebas y cumplimiento del Alcance.
// Funciones puras, sin red ni DOM. Los datos llegan del registro privado (RPC cx_cmt_review_snapshot).
// La lectura es interna: no califica incumplimiento contractual ni libera pruebas.
const pc = require('./plan-core.cjs');
const sc = require('./specialty-core.cjs');
const ag = require('./agenda-core.cjs');
const ax = require('./aconex-core.cjs');

const LEAD_WEEKS = 6; // Anexo 12, num. 8.1: procedimientos de prueba 6 semanas antes de la puesta en marcha del sistema.
const STATUS = {
  NO_CUMPLE: {label: 'No cumple', tone: 'red', hint: 'Hay evidencia de que falta o de que pasó la fecha.'},
  OBSERVADO: {label: 'Observado', tone: 'red', hint: 'Se presentó o se hizo, y tiene observaciones o rechazo.'},
  SIN_EVIDENCIA: {label: 'Sin evidencia', tone: 'orange', hint: 'No figura en lo consultado. No prueba que no exista.'},
  NO_VERIFICADO: {label: 'Por verificar', tone: 'orange', hint: 'Falta consultar la fuente.'},
  PENDIENTE: {label: 'Aún no corresponde', tone: '', hint: 'Depende de una etapa posterior.'},
  CUMPLE: {label: 'Cumple', tone: 'green', hint: 'Hay evidencia registrada.'},
};
const ORDER = Object.keys(STATUS);
const {dmy} = ax;
const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const fold = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const isDate = v => /^\d{4}-\d\d-\d\d$/.test(String(v || ''));

// Última matriz de cumplimiento cargada.
function compliance(records) {
  return (records || []).filter(r => r.type === 'technical_reference' && r.payload?.kind === 'scope_compliance')
    .sort((a, b) => String(b.payload.cut).localeCompare(String(a.payload.cut)))[0]?.payload || null;
}
const milestone = (records, name) => (ax.register(records)?.accepted?.rows || []).find(r => new RegExp(`\\b${name}\\b`).test(r.title))?.finish || '';

// ---------- Procedimientos frente al cronograma ----------
function procedureFacts({cmt, records, today}) {
  const g = ag.agenda({cmt, records, today}), by = {};
  for (const x of g.items) by[x.doc.key] = (by[x.doc.key] || 0) + 1;
  const late = g.items.filter(x => isDate(x.activity.proposed_start) && !['aceptado', 'comentarios'].includes(x.doc.key) && pc.addDays(x.activity.proposed_start, -7 * LEAD_WEEKS) < today).length;
  const docs = {};
  for (const p of g.procs) { const k = ag.procedureState(p); docs[k] = (docs[k] || 0) + 1; }
  return {total: g.items.length, by, late, docs, procs: g.procs.length, notices: g.items.filter(x => x.notice?.status === 'VENCIDO').length, agenda: g};
}
// ---------- Datos que se recalculan con los registros vigentes ----------
const LIVE = {
  procedures(input) {
    const f = procedureFacts(input), ok = f.by.aceptado || 0;
    if (!f.total) return {status: 'NO_VERIFICADO', seen: 'No hay un cronograma de referencia para comparar.'};
    const parts = [ok ? `${ok} con procedimiento aceptado` : 'ninguna con procedimiento aceptado sin comentarios', f.by.comentarios ? `${f.by.comentarios} aceptado con comentarios` : '', f.by.rechazado || f.by.observado ? `${(f.by.rechazado || 0) + (f.by.observado || 0)} rechazado u observado` : '', f.by.revision ? `${f.by.revision} en revisión` : '', f.by.sin ? `${f.by.sin} sin procedimiento registrado` : ''].filter(Boolean);
    return {status: ok === f.total ? 'CUMPLE' : f.late ? 'NO_CUMPLE' : 'PENDIENTE', seen: `De ${n(f.total, 'actividad', 'actividades')} del cronograma: ${parts.join(', ')}.${f.late ? ` En ${f.late} ya pasó la fecha de seis semanas.` : ''}`};
  },
  notices(input) {
    const t = ax.register(input.cmt?.records)?.tests, f = procedureFacts(input);
    if (!t) return {status: 'NO_VERIFICADO', seen: 'No hay datos de avisos de prueba.'};
    const late = f.notices ? ` En ${n(f.notices, 'actividad', 'actividades')} ya pasó la fecha del aviso de dos semanas.` : '';
    if (!t.npi_commissioning) return {status: 'SIN_EVIDENCIA', seen: `Ninguna NPI de comisionamiento entre las ${t.npi_count} revisadas al ${dmy(t.checked_on)}.${late}`};
    return {status: 'OBSERVADO', seen: `${n(t.npi_commissioning, 'NPI de comisionamiento', 'NPI de comisionamiento')} al ${dmy(t.checked_on)}. Compruebe que cada prueba tenga la suya.${late}`};
  },
  defects(input, base) {
    const list = ax.defects(input.cmt?.records, input.today), known = Boolean(ax.register(input.cmt?.records)?.defects);
    if (!known) return {status: 'NO_VERIFICADO', seen: 'No hay datos de defectos.'};
    if (!list.length) return {status: 'NO_VERIFICADO', seen: 'No hay defectos abiertos en el registro. Compruebe el cierre con la Supervisión.'};
    return {status: 'OBSERVADO', seen: [`Hay ${n(list.length, 'defecto (NOD) abierto', 'defectos (NOD) abiertos')} en sistemas por comisionar.`, base].filter(Boolean).join(' ')};
  },
  systems(input, base) {
    // El catálogo completo viene con la revisión: cada especialista solo recibe los sistemas de su especialidad.
    const cur = ag.schedules(input.cmt?.records)[0], all = compliance(input.cmt?.records)?.catalog || [];
    if (!cur || !all.length) return {status: 'NO_VERIFICADO', seen: base || ''};
    const used = cur.activities.flatMap(a => ag.splitCodes(a.catalog_system)), out = all.filter(code => !used.includes(code));
    return {status: out.length || base ? 'OBSERVADO' : 'CUMPLE', seen: [out.length ? `El cronograma no menciona ${out.length} de ${all.length} sistemas del catálogo: ${out.join(', ')}.` : '', base].filter(Boolean).join(' ')};
  },
};
const dueOf = (row, records) => {
  if (row.due_rule) { const end = milestone(records, row.due_rule.from); return isDate(end) ? pc.addDays(end, row.due_rule.days) : ''; }
  return row.due || '';
};
function rows(input) {
  const c = compliance(input.cmt?.records);
  if (!c) return [];
  return (c.rows || []).map(row => {
    const live = row.live && LIVE[row.live] ? LIVE[row.live](input, row.seen) : {}, x = {...row, ...live}, due = dueOf(row, input.cmt?.records);
    if (!STATUS[x.status]) x.status = 'NO_VERIFICADO';
    return {...x, due, projected: Boolean(row.due_rule), links: row.links || [], refs: row.refs || [], specialties: row.specialties || [], systems: row.systems || []};
  });
}
function count(list) {
  const out = Object.fromEntries(ORDER.map(k => [k, 0]));
  for (const x of list) out[x.status]++;
  return {...out, total: list.length, open: list.length - out.CUMPLE - out.PENDIENTE};
}
function sc3(input) {
  const c = compliance(input.cmt?.records);
  if (!c?.sc3) return null;
  return {...c.sc3, projected: milestone(input.cmt?.records, 'SC3'), physical: milestone(input.cmt?.records, 'KD6'),
    conditions: c.sc3.conditions.map(x => ({...x, ...(x.live && LIVE[x.live] ? LIVE[x.live](input, x.seen) : {})}))};
}

// ---------- Etapas ----------
function stages(input) {
  const records = input.cmt?.records, reg = ax.register(records), c = compliance(records), f = procedureFacts(input), pend = ax.pending(records, input.today), out = [];
  // Quién debe el siguiente paso: partes, cantidad y lo más atrasado.
  const reply = test => {
    const xs = pend.filter(test);
    if (!xs.length) return null;
    const t = ax.totals(xs), who = ax.byParty(xs);
    return {refs: xs.length === 1 ? [xs[0].ref] : [], tone: t.late || t.today ? 'red' : 'orange',
      text: xs.length === 1 ? `Responde: ${ax.PARTIES[xs[0].by] || xs[0].by}${xs[0].due ? `, ${dmy(xs[0].due)}` : ''}` : `Respuestas pendientes: ${who.map(([k, l]) => `${ax.PARTIES[k]} ${l.length}`).join(', ')}`,
      status: xs.length === 1 ? xs[0].state.label : t.late ? n(t.late, 'vencida', 'vencidas') : t.today ? n(t.today, 'vence hoy', 'vencen hoy') : 'En plazo'};
  };
  if (reg?.plan) {
    const p = reg.plan;
    out.push({key: 'plan', title: 'Plan de Comisionamiento', tone: p.status === 'ACEPTADO' ? 'green' : p.status === 'RECHAZADO' ? 'red' : 'orange', state: ax.DECISIONS[p.status] || p.status,
      text: `El GP lo devolvió el ${dmy(p.decided_on)}, con ${n(p.unresolved, 'incidencia sin resolver', 'incidencias sin resolver')}.`, note: c?.plan_note || '', next: reply(x => x.ref === p.ref), refs: [p.ref], go: 'go-plan'});
    if (p.status !== 'RECHAZADO') out.at(-1).text = `Decisión del GP: ${dmy(p.decided_on)}.`;
  }
  const d = f.docs, bad = (d.rechazado || 0) + (d.observado || 0);
  if (f.procs || f.total) out.push({key: 'proc', title: 'Procedimientos', tone: f.by.sin || bad ? 'red' : d.revision || d.comentarios ? 'orange' : 'green',
    state: !d.aceptado && d.comentarios ? `${d.comentarios} de ${f.procs} ${d.comentarios === 1 ? 'aceptado' : 'aceptados'}, con comentarios` : `${d.aceptado || 0} de ${f.procs} aceptados`, text: [d.aceptado && d.comentarios ? `${n(d.comentarios, 'aceptado con comentarios', 'aceptados con comentarios')}` : '', d.rechazado ? n(d.rechazado, 'rechazado', 'rechazados') : '', d.observado ? n(d.observado, 'observado', 'observados') : '', d.revision ? `${d.revision} en revisión` : ''].filter(Boolean).join(', ').replace(/^./, x => x.toUpperCase()) + '.',
    note: f.by.sin ? `${f.by.sin} de ${f.total} actividades del cronograma no tienen procedimiento registrado.` : '', next: reply(x => x.procedure), refs: [], go: 'go-acc'});
  const cur = f.agenda.current, rev = cur?.official_review;
  if (cur) out.push({key: 'crono', title: 'Cronograma de comisionamiento', tone: rev ? 'red' : 'orange', state: rev ? 'Observado' : 'En revisión',
    text: rev ? `ANIN lo devolvió el ${dmy(rev.on)} con ${n((rev.items || []).length, 'observación', 'observaciones')}, ${n((rev.items || []).filter(x => x.severity === 'CRITICA').length, 'crítica', 'críticas')}.` : `Emitido el ${dmy(cur.issued)}.`,
    note: `Propone del ${dmy(cur.proposed_start)} al ${dmy(cur.proposed_finish)}. No es programa aceptado.`, next: rev ? reply(x => x.ref === rev.ref) : null, refs: rev ? [rev.ref] : [], go: 'go-schedule'});
  if (reg) {
    const nod = ax.defects(records, input.today).length, t = reg.tests;
    out.push({key: 'prueba', title: 'Pruebas y energización', tone: nod || !t?.npi_commissioning ? 'red' : 'orange', state: t?.npi_commissioning ? `${t.npi_commissioning} avisos` : 'Sin avisos de prueba',
      text: `${nod ? `${n(nod, 'defecto (NOD) abierto', 'defectos (NOD) abiertos')} en sistemas por comisionar.` : 'Sin defectos abiertos registrados.'}${reg.seal && !reg.seal.confirmed ? ' No se encontró la confirmación de SEAL.' : ''}`,
      note: f.notices ? `En ${n(f.notices, 'actividad', 'actividades')} ya pasó la fecha del aviso de dos semanas al Supervisor.` : '', next: null, refs: reg.seal && !reg.seal.confirmed ? [reg.seal.request_ref] : [], go: 'axr-go:defectos'});
  }
  if (c) {
    const k = count(rows(input)), s = sc3(input);
    out.push({key: 'alcance', title: 'Alcance y SC3', tone: k.open ? 'red' : k.PENDIENTE ? 'orange' : 'green', state: `${k.CUMPLE} de ${k.total} exigencias cumplidas`,
      text: `${k.NO_CUMPLE + k.OBSERVADO} no se cumplen o están observadas, ${k.SIN_EVIDENCIA + k.NO_VERIFICADO} sin evidencia o por verificar y ${k.PENDIENTE} aún no corresponden.`,
      note: s?.projected ? `La SC3 se proyecta al ${dmy(s.projected)}.` : '', next: null, refs: [], go: 'process-tab:alcance'});
  }
  return out;
}
// Titular: nunca afirma cumplimiento si queda algo sin acreditar.
function headline(input) {
  const list = rows(input);
  if (!list.length) return null;
  const k = count(list);
  return {...k, text: k.CUMPLE === k.total ? 'Las exigencias revisadas tienen evidencia de cumplimiento.' : k.open ? 'Hoy el comisionamiento todavía no cumple lo que pide el Alcance.' : 'Lo exigible a la fecha tiene evidencia. Faltan entregas de etapas posteriores.'};
}

// ---------- Situación por sistema ----------
function systems(input, specialty = '') {
  const records = input.cmt?.records, f = procedureFacts(input), pend = ax.pending(records, input.today), nod = ax.defects(records, input.today);
  const has = (list, code) => (list || []).some(ref => sc.refIncludes(ref, code));
  return (input.records || []).filter(r => r.kind === 'system' && !['REVOCADO', 'ARCHIVADO'].includes(r.state) && (!specialty || r.specialty === specialty)).map(r => {
    const code = r.payload.code, acts = f.agenda.items.filter(x => has(x.systems, code)), procs = f.agenda.procs.filter(p => has(p.systems, code));
    const start = acts.map(x => x.activity.proposed_start).filter(isDate).sort()[0] || '', finish = acts.map(x => x.activity.proposed_finish).filter(isDate).sort().at(-1) || '';
    const worst = ['sin', 'rechazado', 'observado', 'revision', 'comentarios', 'aceptado'].find(k => acts.some(x => x.doc.key === k)) || (procs.length ? ag.procedureState(procs[0]) : 'sin');
    const defects = nod.filter(d => has(d.systems, code)), pending = pend.filter(x => has(x.systems, code)), alerts = (ax.register(records)?.alerts || []).filter(a => has(a.systems, code));
    const missing = [];
    if (!acts.length) missing.push('Incluirlo en el cronograma o confirmar que no aplica');
    if (worst === 'sin') missing.push(procs.length ? 'Completar los procedimientos de todas sus actividades' : 'Presentar el procedimiento');
    else if (worst === 'rechazado') missing.push('Nueva revisión del procedimiento');
    else if (worst === 'observado') missing.push('Decisión del GP y cierre de las incidencias del procedimiento');
    else if (worst === 'revision') missing.push('Decisión del GP sobre el procedimiento');
    else if (worst === 'comentarios') missing.push('Levantar los comentarios del procedimiento');
    if (defects.length) missing.push(`Cerrar ${defects.map(d => d.id).join(', ')}`);
    return {code, id: r.id, title: r.payload.title, specialty: r.specialty, acts, procs, start, finish, doc: ag.DOC_STATES[worst], docKey: worst, defects, pending, alerts, missing, leadLate: isDate(start) && !['aceptado', 'comentarios'].includes(worst) && pc.addDays(start, -7 * LEAD_WEEKS) < input.today};
  }).sort((a, b) => (a.start || '9999').localeCompare(b.start || '9999') || a.code.localeCompare(b.code, 'es', {numeric: true}));
}

// ---------- Qué falta ----------
// Lo ya notificado viene de Aconex con su plazo. El resto son exigencias abiertas sin un pedido registrado.
function missing(input, specialty = '') {
  const notified = ax.pending(input.cmt?.records, input.today, specialty), known = new Set(ax.pending(input.cmt?.records, input.today).map(x => x.id));
  const unasked = rows(input).filter(x => !['CUMPLE', 'PENDIENTE'].includes(x.status) && !x.live && !x.links.some(id => known.has(id)) && (!specialty || !x.specialties.length || x.specialties.includes(specialty)));
  const later = rows(input).filter(x => x.status === 'PENDIENTE' && (!specialty || !x.specialties.length || x.specialties.includes(specialty))).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
  return {notified, unasked, later};
}

// ---------- Impresión y descarga ----------
const srcText = (row, docs) => row.src.map(s => `${docs.find(d => d.doc === s.doc)?.name || s.doc}, ${s.num}`).join('; ');
function csvRows(input) {
  const c = compliance(input.cmt?.records);
  if (!c) return [];
  return [['Código', 'Grupo', 'Exigencia', 'Fuente', 'Situación', 'Qué se encontró', 'Qué falta', 'Responde', 'Fecha', 'Referencias'],
    ...rows(input).map(x => [x.id, c.groups.find(g => g.key === x.group)?.title || x.group, x.req, srcText(x, c.docs || []), STATUS[x.status].label, x.seen, x.gap, ax.PARTIES[x.by] || x.by, x.due ? dmy(x.due) + (x.projected ? ' (según SC3 proyectada)' : '') : '', x.refs.join(', ')])];
}

// ---------- Respuestas directas del asistente ----------
function intent(question) {
  const q = fold(question);
  // Si la pregunta nombra un sistema, responden la agenda o los documentos.
  if (ag.systemsIn(question).length) return null;
  if (/\b(se )?(cumpl\w+)\b.*\balcance\b|\balcance\b.*\b(cumpl\w+)\b|\bincumpl\w+\b.*\balcance\b/.test(q)) return 'alcance';
  if (/\bque (nos )?falta\b.*\b(sc3|puesta en marcha|culminar|proceso|comisionamiento|alcance)\b|^que (nos )?falta$/.test(q)) return 'falta';
  if (/\bcomo (va|vamos|esta|estamos|sigue)\b.*\b(proceso|comisionamiento)\b|\b(estado|situacion|resumen) (general )?del (proceso|comisionamiento)\b/.test(q)) return 'estado';
  return null;
}
function answer(question, input) {
  const it = intent(question), c = compliance(input.cmt?.records);
  if (!it || !c) return null;
  const foot = `\n\nLectura interna del ${dmy(c.cut)}, con Aconex al ${dmy(c.aconex_cut)}. No califica incumplimiento contractual: eso corresponde al GP. El detalle está en «Estado del proceso».`;
  const next = x => x ? ` ${x.text} (${x.status.toLowerCase()}).` : '';
  if (it === 'estado') return {intent: it, answer: [`**${headline(input).text}**`, '', ...stages(input).map(s => `- **${s.title}: ${s.state.toLowerCase()}.** ${s.text}${s.note && s.key !== 'plan' ? ' ' + s.note : ''}${next(s.next)}`)].join('\n') + foot};
  const list = rows(input), k = count(list), s = sc3(input);
  if (it === 'alcance') {
    const bad = list.filter(x => ['NO_CUMPLE', 'OBSERVADO'].includes(x.status));
    return {intent: it, answer: [`**${headline(input).text}** De ${k.total} exigencias revisadas, ${k.CUMPLE} ${k.CUMPLE === 1 ? 'se cumple' : 'se cumplen'}, ${bad.length} no se cumplen o están observadas, ${k.SIN_EVIDENCIA + k.NO_VERIFICADO} no tienen evidencia o están por verificar y ${k.PENDIENTE} aún no corresponden.`, '', ...bad.map(x => `- **${x.req}** (${srcText(x, c.docs || [])}). ${x.seen}`)].join('\n') + foot};
  }
  const m = missing(input, input.specialty || '');
  return {intent: it, answer: [...(s ? [`**Para la SC3** (${s.src})${s.projected ? `, proyectada al ${dmy(s.projected)}` : ''}:`, ...s.conditions.map(x => `- ${x.what}: ${STATUS[x.status].label.toLowerCase()}. ${x.seen}`), ''] : []),
    `**Ya notificado: ${m.notified.length}.** Lo más urgente:`, ...m.notified.slice(0, 5).map(x => `- ${ax.PARTIES[x.by] || x.by}: ${x.title ? x.title + '. ' : ''}${x.what} (${x.state.label.toLowerCase()}) · ${x.ref}`), '',
    `**Sin un pedido registrado: ${m.unasked.length}.**`, ...m.unasked.map(x => `- ${x.gap}. ${srcText(x, c.docs || [])}.`)].join('\n') + foot};
}

module.exports = {LEAD_WEEKS, STATUS, ORDER, compliance, milestone, procedureFacts, rows, count, sc3, stages, headline, systems, missing, csvRows, srcText, intent, answer};
