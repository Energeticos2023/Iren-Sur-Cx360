// CX360 – agenda del equipo: Hoy, cronograma de referencia y procedimientos por actividad.
// Recibe utilidades y estado por contexto. No escribe datos ni decide liberaciones.
import ag from './agenda-core.cjs';
import sc from './specialty-core.cjs';
import * as axr from './aconex-register-ui.js';
import {icons} from './ui-icons.js';
const {SPECS} = sc;
const fmt = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : '—'; };
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic'];
const short = iso => { const [, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${Number(d)} ${MONTHS[Number(m) - 1]}` : '—'; };
const span = a => a.proposed_start === a.proposed_finish ? short(a.proposed_start) : `${short(a.proposed_start)} – ${short(a.proposed_finish)}`;
const longDay = iso => new Intl.DateTimeFormat('es-PE', {timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}).format(new Date(iso + 'T12:00:00Z'));
const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const badge = spec => SPECS[spec] ? `<span class="sbadge tone-${SPECS[spec].tone}">${icons[spec]}<b>${spec}</b></span>` : '';
const askAction = (q, spec) => 'ask-q:' + encodeURIComponent((spec || '') + '|' + q);

const currentSpec = S => S.agendaSpec === undefined ? (S.member?.specialty || '') : S.agendaSpec;
const build = (c, specialty) => ag.agenda({cmt: c.S.cmtData, records: c.records(), today: c.today, specialty});
const refLabel = g => `cronograma del Contratista del ${fmt(g.current.issued)}`;
function unavailable(c) {
  return `<div class="panel section"><h3>Agenda no disponible</h3><p>${c.S.cmtError ? c.h(c.S.cmtError) : 'No hay un cronograma de referencia en los registros autorizados.'} No se muestran fechas de memoria ni se deduce avance.</p>${c.button('Reintentar', 'refresh', 'btn ghost')}</div>`;
}

function changeText(ch, g) {
  if (!ch || !g.first) return '';
  const ref = `versión del ${fmt(g.first.issued)}`;
  if (ch.added) return `Actividad nueva frente a la ${ref}`;
  const parts = [];
  if (ch.start) parts.push(`inicio ${ch.start > 0 ? '+' : '−'}${n(Math.abs(ch.start), 'día', 'días')}`);
  if (ch.finish && ch.finish !== ch.start) parts.push(`término ${ch.finish > 0 ? '+' : '−'}${n(Math.abs(ch.finish), 'día', 'días')}`);
  if (ch.moved) parts.push(`pasó de ${ch.moved} a otra especialidad`);
  return parts.length ? `Cambio frente a la ${ref}: ${parts.join(', ')}` : '';
}
function noticeText(c, x) {
  if (!x.notice) return '';
  const reg = c.records('test').find(t => t.payload?.aconex_notice_ref && x.systems.some(s => sc.refIncludes(t.payload.system_code, s)));
  if (reg) return `Aviso al Supervisor registrado: ${reg.payload.aconex_notice_ref}`;
  const {status, by, days} = x.notice;
  const src = axr.noticeSource(c);
  if (status === 'VENCIDO') return `El aviso de 2 semanas al Supervisor debía salir a más tardar el ${fmt(by)}. No hay aviso registrado en CX360${src ? ' ' + src : ''}.`;
  return `Aviso al Supervisor a más tardar el ${fmt(by)}${days === 0 ? ' (hoy)' : days <= 7 ? ` (faltan ${n(days, 'día', 'días')})` : ''}, si la prueba se presencia.`;
}
function procLine(c, p) {
  const {h} = c;
  const ref = [p.document.slice(-9), p.revision, p.acc ? 'ACC #' + p.acc : 'sin número ACC registrado'].filter(Boolean).join(' · ');
  return `<button type="button" class="linkbtn procref" data-action="proc-open:${h(p.code)}"><strong>${h(p.title)}</strong></button> <small class="muted">${h(ref)}</small><small class="catline">${h(ag.officialText(p) || ag.countsText(p.counts))}${p.covers ? ' · ' + h(p.covers) : ''}</small>`;
}
function checklistHtml(c, x) {
  const {h} = c, list = ag.checklist(x, c.S.scope);
  const total = list.reduce((a, s) => a + s.groups.reduce((b, g) => b + g.items.length, 0), 0);
  if (!total) return '';
  return `<details class="check-list"><summary>Qué comprobar antes y durante la prueba <span class="count">${total}</span></summary>${list.map(s => `<div class="check-sys">${list.length > 1 ? `<h4>${h(s.code)} ${h(s.title)}</h4>` : ''}${s.groups.map(g => `<h5>${h(g.name)}</h5><ul class="req">${g.items.map(i => `<li><span class="og og-${h(i.o || '')}">${h(i.o || '·')}</span><span>${h(i.t)}${i.unit ? ` <b class="unit">[${h(i.unit)}]</b>` : ''}${i.s ? `<small class="rsrc">${h(i.s)}</small>` : ''}</span></li>`).join('')}</ul>`).join('')}${s.pending.length ? `<p class="pend"><b>Por confirmar:</b> ${h(s.pending.join('; '))}</p>` : ''}</div>`).join('')}<p class="small muted">A: Alcance ANIN. C: propuesta del Contratista, no aceptada. D: diseño C01 en aprobación.</p></details>`;
}

// Ficha completa de una actividad.
function card(c, g, x, open = false) {
  const {h, button} = c, a = x.activity, change = changeText(x.change, g), spec = x.specs[0];
  const sys = x.systems.find(code => c.records('system').some(r => r.payload.code === code));
  const owner = sys && c.records('system').find(r => r.payload.code === sys);
  const q = `¿Qué pruebas y criterios de aceptación tiene ${sys || a.title}?`;
  return `<article class="act tone-${SPECS[spec]?.tone || 'iiee'}">
   <header class="act-top"><div class="act-name">${x.specs.map(badge).join('')}<h4>${h(a.title)}</h4></div><time>${h(span(a))}</time></header>
   <p class="act-state"><i class="state ${x.doc.tone}"></i><span><b>${h(x.doc.label)}.</b> ${h(x.doc.hint)}</span></p>
   ${x.doc.list.length ? `<ul class="act-procs">${x.doc.list.map(p => `<li>${procLine(c, p)}</li>`).join('')}</ul>` : ''}
   ${axr.activityBlock(c, a, x.systems)}
   ${x.notice ? `<p class="act-line${x.notice.status === 'VENCIDO' ? ' late' : x.notice.status === 'POR VENCER' ? ' soon' : ''}">${h(noticeText(c, x))}</p>` : ''}
   ${change ? `<p class="act-line muted">${h(change)}</p>` : ''}
   ${a.note ? `<p class="act-line">${h(a.note)}</p>` : ''}
   ${checklistHtml(c, x).replace('<details class="check-list">', `<details class="check-list"${open ? ' open' : ''}>`)}
   <div class="btnrow">${owner ? button('Abrir ' + sys, `go-system:${owner.specialty}:${sys}`, 'btn ghost small') : ''}<button type="button" class="chipbtn" data-action="${h(askAction(q, owner?.specialty || spec))}">Pruebas y criterios en el asistente</button></div>
  </article>`;
}
// Fila breve para lo que viene.
function row(c, g, x) {
  const {h} = c, a = x.activity;
  return `<details class="act-row"><summary><time>${h(span(a))}</time><span class="act-row-name">${x.specs.map(badge).join('')}<b>${h(a.title)}</b></span><span class="act-row-state"><i class="state ${x.doc.tone}"></i>${h(x.doc.label)}</span>${x.notice ? `<small class="${x.notice.status === 'VENCIDO' ? 'late' : x.notice.status === 'POR VENCER' ? 'soon' : 'muted'}">Aviso ≤ ${h(fmt(x.notice.by))}${x.notice.status === 'VENCIDO' ? ', vencido' : ''}</small>` : ''}</summary>${card(c, g, x)}</details>`;
}
function filterBar(c, spec) {
  return `<div class="sysfilter agenda-filter" role="group" aria-label="Filtrar por especialidad">${[['', 'Todo el equipo'], ...Object.keys(SPECS).map(k => [k, SPECS[k].short])].map(([k, t]) => `<button type="button" class="fchip${k === spec ? ' on' : ''}" aria-pressed="${k === spec}" data-action="agenda-spec:${k}">${c.h(t)}</button>`).join('')}</div>`;
}

export function homeScreen(c, extras = {}) {
  const {h, button, S, today} = c, spec = currentSpec(S), g = build(c, spec);
  const head = `<h2>Control de hoy</h2><p class="agenda-date">${h(longDay(today).replace(/^./, x => x.toUpperCase()))}</p>${filterBar(c, spec)}`;
  if (!g.current) return head + unavailable(c) + (extras.after || '');
  const name = spec ? ` de ${SPECS[spec].name}` : '';
  const near = [...g.now, ...g.next], late = near.filter(x => x.notice?.status === 'VENCIDO').length, noProc = near.filter(x => x.doc.key === 'sin').length, observed = near.filter(x => ['observado', 'rechazado'].includes(x.doc.key)).length;
  const summary = [];
  summary.push(g.now.length ? `Hoy ${g.now.length === 1 ? 'está programada' : 'están programadas'} <b>${n(g.now.length, 'actividad', 'actividades')}</b>${h(name)}` : `Hoy no hay actividades programadas${h(name)}`);
  summary.push(g.next.length ? `y ${g.next.length === 1 ? 'empieza' : 'empiezan'} <b>${g.next.length}</b> en los próximos ${g.horizon} días.` : `y ninguna empieza en los próximos ${g.horizon} días.`);
  const risk = [];
  if (observed) risk.push(`${n(observed, 'tiene el procedimiento observado o rechazado', 'tienen el procedimiento observado o rechazado')}`);
  if (noProc) risk.push(`${n(noProc, 'no tiene procedimiento registrado', 'no tienen procedimiento registrado')}`);
  if (late) risk.push(`${n(late, 'tiene vencida la fecha del aviso al Supervisor', 'tienen vencida la fecha del aviso al Supervisor')}`);
  return `${head}
  <div class="agenda-sum"><p>${summary.join(' ')}${risk.length ? ` De ellas, ${risk.join('; ')}.` : ''}</p><p class="small muted">Fechas del ${h(refLabel(g))}, propuesta en revisión. No es programa aceptado, no libera pruebas ni autoriza energización.</p></div>
  ${extras.top || ''}
  <section aria-labelledby="ag-now"><h3 id="ag-now" class="agenda-h">Para hoy</h3>${g.now.length ? g.now.map((x, i) => card(c, g, x, i === 0 && Boolean(spec))).join('') : `<p class="agenda-none">Sin actividades en curso.${g.next[0] || g.later[0] ? ` La siguiente es <b>${h((g.next[0] || g.later[0]).activity.title)}</b>, el ${h(fmt((g.next[0] || g.later[0]).activity.proposed_start))}.` : ''}</p>`}</section>
  <section aria-labelledby="ag-next"><h3 id="ag-next" class="agenda-h">Próximos ${g.horizon} días</h3>${g.next.length ? `<div class="act-rows">${g.next.map(x => row(c, g, x)).join('')}</div>` : '<p class="agenda-none">Ninguna actividad empieza en este plazo.</p>'}</section>
  ${axr.homeBlock(c, spec)}
  ${g.later.length ? `<details class="agenda-later"${g.now.length + g.next.length ? '' : ' open'}><summary>Después del ${h(fmt(g.end))} <span class="count">${g.later.length}</span></summary><div class="act-rows">${g.later.map(x => row(c, g, x)).join('')}</div></details>` : ''}
  ${g.past.length ? `<details class="agenda-later"><summary>Fecha ya cumplida <span class="count">${g.past.length}</span></summary><p class="small muted">El cronograma no registra avance. Una fecha pasada no prueba que la actividad se ejecutó.</p><div class="act-rows">${g.past.map(x => row(c, g, x)).join('')}</div></details>` : ''}
  ${milestonesHtml(c, g, spec)}
  <div class="btnrow">${button('Ver cronograma completo', 'go-schedule', 'btn ghost')}${button('Ver procedimientos', 'go-acc', 'btn ghost')}${button('Imprimir agenda', 'agenda-print', 'btn ghost')}</div>
  ${extras.after || ''}`;
}
function milestonesHtml(c, g, spec) {
  const list = (g.current.milestones || []).filter(m => !spec || !m.specialty || m.specialty === spec);
  return list.length ? `<div class="agenda-mile">${list.map(m => `<p><b>${c.h(fmt(m.date))}</b> · ${c.h(m.title)}. <span class="muted">${c.h(m.note || '')}</span></p>`).join('')}</div>` : '';
}

// Cronograma de referencia, comparado con la primera versión registrada.
export function scheduleSection(c) {
  const {h, button, S} = c, g = build(c, '');
  if (!g.current) return unavailable(c);
  const s = g.current, total = g.items.length, withProc = g.items.filter(x => x.doc.list.length).length;
  const moved = g.items.filter(x => x.change?.start || x.change?.finish).length, unc = ag.uncovered(s, c.records());
  const kpi = (t, v, hint) => `<div class="kpi">${t}<div class="num">${v}</div><div class="hint">${hint}</div></div>`;
  const cell = ch => !ch ? '—' : ch.added ? '<b>Nueva</b>' : ch.start || ch.finish ? `${ch.start > 0 ? '+' : ch.start < 0 ? '−' : ''}${Math.abs(ch.start || 0)} d${ch.finish !== ch.start ? ` / ${ch.finish > 0 ? '+' : ch.finish < 0 ? '−' : ''}${Math.abs(ch.finish || 0)} d` : ''}` : 'Sin cambio';
  const tables = Object.keys(SPECS).map(k => {
    const rows = g.items.filter(x => x.activity.specialty === k);
    if (!rows.length) return '';
    const mine = S.member?.specialty, open = mine ? mine === k : !(globalThis.innerWidth < 700);
    return `<details class="section panel"${open ? ' open' : ''}><summary><strong>${h(SPECS[k].name)} · ${n(rows.length, 'actividad', 'actividades')}</strong></summary><div class="tablewrap"><table class="rtable"><thead><tr><th>Ítem</th><th>Actividad</th><th>Inicio</th><th>Término</th><th>Cambio</th><th>Procedimiento</th><th>Aviso ≤</th></tr></thead><tbody>${rows.map(x => `<tr><td><strong>${h(x.activity.source_code)}</strong></td><td>${h(x.activity.title)}<br><small class="muted">${h(x.activity.catalog_system)}, por cotejar</small></td><td data-l="Inicio">${h(fmt(x.activity.proposed_start))}</td><td data-l="Término">${h(fmt(x.activity.proposed_finish))}</td><td data-l="Cambio">${cell(x.change)}</td><td data-l="Procedimiento"><span class="act-row-state"><i class="state ${x.doc.tone}"></i>${h(x.doc.label)}</span></td><td data-l="Aviso" class="${x.notice?.status === 'VENCIDO' ? 'late' : ''}">${x.notice ? h(fmt(x.notice.by)) : '—'}</td></tr>`).join('')}</tbody></table></div></details>`;
  }).join('');
  return `<h2>Cronograma de comisionamiento y reuniones</h2>
  <p class="notice"><strong>PROPUESTA EN REVISIÓN. NO ES PROGRAMA ACEPTADO NEC4.</strong> ${h(s.code_label || s.title)}, emitido el ${h(fmt(s.issued))}. Programa del ${h(fmt(s.proposed_start))} al ${h(fmt(s.proposed_finish))}. Se conserva junto con las versiones anteriores y no modifica la línea base.</p>${axr.reissueNote(c)}
  <div class="grid kpis">${kpi('Actividades', total, `${n(g.items.filter(x => x.change?.added).length, 'nueva', 'nuevas')} y ${moved} con fecha distinta frente al ${h(fmt(g.first?.issued))}`)}${kpi('Con procedimiento registrado', `${withProc} de ${total}`, 'Según las revisiones cargadas en CX360')}${kpi('Término programado', h(fmt(s.proposed_finish)), g.first ? `Antes: ${h(fmt(g.first.proposed_finish))}` : '')}${kpi('Sistemas sin actividad', unc.length, 'Del catálogo de ' + c.records('system').length)}</div>
  ${axr.scheduleReview(c)}
  ${tables}
  ${axr.acceptedBlock(c)}
  ${s.issues?.length ? `<div class="section panel"><h3>${s.official_review ? 'Hallazgos internos de CX360' : 'Observaciones al cronograma'}</h3>${s.issues.map(x => `<p class="listitem"><strong>${h(x.id)} · ${h(x.severity)}</strong> · ${h(x.description)}</p>`).join('')}</div>` : ''}
  ${unc.length ? `<div class="section panel"><h3>Sistemas del catálogo que el cronograma no menciona</h3><p>${unc.map(r => `<b>${h(r.payload.code)}</b> ${h(r.payload.title)}`).join('; ')}.</p><p class="small muted">Puede que estén incluidos en otra actividad. Conviene que el Contratista lo confirme.</p></div>` : ''}
  ${milestonesHtml(c, g, '')}
  ${g.versions.length > 1 ? `<details class="section panel"><summary><strong>Versiones registradas · ${g.versions.length}</strong></summary>${g.versions.map(v => `<div class="lineitem"><strong>${h(fmt(v.issued))}</strong> · ${h(v.code_label || v.title)} · ${n(v.activities.length, 'actividad', 'actividades')} · ${h(fmt(v.proposed_start))} al ${h(fmt(v.proposed_finish))}<br><small class="muted">${h(v.source_file || v.source_ref || '')}</small></div>`).join('')}</details>` : ''}`;
}

// Procedimientos por actividad: qué hay, en qué estado y qué falta.
export function proceduresSection(c) {
  const {h, S} = c, spec = currentSpec(S), g = build(c, spec);
  if (!g.current && !g.procs.length) return '';
  const states = Object.fromEntries(Object.keys(ag.DOC_STATES).map(k => [k, []]));
  for (const x of g.items) states[x.doc.key].push(x);
  const procs = g.procs.map(p => {
    const st = ag.DOC_STATES[ag.procedureState(p)], stale = !p.decision_ref && ag.isStale(p.captured, c.today), official = ag.officialText(p);
    return `<article class="proc" id="proc-${h(p.code)}"><header><i class="state ${st.tone}"></i><div><h4>${h(p.title)}</h4><small class="muted">${h(p.document)} · ${h(p.revision)} · ${p.acc ? 'ACC #' + h(p.acc) : 'sin número ACC registrado'}</small></div>${badge(p.specialty)}</header>
     <p><b>${h(st.label.replace(/^Procedimiento /, '').replace(/^./, x => x.toUpperCase()))}.</b> ${official ? h(official.replace(/^./, x => x.toUpperCase())) + '. ' : ''}${p.counts.total || !official ? `${official ? 'Detalle cargado: ' + h(ag.countsText(p.counts)) : h(ag.countsText(p.counts).replace(/^./, x => x.toUpperCase()))}.` : 'Falta cargar el detalle de las incidencias.'}${p.counts.critical || p.counts.serious ? ` Sin cerrar: ${[p.counts.critical ? n(p.counts.critical, 'crítica', 'críticas') : '', p.counts.serious ? n(p.counts.serious, 'grave', 'graves') : ''].filter(Boolean).join(' y ')}.` : ''}${p.opinion_note ? ' ' + h(p.opinion_note) : ''}</p>
     ${axr.procedureBlock(c, p)}
     ${p.next ? `<p><b>Siguiente acción:</b> ${h(p.next)}</p>` : ''}
     <p class="small ${stale ? 'soon' : 'muted'}">${p.decision_ref ? `Decisión del GP: ${h(p.decision_ref)}, ${h(fmt(p.decided))}. ` : ''}Incidencias al ${h(fmt(p.captured))}${stale ? '. Tiene más de ' + ag.STALE_DAYS + ' días: consulte el estado actual en ACC antes de usarlo.' : '.'}</p></article>`;
  }).join('');
  const names = xs => xs.map(x => `<li><time>${h(short(x.activity.proposed_start))}</time> ${h(x.activity.title)}</li>`).join('');
  return `<section class="procs-block"><h3>Procedimientos frente al cronograma</h3>${filterBar(c, spec)}
   ${procs ? `<div class="procs">${procs}</div>` : '<p class="agenda-none">Sin procedimientos registrados para esta especialidad.</p>'}
   ${states.sin.length ? `<details class="agenda-later" open><summary>Actividades sin procedimiento registrado <span class="count">${states.sin.length} de ${g.items.length}</span></summary><p class="small muted">Ordenadas por fecha de inicio. Compruebe en ACC y Aconex si ya se presentó.</p><ul class="proc-missing">${names(states.sin)}</ul></details>` : ''}</section>`;
}

// Bloque para la pestaña Resumen de una especialidad.
export function specialtySection(c, spec) {
  const {h, button} = c, g = build(c, spec);
  if (!g.current) return '';
  const xs = [...g.now, ...g.next];
  return `<section class="block"><h3>Agenda de ${h(SPECS[spec].short === SPECS[spec].short.toUpperCase() ? SPECS[spec].short : SPECS[spec].short.toLowerCase())}</h3><p class="small muted">Según el ${h(refLabel(g))}, propuesta en revisión.</p><div class="act-rows">${(xs.length ? xs : g.later.slice(0, 3)).map(x => row(c, g, x)).join('') || '<p class="muted">Sin actividades en el cronograma.</p>'}</div><div class="btnrow">${button('Ver toda la agenda', 'agenda-go:' + spec, 'btn ghost small')}</div></section>`;
}
// Bloque para la ficha de un sistema.
export function systemSection(c, code) {
  const g = build(c, '');
  if (!g.current) return '';
  const xs = g.items.filter(x => x.systems.includes(code));
  return `<section class="block"><h3>En el cronograma vigente de referencia</h3>${xs.length ? `<div class="act-rows">${xs.map(x => row(c, g, x)).join('')}</div>` : `<p class="muted">El ${c.h(refLabel(g))} no incluye una actividad para ${c.h(code)}. Conviene que el Contratista confirme dónde está considerada.</p>`}</section>${axr.systemBlock(c, code)}`;
}
// Avisos al Supervisor calculados con el cronograma de referencia.
export function noticesSection(c) {
  const {h} = c, g = build(c, '');
  if (!g.current) return '';
  const xs = [...g.now, ...g.next, ...g.later].filter(x => x.notice).sort((a, b) => a.notice.by.localeCompare(b.notice.by));
  const late = xs.filter(x => x.notice.status === 'VENCIDO').length, soon = xs.filter(x => x.notice.status === 'POR VENCER').length;
  const table = list => `<div class="tablewrap"><table class="rtable"><thead><tr><th>Actividad</th><th>Inicio</th><th>Aviso a más tardar</th><th>Estado</th></tr></thead><tbody>${list.map(x => `<tr><td><span class="act-row-name">${x.specs.map(badge).join('')}<span>${h(x.activity.title)}</span></span></td><td data-l="Inicio">${h(fmt(x.activity.proposed_start))}</td><td data-l="Aviso">${h(fmt(x.notice.by))}</td><td><span class="chip ${x.notice.status === 'VENCIDO' ? 'red' : x.notice.status === 'POR VENCER' ? 'orange' : ''}">${h(x.notice.status)}</span></td></tr>`).join('')}</tbody></table></div>`;
  const due = xs.filter(x => x.notice.status !== 'EN PLAZO'), rest = xs.filter(x => x.notice.status === 'EN PLAZO');
  return `<div class="section panel"><h3>Avisos al Supervisor según el cronograma del ${h(fmt(g.current.issued))}</h3><p class="small muted">Anexo 12, num. 3 o: aviso mínimo de 2 semanas para las pruebas acordadas para presenciar. ${n(late, 'vencido', 'vencidos')} y ${n(soon, 'por vencer', 'por vencer')} en 7 días.${axr.noticeNote(c) ? ' ' + h(axr.noticeNote(c)) : ''}</p>${due.length ? table(due) : '<p>Ningún aviso vence en los próximos 7 días.</p>'}${rest.length ? `<details class="agenda-later"><summary>En plazo <span class="count">${rest.length}</span></summary>${table(rest)}</details>` : ''}</div>`;
}
export function agendaPrintHtml(c) {
  const {h, S} = c, spec = currentSpec(S), g = build(c, spec);
  if (!g.current) return '<h1>Agenda no disponible</h1>';
  const rows = xs => xs.map(x => `<tr><td>${h(x.activity.source_code)}</td><td>${h(x.activity.title)}</td><td>${h(x.specs.join(', '))}</td><td>${h(fmt(x.activity.proposed_start))}</td><td>${h(fmt(x.activity.proposed_finish))}</td><td>${h(x.doc.label)}${x.doc.list.length ? '<br>' + h(x.doc.list.map(p => p.document.slice(-9) + ' ' + p.revision).join(', ')) : ''}</td><td>${h(fmt(x.notice?.by))}</td></tr>`).join('');
  return `<h1>IREN Sur CX360 – Agenda de comisionamiento${spec ? ' · ' + h(SPECS[spec].name) : ''}</h1><p>Corte ${h(fmt(c.today))}. Fechas del ${h(refLabel(g))}, propuesta en revisión. No es programa aceptado, no libera pruebas ni autoriza energización.</p>${[['Para hoy', g.now], [`Próximos ${g.horizon} días`, g.next], ['Después', g.later]].filter(([, xs]) => xs.length).map(([t, xs]) => `<h2>${t}</h2><table><tr><th>Ítem</th><th>Actividad</th><th>Especialidad</th><th>Inicio</th><th>Término</th><th>Procedimiento</th><th>Aviso ≤</th></tr>${rows(xs)}</table>`).join('')}`;
}
