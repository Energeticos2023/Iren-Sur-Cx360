// Consulta de cortes privados. El contenido documental se recibe solo desde el RPC autorizado.
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count=items=>Object.entries((items||[]).reduce((a,x)=>(a[x.state]=(a[x.state]||0)+1,a),{})).map(([s,n])=>`${n} ${s}`).join(' · ')||'Sin reporte de incidencias';
function issueTable(items){return '<div class="tablewrap"><table class="rtable"><thead><tr><th>Incidencia / estado al corte</th><th>Hallazgo registrado</th><th>Asignación y plazo de origen</th></tr></thead><tbody>'+items.map(x=>'<tr><td>#'+h(x.id)+'<br><strong>'+h(x.state)+'</strong><small>'+h(x.severity)+'</small></td><td>'+h(x.description)+'<small>Autor: '+h(x.author)+' · Fuente, p. '+h(x.page)+'</small></td><td>'+h(x.assignee||'Sin asignación')+'<small>Vencimiento: '+h(x.due||'No registrado')+'</small></td></tr>').join('')+'</tbody></table></div>';}
export function procedureScreen(data,error){
 const title='<h2>Seguimiento de procedimientos</h2>';
 if(error)return title+'<p class="notice error">Consulta privada no disponible: '+h(error)+'. Actualice la sesión para volver a consultar.</p>';
 if(!data||!Array.isArray(data.records))return title+'<p class="notice">Consulta privada pendiente.</p>';
 const snapshots=data.records.filter(r=>r.payload?.kind==='procedure_register').sort((a,b)=>String(b.payload.cutoff).localeCompare(String(a.payload.cutoff)));
 const record=snapshots[0];
 if(!record)return title+'<p class="notice">Sin matriz consolidada cargada. La ausencia de registros no acredita ausencia de procedimientos oficiales.</p>';
 const p=record.payload,rows=Array.isArray(p.procedures)?p.procedures:[],issues=rows.flatMap(x=>x.issues||[]);
 return title+'<p class="notice">Corte de consolidación: '+h(p.cutoff)+'. Estados según las fuentes y fechas indicadas en cada ficha; no son una consulta en vivo de ACC. Las propuestas internas, opiniones de especialistas y decisiones finales se muestran por separado.</p>'+
 '<div class="grid kpis"><div class="kpi">Procedimientos identificados<div class="num">'+rows.length+'</div></div><div class="kpi">Incidencias en los últimos reportes<div class="num">'+issues.length+'</div><div class="hint">'+h(count(issues))+'</div></div></div><p class="small muted">'+h(p.coverage_note)+'</p>'+
 rows.map(r=>'<details class="section panel"><summary><strong>'+h(r.title)+' · '+h(r.revision)+'</strong> · '+h(r.review_number?'ACC #'+r.review_number:'N.º ACC por verificar')+'</summary>'+
 '<p><strong>'+h(r.document_code)+'</strong> · Emisión '+h(r.issued_on)+'</p><p>Flujo ACC: '+h(r.workflow_state||'No verificado')+' · Código documental: '+h(r.document_status_code||'No verificado')+' · Decisión final: '+h(r.final_decision||'No verificada')+'</p>'+
 '<p>Opinión especializada / análisis interno: '+h(r.opinion||'Sin evidencia aportada')+'</p><p>Vencimiento del paso de revisión: '+h(r.review_due_on||'No verificado')+'</p>'+
 '<p><strong>Estado de incidencias:</strong> '+h(count(r.issues))+' · Corte de fuente: '+h(r.source_cutoff||'No disponible')+'</p><p class="small">Fuente: '+h(r.source_ref)+'</p>'+
 '<p><strong>Acción de seguimiento:</strong> '+h(r.next_action)+'</p>'+((r.issues||[]).length?issueTable(r.issues):'<p>Sin exportación oficial de incidencias aportada para este procedimiento.</p>')+
 ((r.proposals||[]).length?'<h3>Hallazgos internos pendientes de registro o confirmación</h3><p class="small muted">Los identificadores siguientes son internos; no son números de incidencia ACC.</p><ul>'+r.proposals.map(x=>'<li>'+h(x)+'</li>').join('')+'</ul>':'')+
 ((r.history||[]).length?'<details><summary>Historial de cortes anteriores ('+r.history.length+')</summary>'+r.history.map(x=>'<p>'+h(x.cutoff)+' · '+h(count(x.issues))+'<small>Fuente: '+h(x.file)+'</small></p>').join('')+'</details>':'')+'</details>').join('')+
 '<details class="section panel"><summary>Referencias complementarias y pendientes de cobertura</summary>'+(p.references||[]).map(x=>'<p><strong>'+h(x.title)+'</strong> · '+h(x.note)+'</p>').join('')+'</details><p class="small muted">Carga técnica asistida, pendiente de cotejo con el expediente oficial. Este seguimiento no modifica ACC ni acredita aceptación o liberación de pruebas. '+h(record.source_ref)+'</p>';
}
