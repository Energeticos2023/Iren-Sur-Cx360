// CX360 – «Estado del proceso»: Plan, procedimientos, cronograma, pruebas y cumplimiento del Alcance en una sola pantalla.
// Recibe utilidades y estado por contexto. No escribe datos, no libera pruebas ni califica incumplimiento contractual.
import pr from './process-core.cjs';
import ax from './aconex-core.cjs';
import pc from './plan-core.cjs';
import sc from './specialty-core.cjs';
import * as axr from './aconex-register-ui.js';
const {SPECS} = sc, {dmy, PARTIES} = ax, {STATUS} = pr;
const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
const recs = c => c.S.cmtData?.records || [];
const input = c => ({cmt: c.S.cmtData, records: c.records(), today: c.today});
const currentSpec = S => S.agendaSpec === undefined ? (S.member?.specialty || '') : S.agendaSpec;
const chip = x => `<span class="chip ${STATUS[x].tone}">${STATUS[x].label}</span>`;
const TABS = [['resumen', 'Resumen'], ['alcance', 'Alcance'], ['sistemas', 'Por sistema'], ['falta', 'Qué falta']];
export const hasProcess = c => Boolean(pr.compliance(recs(c)));
const cutText = d => `Revisión del ${dmy(d.cut)}, con Aconex consultado el ${dmy(d.aconex_cut)}.`;
const srcHtml = (c, row, d) => row.src.map(s => { const x = (d.docs || []).find(k => k.doc === s.doc); return `<span title="${c.h(x?.long || s.doc)}">${c.h(x?.name || s.doc)}, ${c.h(s.num)}</span>`; }).join('; ');
const days = (iso, today) => { const k = pc.daysBetween(today, iso); return k < 0 ? `hace ${n(-k, 'día', 'días')}` : k === 0 ? 'hoy' : `faltan ${n(k, 'día', 'días')}`; };

// ---------- Resumen ----------
function stageRow(c, s) {
  const {h, button} = c, r = s.next;
  return `<li class="pst"><i class="state ${s.tone}"></i><div class="pst-main"><h3>${h(s.title)}</h3><p>${h(s.text)}${s.note ? ` <span class="muted">${h(s.note)}</span>` : ''}</p>${r ? `<p class="pst-next">${h(r.text)} <span class="chip ${r.tone}">${h(r.status)}</span></p>` : ''}${s.refs?.length ? `<p class="axp-ref"><span>${axr.refs(c, s.refs)}</span></p>` : ''}</div>
   <div class="pst-side"><b>${h(s.state)}</b>${button('Ver detalle', s.go, 'btn ghost small')}</div></li>`;
}
function sc3Block(c) {
  const {h} = c, s = pr.sc3(input(c));
  if (!s) return '';
  return `<section class="section panel"><h3>Qué pide el contrato para alcanzar la SC3</h3><p class="small muted">${h(s.src)}.</p>
   <ul class="sc3">${s.conditions.map(x => `<li><div><b>${h(x.what)}</b><p>${h(x.seen)}</p></div>${chip(x.status)}</li>`).join('')}</ul>
   ${s.projected ? `<p>Fechas proyectadas en el cronograma de setiembre: ${s.physical ? `culminación física (KD6) <b>${h(dmy(s.physical))}</b>, ${h(days(s.physical, c.today))}; ` : ''}puesta en marcha (SC3) <b>${h(dmy(s.projected))}</b>, ${h(days(s.projected, c.today))}.</p>` : ''}
   ${s.note ? `<p class="small muted">${h(s.note)}</p>` : ''}</section>`;
}
const summaryTab = c => `<ul class="psts">${pr.stages(input(c)).map(s => stageRow(c, s)).join('')}</ul>${sc3Block(c)}`;

// ---------- Alcance ----------
function scopeRow(c, x, d) {
  const {h} = c;
  return `<tr><td><b>${h(x.req)}</b><br><small class="muted">${srcHtml(c, x, d)}</small></td><td data-l="Situación">${chip(x.status)}</td><td data-l="Qué se encontró">${h(x.seen)}${x.refs.length ? `<br><small>${axr.refs(c, x.refs)}</small>` : ''}</td><td data-l="Qué falta">${x.status === 'CUMPLE' ? '—' : `${h(x.gap)}.<br><small class="muted">${h(PARTIES[x.by] || x.by)}${x.due ? `, ${h(dmy(x.due))}${x.projected ? ' según la SC3 proyectada' : ''}` : ''}</small>`}</td></tr>`;
}
function scopeTab(c, d) {
  const {h, button, S} = c, all = pr.rows(input(c)), k = pr.count(all), pick = STATUS[S.procStatus] ? S.procStatus : '', list = pick ? all.filter(x => x.status === pick) : all;
  const groups = d.groups.map(g => [g, list.filter(x => x.group === g.key)]).filter(([, xs]) => xs.length);
  return `<div class="sysfilter agenda-filter" role="group" aria-label="Filtrar por situación">${[['', 'Todas', k.total], ...pr.ORDER.filter(s => k[s]).map(s => [s, STATUS[s].label, k[s]])].map(([s, t, v]) => `<button type="button" class="fchip${s === pick ? ' on' : ''}" aria-pressed="${s === pick}" data-action="process-filter:${s}" title="${h(STATUS[s]?.hint || '')}">${h(t)} · ${v}</button>`).join('')}</div>
   ${pick ? `<p class="small muted">${h(STATUS[pick].hint)}</p>` : ''}
   ${groups.map(([g, xs]) => `<section class="scope-group"><h3>${h(g.title)}</h3><div class="panel"><div class="tablewrap"><table class="rtable scope four"><thead><tr><th>Exigencia y fuente</th><th>Situación</th><th>Qué se encontró</th><th>Qué falta</th></tr></thead><tbody>${xs.map(x => scopeRow(c, x, d)).join('')}</tbody></table></div></div></section>`).join('')}
   ${d.dispute ? `<section class="section panel"><h3>${h(d.dispute.title)}</h3><p>${h(d.dispute.text)} <small>${axr.refs(c, d.dispute.refs || [])}</small></p><p>El Volumen 2 dice:</p><ul class="plain">${(d.dispute.reading || []).map(x => `<li>${h(x)}</li>`).join('')}</ul><p>${h(d.dispute.note)}</p></section>` : ''}
   <details class="agenda-later"><summary>Fuentes y límites de esta revisión</summary><ul class="plain">${(d.docs || []).map(x => `<li><b>${h(x.long)}.</b> ${h(x.note || '')}</li>`).join('')}${(d.limits || []).map(x => `<li>${h(x)}</li>`).join('')}</ul></details>
   <div class="btnrow">${button('Imprimir matriz', 'process-print', 'btn ghost')}${button('Descargar en CSV', 'process-csv', 'btn ghost')}</div>`;
}

// ---------- Por sistema ----------
function systemsTab(c) {
  const {h} = c, spec = currentSpec(c.S), list = pr.systems(input(c), spec), out = list.filter(x => !x.acts.length).length, none = list.filter(x => x.docKey === 'sin').length;
  const when = x => x.start ? `${h(dmy(x.start))}${x.finish !== x.start ? ` al ${h(dmy(x.finish))}` : ''}${x.leadLate ? '<br><small class="late">Pasó la fecha de seis semanas para el procedimiento</small>' : ''}` : '<span class="late">Sin actividad</span>';
  return `${axr.specFilter(c, spec)}<p>De ${n(list.length, 'sistema', 'sistemas')}${spec ? ` de ${h(SPECS[spec].name)}` : ''}, <b>${none}</b> no ${none === 1 ? 'tiene' : 'tienen'} procedimiento registrado para todas sus actividades y <b>${out}</b> no ${out === 1 ? 'figura' : 'figuran'} en el cronograma.</p>
   <div class="panel"><div class="tablewrap"><table class="rtable scope five"><thead><tr><th>Sistema</th><th>Cronograma</th><th>Procedimiento</th><th>Abierto en Aconex</th><th>Qué falta</th></tr></thead><tbody>${list.map(x => `<tr><td>${axr.badge(x.specialty)} <button type="button" class="linkbtn" data-action="go-system:${h(x.specialty)}:${h(x.code)}"><b>${h(x.code)}</b></button><br>${h(x.title)}</td><td data-l="Cronograma">${when(x)}</td><td data-l="Procedimiento"><span class="act-row-state"><i class="state ${x.doc.tone}"></i>${h(x.doc.label.replace(/^Procedimiento /, '').replace(/^./, k => k.toUpperCase()))}</span>${x.procs.length ? `<br><small>${x.procs.map(p => `<button type="button" class="linkbtn" data-action="proc-open:${h(p.code)}">${h(p.title)} ${h(p.revision)}</button>`).join(', ')}</small>` : ''}</td><td data-l="Abierto en Aconex">${[x.defects.length ? n(x.defects.length, 'defecto (NOD)', 'defectos (NOD)') : '', x.pending.length ? n(x.pending.length, 'respuesta', 'respuestas') : '', x.alerts.length ? n(x.alerts.length, 'alerta', 'alertas') : ''].filter(Boolean).join('<br>') || '—'}</td><td data-l="Qué falta">${x.missing.length ? x.missing.map(h).join('.<br>') + '.' : 'Aviso, liberación previa y pruebas.'}</td></tr>`).join('') || '<tr><td colspan="5">Sin sistemas visibles.</td></tr>'}</tbody></table></div></div>
   <p class="small muted">Fechas de la propuesta del Contratista, que no es programa aceptado. Las seis semanas para el procedimiento son del Anexo 12, num. 8.1. Ningún estado de esta tabla libera una prueba.</p>`;
}

// ---------- Qué falta ----------
function missingTab(c, d) {
  const {h, button} = c, spec = currentSpec(c.S), m = pr.missing(input(c), spec), t = ax.totals(m.notified);
  const item = x => `<li class="axp"><div class="axp-main"><p>${h(x.gap)}.</p><p class="small muted">${srcHtml(c, x, d)}</p></div><div class="axp-due">${chip(x.status)}<span class="small">${h(PARTIES[x.by] || x.by)}</span>${x.due ? `<time>${h(dmy(x.due))}</time>` : ''}</div></li>`;
  return `${axr.specFilter(c, spec)}
   ${m.unasked.length ? `<section class="axp-group"><h3>Sin un pedido registrado <span class="count">${m.unasked.length}</span></h3><p class="small muted">Exigencias del contrato para las que no se encontró un requerimiento en Aconex. Compruebe si ya se pidieron.</p><ul class="axps">${m.unasked.map(item).join('')}</ul></section>` : ''}
   <section class="axp-group"><h3>Ya notificado en Aconex <span class="count">${m.notified.length}</span>${t.late ? ` <span class="late small">${n(t.late, 'vencida', 'vencidas')}</span>` : ''}</h3>${ax.byParty(m.notified).map(([k, xs]) => `<details class="agenda-later" open><summary>${h(PARTIES[k])} <span class="count">${xs.length}</span></summary><ul class="axps">${xs.map(x => axr.pendRow(c, x)).join('')}</ul></details>`).join('') || '<p class="agenda-none">Sin respuestas pendientes registradas.</p>'}</section>
   ${m.later.length ? `<section class="axp-group"><h3>Entregas posteriores <span class="count">${m.later.length}</span></h3><p class="small muted">Las fechas se calculan con la SC3 proyectada y cambian con ella.</p><ul class="axps">${m.later.map(item).join('')}</ul></section>` : ''}
   <div class="btnrow">${button('Imprimir lo que falta', 'process-print-missing', 'btn ghost')}</div>`;
}

// ---------- Pantalla ----------
export function processScreen(c) {
  const {h, S} = c, d = pr.compliance(recs(c));
  if (!d) return `<h2>Estado del proceso</h2><div class="panel section"><p>${S.cmtError ? h(S.cmtError) : 'No hay una revisión del Alcance en los registros autorizados.'}</p>${c.button('Reintentar', 'refresh', 'btn ghost')}</div>`;
  const tab = TABS.some(([k]) => k === S.procTab) ? S.procTab : 'resumen', head = pr.headline(input(c));
  return `<h2>Estado del proceso</h2>
   <div class="agenda-sum"><p><b>${h(head.text)}</b> De ${head.total} exigencias revisadas, ${head.CUMPLE} ${head.CUMPLE === 1 ? 'se cumple' : 'se cumplen'}, ${head.NO_CUMPLE + head.OBSERVADO} no se cumplen o están observadas, ${head.SIN_EVIDENCIA + head.NO_VERIFICADO} no tienen evidencia o están por verificar y ${head.PENDIENTE} aún no corresponden.</p><p class="small muted">${h(cutText(d))} Lectura interna: no califica incumplimiento contractual, no libera pruebas ni autoriza energización.</p></div>
   <div class="systabs axtabs" role="tablist" aria-label="Secciones del estado del proceso">${TABS.map(([k, t]) => `<button type="button" role="tab" class="systab${k === tab ? ' on' : ''}" aria-selected="${k === tab}" data-action="process-tab:${k}"><b>${h(t)}</b></button>`).join('')}</div>
   <div class="axbody">${{resumen: summaryTab, alcance: scopeTab, sistemas: systemsTab, falta: missingTab}[tab](c, d)}</div>`;
}
// Franja para la pantalla «Hoy».
export function homeStrip(c) {
  if (!hasProcess(c)) return '';
  const {h} = c;
  return `<section class="pstrip" aria-labelledby="ps-h"><div class="row spread"><h3 id="ps-h" class="agenda-h">Estado del proceso</h3>${c.button('Ver todo y qué falta', 'process-tab:resumen', 'btn ghost small')}</div><div class="pstrip-row">${pr.stages(input(c)).map(s => `<button type="button" class="pcell" data-action="${h(s.go)}"><span><i class="state ${s.tone}"></i>${h(s.title)}</span><b>${h(s.state)}</b></button>`).join('')}</div></section>`;
}

// ---------- Impresión ----------
const legal = d => `${cutText(d)} Lectura interna: no califica incumplimiento contractual, no libera pruebas ni autoriza energización.`;
export function printHtml(c) {
  const {h} = c, d = pr.compliance(recs(c));
  if (!d) return '<h1>Registro no disponible</h1>';
  const all = pr.rows(input(c)), head = pr.headline(input(c)), s = pr.sc3(input(c));
  return `<h1>IREN Sur CX360 – Cumplimiento del Alcance en comisionamiento</h1><p>${h(head.text)} Fecha ${h(dmy(c.today))}. ${h(legal(d))}</p>
   <table><tr><th>Etapa</th><th>Situación</th><th>Detalle</th></tr>${pr.stages(input(c)).map(x => `<tr><td><b>${h(x.title)}</b></td><td>${h(x.state)}</td><td>${h(x.text)} ${h(x.note || '')}${x.next ? ` ${h(x.next.text)} (${h(x.next.status.toLowerCase())}).` : ''}</td></tr>`).join('')}</table>
   ${s ? `<h2>Condiciones de la SC3 (${h(s.src)})</h2><table><tr><th>Condición</th><th>Situación</th><th>Qué se encontró</th></tr>${s.conditions.map(x => `<tr><td>${h(x.what)}</td><td>${h(STATUS[x.status].label)}</td><td>${h(x.seen)}</td></tr>`).join('')}</table>` : ''}
   ${d.groups.map(g => [g, all.filter(x => x.group === g.key)]).filter(([, xs]) => xs.length).map(([g, xs]) => `<h2>${h(g.title)}</h2><table><tr><th>Exigencia</th><th>Fuente</th><th>Situación</th><th>Qué se encontró</th><th>Qué falta</th><th>Responde</th></tr>${xs.map(x => `<tr><td>${h(x.req)}</td><td>${h(pr.srcText(x, d.docs))}</td><td>${h(STATUS[x.status].label)}</td><td>${h(x.seen)}${x.refs.length ? ` (${h(x.refs.join(', '))})` : ''}</td><td>${x.status === 'CUMPLE' ? '—' : h(x.gap)}</td><td>${h(PARTIES[x.by] || x.by)}${x.due ? `<br>${h(dmy(x.due))}` : ''}</td></tr>`).join('')}</table>`).join('')}`;
}
export function printMissingHtml(c) {
  const {h} = c, d = pr.compliance(recs(c)), spec = currentSpec(c.S);
  if (!d) return '<h1>Registro no disponible</h1>';
  const m = pr.missing(input(c), spec), own = xs => `<table><tr><th>Qué falta</th><th>Fuente</th><th>Responde</th><th>Fecha</th></tr>${xs.map(x => `<tr><td>${h(x.gap)}</td><td>${h(pr.srcText(x, d.docs))}</td><td>${h(PARTIES[x.by] || x.by)}</td><td>${x.due ? h(dmy(x.due)) : '—'}</td></tr>`).join('')}</table>`;
  return `<h1>IREN Sur CX360 – Qué falta para la puesta en marcha${spec ? ' · ' + h(SPECS[spec].name) : ''}</h1><p>Fecha ${h(dmy(c.today))}. ${h(legal(d))}</p>
   ${m.unasked.length ? `<h2>Sin un pedido registrado (${m.unasked.length})</h2>${own(m.unasked)}` : ''}
   ${ax.byParty(m.notified).map(([k, xs]) => `<h2>Notificado a ${h(PARTIES[k])} (${xs.length})</h2><table><tr><th>Qué falta</th><th>Referencia</th><th>Plazo</th><th>Situación</th></tr>${xs.map(x => `<tr><td>${x.title ? `<b>${h(x.title)} ${h(x.revision || '')}.</b> ` : ''}${h(x.what)}</td><td>${h(x.ref)}</td><td>${x.due ? h(dmy(x.due)) : '—'}</td><td>${h(x.state.label)}</td></tr>`).join('')}</table>`).join('')}
   ${m.later.length ? `<h2>Entregas posteriores (${m.later.length})</h2>${own(m.later)}` : ''}`;
}
export const csvRows = c => pr.csvRows(input(c));
