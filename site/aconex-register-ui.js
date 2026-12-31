// CX360 – correspondencia Aconex del comisionamiento: quién debe responder, alertas, avisos, programa y equipo.
// Recibe utilidades y estado por contexto. No escribe datos ni consulta Aconex.
import ax from './aconex-core.cjs';
import ag from './agenda-core.cjs';
import sc from './specialty-core.cjs';
import pr from './process-core.cjs';
import {icons} from './ui-icons.js';
import {aconexInventory} from './aconex-inventory-ui.js';
const {SPECS} = sc, {dmy, PARTIES} = ax;
const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
export const badge = spec => SPECS[spec] ? `<span class="sbadge tone-${SPECS[spec].tone}">${icons[spec]}<b>${spec}</b></span>` : '';
const recs = c => c.S.cmtData?.records || [];
const TONE_CHIP = {red: 'red', orange: 'orange', green: 'green'};
const TABS = [['pendientes', 'Quién debe responder'], ['defectos', 'Defectos (NOD)'], ['alertas', 'Alertas tempranas'], ['pruebas', 'Avisos y resultados'], ['programa', 'Programa y Plan'], ['equipo', 'Equipo designado'], ['correos', 'Correos'], ['registro', 'Registro manual']];
const currentSpec = S => S.agendaSpec === undefined ? (S.member?.specialty || '') : S.agendaSpec;
export const hasRegister = c => Boolean(ax.register(recs(c)));

// Referencia con enlace al correo. Se abre con la cuenta Aconex de quien consulta.
function ref(c, code, reg = ax.register(recs(c))) {
  const url = ax.linkOf(reg, code), m = ax.mailOf(reg, code);
  const t = m ? `${m.subject}. ${dmy(m.on)}` : code;
  return url ? `<a class="axref" href="${c.h(url)}" target="_blank" rel="noopener noreferrer" title="${c.h(t)}">${c.h(code)}</a>` : `<span class="axref">${c.h(code)}</span>`;
}
export const refs = (c, list, reg = ax.register(recs(c))) => (list || []).map(x => ref(c, x, reg)).join(', ');
const cutNote = (c, reg) => `<p class="small muted">Aconex consultado el ${c.h(dmy(reg.cut))}. Si hubo movimientos posteriores, manda Aconex.</p>`;
export function specFilter(c, spec) {
  return `<div class="sysfilter agenda-filter" role="group" aria-label="Filtrar por especialidad">${[['', 'Todo el equipo'], ...Object.keys(SPECS).map(k => [k, SPECS[k].short])].map(([k, t]) => `<button type="button" class="fchip${k === spec ? ' on' : ''}" aria-pressed="${k === spec}" data-action="agenda-spec:${k}">${c.h(t)}</button>`).join('')}</div>`;
}

// ---------- Pendientes ----------
export function pendRow(c, x, reg = ax.register(recs(c)), party = false) {
  const {h} = c;
  const head = x.title ? `${x.title}${x.revision ? ' · ' + x.revision : ''}${x.acc ? ' · ACC #' + x.acc : ''}` : '';
  return `<li class="axp"><div class="axp-main">${head ? `<strong>${x.procedure ? `<button type="button" class="linkbtn" data-action="proc-open:${h(x.procedure)}">${h(head)}</button>` : h(head)}</strong>` : ''}<p>${party ? `<b>${h(PARTIES[x.by] || x.by)}:</b> ` : ''}${h(x.what)}.</p>${x.note ? `<p class="small muted">${h(x.note)}</p>` : ''}<p class="axp-ref">${x.specialties.map(badge).join('')}<span>${refs(c, [x.ref, ...x.refs], reg)}</span></p></div>
   <div class="axp-due"><span class="chip ${TONE_CHIP[x.state.tone]}">${h(x.state.label)}</span>${x.due ? `<time>${h(dmy(x.due))}</time>` : ''}</div></li>`;
}
function pendingTab(c, reg) {
  const {h, button} = c, spec = currentSpec(c.S), list = ax.pending(recs(c), c.today, spec), t = ax.totals(list);
  const who = ax.byParty(list);
  return `${specFilter(c, spec)}
   <div class="agenda-sum"><p>${list.length ? `<b>${n(t.total, 'respuesta pendiente', 'respuestas pendientes')}</b>${spec ? ' que atañen a ' + h(SPECS[spec].name) : ''}: ${n(t.late, 'vencida', 'vencidas')}, ${t.today ? `${n(t.today, 'vence hoy', 'vencen hoy')}, ` : ''}${t.soon} por vencer en 7 días${t.open ? ` y ${t.open} sin plazo` : ''}.` : 'Sin respuestas pendientes registradas para esta especialidad.'}</p>${cutNote(c, reg)}</div>
   ${who.map(([k, xs]) => { const s = ax.totals(xs); return `<section class="axp-group"><h3>${h(PARTIES[k])} <span class="count">${xs.length}</span>${s.late ? ` <span class="late small">${n(s.late, 'vencida', 'vencidas')}</span>` : ''}</h3><ul class="axps">${xs.map(x => pendRow(c, x, reg)).join('')}</ul></section>`; }).join('')}
   <div class="btnrow">${button('Imprimir pendientes', 'axr-print', 'btn ghost')}${button('Descargar en CSV', 'axr-csv', 'btn ghost')}</div>`;
}

// ---------- Defectos notificados (NOD) ----------
// Un plazo de respuesta vigente no hace menor al defecto: nunca se muestra en verde mientras siga abierto.
function defectRow(c, d, reg, turn = true) {
  const {h} = c, st = d.state.key === 'EN_PLAZO' ? {label: 'Abierta', tone: 'orange'} : d.state;
  return `<li class="axp"><div class="axp-main"><strong>${h(d.id)} · ${h(d.title)}</strong>${d.summary || d.action ? `<p>${h(d.summary || '')}${d.action ? ` <b>${h(d.action)}</b>` : ''}</p>` : ''}<p class="axp-ref">${d.specialties.map(badge).join('')}${d.systems.length ? `<b>${h(d.systems.join(', '))}</b>` : ''}<span>${refs(c, [...new Set([d.ref, d.last_ref].filter(Boolean))], reg)}</span></p></div>
   <div class="axp-due">${d.status === 'CERRADA' ? '<span class="chip green">Cerrada</span>' : `<span class="chip ${TONE_CHIP[st.tone]}">${h(st.label)}</span>${d.due ? `<time>${h(dmy(d.due))}</time>` : ''}${turn ? `<span class="small">Sigue: <b>${h(PARTIES[d.turn] || d.turn)}</b></span>` : ''}`}</div></li>`;
}
function defectsTab(c, reg) {
  const {h} = c, spec = currentSpec(c.S), open = ax.defects(recs(c), c.today, {specialty: spec}), closed = ax.defects(recs(c), c.today, {specialty: spec, closed: true});
  const turn = k => open.filter(d => d.turn === k);
  if (!reg.defects) return '<p class="agenda-none">Sin defectos registrados.</p>';
  return `${specFilter(c, spec)}<div class="agenda-sum"><p>${open.length ? `<b>${n(open.length, 'defecto abierto', 'defectos abiertos')}</b> en sistemas por comisionar${spec ? ' de ' + h(SPECS[spec].name) : ''}.` : 'Sin defectos abiertos registrados para esta especialidad.'}</p>${cutNote(c, reg)}</div>
   <p class="small muted">${h(reg.defects_note || '')} El cierre lo decide la Supervisión. Compruebe el estado antes de iniciar una prueba.</p>
   ${['CONTRATISTA', 'SUPERVISION', 'ANIN'].filter(k => turn(k).length).map(k => `<section class="axp-group"><h3>Sigue: ${h(PARTIES[k])} <span class="count">${turn(k).length}</span></h3><ul class="axps">${turn(k).map(d => defectRow(c, d, reg, false)).join('')}</ul></section>`).join('')}
   ${closed.length ? `<details class="agenda-later"><summary>Cerradas <span class="count">${closed.length}</span></summary><ul class="axps">${closed.map(d => defectRow(c, d, reg)).join('')}</ul></details>` : ''}`;
}

// ---------- Alertas tempranas ----------
function warningCard(c, w, reg, open = false) {
  const {h} = c;
  const row = a => { const [label, tone] = ax.AGREEMENTS[a.result] || [a.result, 'orange']; return `<tr><td>${h(a.what)}</td><td data-l="Responsable">${h(PARTIES[a.owner] || a.owner)}</td><td data-l="Plazo">${a.due ? h(dmy(a.due)) : '—'}</td><td data-l="Situación"><span class="act-row-state"><i class="state ${tone}"></i>${h(label)}</span>${a.evidence ? `<br><small>${ref(c, a.evidence, reg)}</small>` : ''}</td></tr>`; };
  return `<article class="act"><header class="act-top"><div class="act-name">${(w.specialties || []).map(badge).join('')}<h4>${h(w.id)}</h4></div><span class="chip ${w.status === 'ABIERTA' ? 'red' : 'green'}">${h(w.status === 'ABIERTA' ? 'Abierta' : 'Cerrada')}</span></header>
   <p class="warn-title">${h(w.title)}</p><p>${h(w.summary)}</p>
   <p class="small">Notificada el ${h(dmy(w.opened))}: ${ref(c, w.ref, reg)}. Último correo: ${ref(c, w.last_ref, reg)}.${w.next_due ? ` <b>Próximo plazo: ${h(dmy(w.next_due))}.</b>` : ''}</p>
   ${w.agreements?.length ? `<details class="agenda-later"${open ? ' open' : ''}><summary>Compromisos${w.meeting ? ' del ' + h(dmy(w.meeting)) : ''} <span class="count">${w.agreements.length}</span></summary><div class="tablewrap"><table class="rtable"><thead><tr><th>Compromiso</th><th>Responsable</th><th>Plazo</th><th>Situación</th></tr></thead><tbody>${w.agreements.map(row).join('')}</tbody></table></div></details>` : ''}
   ${w.dispute ? `<p class="act-note">${h(w.dispute)}${w.dispute_refs?.length ? ` <small>${refs(c, w.dispute_refs, reg)}</small>` : ''}</p>` : ''}</article>`;
}
function warningsTab(c, reg) {
  const list = reg.warnings || [];
  return `<p class="small muted">Alertas tempranas que afectan al comisionamiento. La calificación y el cierre corresponden al Gerente de Proyecto.</p>${list.map(w => warningCard(c, w, reg)).join('') || '<p class="agenda-none">Sin alertas registradas.</p>'}<p>El <a href="./alertas/">registro general de alertas tempranas</a> reúne las de todo el proyecto, tiene su propia fecha de corte y requiere permiso.</p>${cutNote(c, reg)}`;
}

// ---------- Avisos (NPI) y resultados (NRP) ----------
function testsTab(c, reg) {
  const {h} = c, t = reg.tests;
  if (!t) return '<p class="agenda-none">Sin datos de avisos de prueba.</p>';
  const chip = r => `<span class="chip ${r === 'ACEPTADO' ? 'green' : r === 'RECHAZADO' ? 'red' : 'orange'}">${h(ax.DECISIONS[r] || r)}</span>`;
  return `<div class="panel section"><h3>Avisos de prueba (NPI)</h3><p><b>${t.npi_commissioning ? n(t.npi_commissioning, 'aviso de comisionamiento', 'avisos de comisionamiento') : 'Ningún aviso de comisionamiento'}</b> entre los ${h(t.npi_count)} revisados, del ${h(dmy(t.npi_from))} al ${h(dmy(t.npi_to))}.</p><p>${h(t.note)}</p>${reg.notice_note ? `<p class="act-note">${h(reg.notice_note)}</p>` : ''}</div>
   <div class="panel section"><h3>Resultados (NRP) de fábrica e instrumentos</h3><div class="tablewrap"><table class="rtable"><thead><tr><th>NRP</th><th>Asunto</th><th>Resultado</th><th>ACC</th><th>Aconex</th></tr></thead><tbody>${(t.results || []).map(r => `<tr><td><strong>${h(r.nrp)}</strong></td><td>${r.specialties.map(badge).join('')} ${h(r.title)}</td><td data-l="Resultado">${chip(r.result)}</td><td data-l="ACC">#${h(r.acc)}</td><td data-l="Aconex"><small>${refs(c, [r.ref, r.review_ref].filter(Boolean), reg)}</small></td></tr>`).join('')}</tbody></table></div><p class="small muted">Un resultado de fábrica aceptado no libera la prueba en obra.</p></div>${cutNote(c, reg)}`;
}

// ---------- Programa aceptado y Plan ----------
const shiftText = k => k == null ? '' : k === 0 ? 'igual' : `${n(Math.abs(k), 'día', 'días')} ${k < 0 ? 'antes' : 'después'}`;
export function acceptedBlock(c, spec = '') {
  const {h} = c, reg = ax.register(recs(c)), g = ax.againstAccepted(recs(c), spec);
  if (!g) return '';
  const span = (a, b) => `${a ? h(dmy(a)) + ' al ' : ''}${h(dmy(b))}`;
  return `<div class="section panel"><h3>Frente al cronograma de avance aceptado</h3><p>${h(g.title)}, aceptado por el GP el ${h(dmy(g.decided_on))} (${ref(c, g.ref, reg)}, ACC #${h(g.acc)}). ${h(g.note)}</p>
   <div class="tablewrap"><table class="rtable"><thead><tr><th>Actividad o hito</th><th>Aceptado</th><th>Propuesta de comisionamiento</th><th>Diferencia</th></tr></thead><tbody>${g.rows.map(r => `<tr><td>${r.specialty ? badge(r.specialty) + ' ' : ''}${h(r.title)}<br><small class="muted">${h(r.source || '')}</small></td><td data-l="Aceptado">${span(r.start, r.finish)}</td><td data-l="Propuesta">${r.proposed ? `${span(r.proposed.start, r.proposed.finish)}<br><small class="muted">${n(r.proposed.count, 'actividad', 'actividades')}</small>` : '—'}</td><td data-l="Diferencia">${r.proposed ? `Inicio: ${shiftText(r.proposed.startShift)}<br>Término: ${shiftText(r.proposed.finishShift)}` : '—'}</td></tr>`).join('')}</tbody></table></div>
   <p class="small muted">Días calendario. La comparación agrupa las actividades de cada especialidad y no mide atraso contractual.</p></div>`;
}
const trailHtml = (c, trail, reg) => `<ol class="trail">${(trail || []).map(x => `<li><time>${c.h(dmy(x.on))}</time><span><b>${c.h(PARTIES[x.by] || x.by)}</b> ${c.h(x.what.replace(/^./, k => k.toLowerCase()))}. <small>${ref(c, x.ref, reg)}</small></span></li>`).join('')}</ol>`;
export function planBlock(c) {
  const reg = ax.register(recs(c)), p = reg?.plan;
  if (!p) return '';
  const {h} = c, due = ax.pending(recs(c), c.today).find(x => x.ref === p.ref);
  return `<div class="section panel"><h3>${h(p.title)} del Contratista</h3><p><span class="chip ${p.status === 'ACEPTADO' ? 'green' : p.status === 'RECHAZADO' ? 'red' : 'orange'}">${h(ax.DECISIONS[p.status] || p.status)}</span> el ${h(dmy(p.decided_on))}, ACC #${h(p.acc)}, con ${n(p.unresolved, 'incidencia sin resolver', 'incidencias sin resolver')}.${due ? ` El Contratista debía responder el ${h(dmy(due.due))}: <span class="late">${h(due.state.label.toLowerCase())}</span>.` : ''}</p>${planNote(c)}${trailHtml(c, p.trail, reg)}</div>`;
}
// Aclaración sobre lo que se tramitó como Plan, si la revisión del Alcance la registró.
const planNote = c => { const note = pr.compliance(recs(c))?.plan_note; return note ? `<p class="act-note">${c.h(note)}</p>` : ''; };
function programTab(c, reg) {
  const s = reg.seal;
  return `${planBlock(c)}${s ? `<div class="section panel"><h3>SEAL</h3><p>${c.h(s.letter)}: pide inspección y pruebas para el ${c.h(dmy(s.requested_for))} (${ref(c, s.request_ref, reg)}). <b>${s.confirmed ? 'Confirmado por SEAL.' : 'No se encontró en Aconex la confirmación de SEAL.'}</b></p></div>` : ''}${acceptedBlock(c)}${scheduleReview(c)}${cutNote(c, reg)}`;
}

// Revisión oficial de ANIN al cronograma vigente de referencia.
export function scheduleReview(c) {
  const {h} = c, reg = ax.register(recs(c)), s = ag.schedules(recs(c))[0], r = s?.official_review;
  if (!r) return '';
  const st = ax.dueStatus(r.due, c.today), sev = {CRITICA: ['crítica', 'críticas', 'red'], MAYOR: ['mayor', 'mayores', 'orange'], MENOR: ['menor', 'menores', '']};
  const groups = Object.keys(sev).map(k => [k, r.items.filter(i => i.severity === k)]).filter(([, xs]) => xs.length);
  return `<div class="section panel"><h3>Observaciones de ANIN al cronograma</h3><p>${h(r.report)}, notificado el ${h(dmy(r.on))} (${ref(c, r.ref, reg)}): ${groups.map(([k, xs]) => n(xs.length, sev[k][0], sev[k][1])).join(', ')}. El ${h((PARTIES[r.by] || r.by))} debe responder a más tardar el <b>${h(dmy(r.due))}</b> <span class="chip ${TONE_CHIP[st.tone]}">${h(st.label)}</span></p>
   ${groups.map(([k, xs]) => `<details class="agenda-later"${k === 'CRITICA' ? ' open' : ''}><summary>${h(sev[k][1].replace(/^./, x => x.toUpperCase()))} <span class="count">${xs.length}</span></summary><ul class="req">${xs.map(i => `<li><span class="og">${h(i.id)}</span><span>${h(i.text)}</span></li>`).join('')}</ul></details>`).join('')}
   ${r.sequence?.length ? `<details class="agenda-later"><summary>Orden mínimo que pidió ANIN</summary><ol class="seq">${r.sequence.map(x => `<li>${h(x)}</li>`).join('')}</ol><p class="small muted">${h(r.sequence_note || '')}</p></details>` : ''}
   ${r.position?.length ? `<details class="agenda-later"><summary>Lo que respondió antes el Contratista</summary><ul class="plain">${r.position.map(x => `<li>${h(x)}</li>`).join('')}</ul><p class="small muted">${ref(c, r.position_ref, reg)}. Su registro no implica que ANIN lo acepte.</p></details>` : ''}</div>`;
}
export function reissueNote(c) {
  const s = ag.schedules(recs(c))[0], r = s?.reissue;
  return r ? `<p class="small muted">El Contratista volvió a remitirlo el ${c.h(dmy(r.on))} (${ref(c, r.ref)}) con el encabezado «${c.h(r.header)}». ${c.h(r.note)}</p>` : '';
}

// ---------- Equipo ----------
function teamTab(c, reg) {
  const {h} = c, orgs = ['ANIN', 'SUPERVISION', 'CONTRATISTA'], list = reg.team || [];
  const rows = [['', 'Coordinación'], ...Object.keys(SPECS).map(k => [k, SPECS[k].name]), ['SSOMA', 'Seguridad, salud y ambiente']];
  const cell = (org, sp) => list.filter(m => m.org === org && (m.specialty || '') === sp).map(m => `<b>${h(m.name)}</b><br><small class="muted">${h(m.role)} · </small><small>${ref(c, m.ref, reg)}</small>`).join('<br>') || '<span class="muted">Sin designación registrada</span>';
  return `<p>Profesionales designados por Aconex para el comisionamiento. La designación no crea una cuenta en CX360.</p><div class="panel section"><div class="tablewrap"><table class="rtable"><thead><tr><th>Especialidad</th>${orgs.map(o => `<th>${h(PARTIES[o])}</th>`).join('')}</tr></thead><tbody>${rows.map(([k, t]) => `<tr><td>${badge(k)} ${h(t)}</td>${orgs.map(o => `<td data-l="${h(PARTIES[o])}">${cell(o, k)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>${cutNote(c, reg)}`;
}

// ---------- Índice de correos ----------
function mailsTab(c, reg) {
  const {h, button, S} = c, q = S.axMailQuery || '', list = ax.search(recs(c), q);
  return `<div class="filterbar"><label>Buscar código, asunto o fecha<input class="input" id="axr-query" type="search" value="${h(q)}" placeholder="Ej.: gases, PCom-0085, 28/12/2026"></label>${button('Buscar', 'axr-search', 'btn ghost')}${q ? button('Limpiar', 'axr-clear', 'btn ghost') : ''}</div>
   <p class="small muted">${n(list.length, 'correo', 'correos')} de ${(reg.mails || []).length}. El enlace abre el original con su propia cuenta de Aconex.</p>
   <div class="panel"><div class="tablewrap"><table class="rtable mails"><thead><tr><th>Fecha</th><th>Código</th><th>Asunto</th><th>Estado</th><th>Plazo</th></tr></thead><tbody>${list.map(m => `<tr><td data-l="Fecha">${h(dmy(m.on))}</td><td>${ref(c, m.ref, reg)}</td><td>${h(m.subject)}</td><td data-l="Estado">${h(m.status === 'N/A' ? 'No requiere' : m.status)}</td><td data-l="Plazo">${m.due ? h(dmy(m.due)) : '—'}</td></tr>`).join('') || '<tr><td colspan="5">Sin coincidencias.</td></tr>'}</tbody></table></div></div>
   ${reg.limits?.length ? `<details class="agenda-later"><summary>Qué falta en este registro</summary><ul class="plain">${reg.limits.map(x => `<li>${h(x)}</li>`).join('')}</ul></details>` : ''}${aconexInventory(c)}`;
}

// ---------- Pantalla ----------
export function registerScreen(c, manual = '') {
  const {h, S} = c, reg = ax.register(recs(c));
  if (!reg) return manual;
  const tab = TABS.some(([k]) => k === S.axTab) ? S.axTab : 'pendientes';
  const body = {pendientes: pendingTab, defectos: defectsTab, alertas: warningsTab, pruebas: testsTab, programa: programTab, equipo: teamTab, correos: mailsTab, registro: () => manual}[tab](c, reg);
  return `<h2>Aconex y pendientes</h2><p class="notice">${h(reg.scope_note)} CX360 no envía ni responde correos.</p>
   <div class="systabs axtabs" role="tablist" aria-label="Secciones de Aconex">${TABS.map(([k, t]) => `<button type="button" role="tab" class="systab${k === tab ? ' on' : ''}" aria-selected="${k === tab}" data-action="axr-tab:${k}"><b>${h(t)}</b></button>`).join('')}</div><div class="axbody">${body}</div>`;
}

// ---------- Bloques para otras pantallas ----------
export function homeBlock(c, spec) {
  const reg = ax.register(recs(c));
  if (!reg) return '';
  const list = ax.pending(recs(c), c.today, spec), t = ax.totals(list), nod = ax.defects(recs(c), c.today, {specialty: spec});
  if (!list.length && !nod.length) return '';
  const urgent = list.filter(x => ['VENCIDO', 'HOY', 'POR_VENCER'].includes(x.state.key));
  const top = [...urgent.filter(x => x.state.key === 'HOY'), ...urgent.filter(x => x.state.key === 'POR_VENCER'), ...urgent.filter(x => x.state.key === 'VENCIDO').reverse()].slice(0, 5);
  return `<section aria-labelledby="ag-pend"><h3 id="ag-pend" class="agenda-h">Respuestas pendientes en Aconex</h3>${nod.length ? `<p class="axp-sum"><b>${n(nod.length, 'defecto (NOD) abierto', 'defectos (NOD) abiertos')}</b> en sistemas por comisionar. ${c.button('Ver defectos', 'axr-go:defectos', 'linkbtn')}</p>` : ''}<p class="axp-sum"><b>${n(t.late, 'vencida', 'vencidas')}</b>${t.today ? `, <b>${n(t.today, 'vence hoy', 'vencen hoy')}</b>` : ''} y <b>${t.soon}</b> por vencer en 7 días.${t.open ? ` ${n(t.open, 'no tiene', 'no tienen')} plazo.` : ''} Aconex al ${c.h(dmy(reg.cut))}.</p>${top.length ? `<ul class="axps">${top.map(x => pendRow(c, x, reg, true)).join('')}</ul>` : ''}<div class="btnrow">${c.button(`Ver ${n(list.length, 'pendiente', 'pendientes')}`, 'axr-go:pendientes', 'btn ghost small')}</div></section>`;
}
// Condiciones oficiales de una actividad: alertas, observaciones y programa aceptado.
export function activityBlock(c, activity, systems) {
  const reg = ax.register(recs(c));
  if (!reg) return '';
  const {h} = c, list = ax.conditions(recs(c), systems), acc = ax.acceptedFor(recs(c), activity);
  return acc.map(r => `<p class="act-line"><b>Cronograma aceptado:</b> ${h(r.title.toLowerCase().replace(/seal/g, 'SEAL'))}, ${r.start ? h(dmy(r.start)) + ' al ' : ''}${h(dmy(r.finish))}. <small>${ref(c, reg.accepted.ref, reg)}</small></p>`).join('')
    + (list.length ? `<ul class="conds">${list.map(x => `<li><i class="state ${h(x.tone)}"></i><span><b>${h(x.title)}.</b> ${h(x.text)} <small>${refs(c, x.refs, reg)}</small></span></li>`).join('')}</ul>` : '');
}
export function noticeSource(c) {
  const t = ax.register(recs(c))?.tests;
  return t ? `ni se encontró un NPI de comisionamiento en Aconex al ${dmy(t.checked_on)}` : '';
}
export const noticeNote = c => ax.register(recs(c))?.notice_note || '';
export function systemBlock(c, code) {
  const reg = ax.register(recs(c));
  if (!reg) return '';
  const warn = ax.warningsFor(recs(c), [code]), pend = ax.pending(recs(c), c.today).filter(x => (x.systems || []).some(s => sc.refIncludes(s, code)));
  const nod = ax.defects(recs(c), c.today, {systems: [code]});
  if (!warn.length && !pend.length && !nod.length) return '';
  return `<section class="block"><h3>En Aconex</h3>${nod.length ? `<ul class="axps">${nod.map(d => defectRow(c, d, reg)).join('')}</ul>` : ''}${pend.length ? `<ul class="axps">${pend.map(x => pendRow(c, x, reg, true)).join('')}</ul>` : ''}${warn.map(w => `<p><b>${c.h(w.id)}</b> · ${c.h(w.title)}. ${c.h(w.summary)} <small>${ref(c, w.last_ref, reg)}</small></p>`).join('')}</section>`;
}
// Estado oficial y trazabilidad de un procedimiento.
export function procedureBlock(c, p) {
  if (!p.aconex) return '';
  const {h} = c, reg = ax.register(recs(c)), x = p.aconex.pending, st = x && ax.dueStatus(x.due, c.today);
  return `${x ? `<p><b>Responde: ${h(PARTIES[x.by] || x.by)}.</b> ${h(x.what)}.${x.due ? ` Plazo: ${h(dmy(x.due))}` : ''} <span class="chip ${TONE_CHIP[st.tone]}">${h(st.label)}</span></p>` : ''}${p.aconex.note ? `<p class="small">${h(p.aconex.note)}</p>` : ''}
   <details class="trail-box"><summary>Recorrido en Aconex <span class="count">${(p.aconex.trail || []).length}</span></summary>${trailHtml(c, p.aconex.trail, reg)}</details>`;
}
export function printHtml(c) {
  const {h, S} = c, reg = ax.register(recs(c)), spec = currentSpec(S);
  if (!reg) return '<h1>Registro no disponible</h1>';
  return `<h1>IREN Sur CX360 – Respuestas pendientes en Aconex${spec ? ' · ' + h(SPECS[spec].name) : ''}</h1><p>Fecha ${h(dmy(c.today))}. Aconex consultado el ${h(dmy(reg.cut))}. Verifique en Aconex antes de usar esta lista en una reunión.</p>${ax.byParty(ax.pending(recs(c), c.today, spec)).map(([k, xs]) => `<h2>${h(PARTIES[k])} (${xs.length})</h2><table><tr><th>Asunto</th><th>Referencia</th><th>Plazo</th><th>Situación</th></tr>${xs.map(x => `<tr><td>${x.title ? `<b>${h(x.title)} ${h(x.revision || '')}</b><br>` : ''}${h(x.what)}</td><td>${h([x.ref, ...x.refs].join(', '))}</td><td>${x.due ? h(dmy(x.due)) : '—'}</td><td>${h(x.state.label)}</td></tr>`).join('')}</table>`).join('')}${(xs => xs.length ? `<h2>Defectos (NOD) abiertos (${xs.length})</h2><table><tr><th>NOD</th><th>Sistemas</th><th>Sigue</th><th>Referencia</th><th>Plazo</th></tr>${xs.map(d => `<tr><td><b>${h(d.id)}</b> ${h(d.title)}</td><td>${h(d.systems.join(', ') || '—')}</td><td>${h(PARTIES[d.turn] || d.turn)}</td><td>${h(d.last_ref)}</td><td>${d.due ? `${h(dmy(d.due))}<br>${h(d.state.label)}` : '—'}</td></tr>`).join('')}</table>` : '')(ax.defects(recs(c), c.today, {specialty: spec}))}`;
}
export function csvRows(c) {
  const spec = currentSpec(c.S);
  return [['Responsable', 'Asunto', 'Acción', 'Especialidad', 'Referencia', 'Plazo', 'Situación', 'Nota'], ...ax.pending(recs(c), c.today, spec).map(x => [PARTIES[x.by] || x.by, x.title ? `${x.title} ${x.revision || ''}`.trim() : '', x.what, x.specialties.join(' / '), [x.ref, ...x.refs].join(', '), x.due || '', x.state.label, x.note || ''])];
}
