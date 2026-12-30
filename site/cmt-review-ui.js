// CX360 - Consulta protegida del cronograma de comisionamiento y reuniones de coordinación.
// Datos privados por RPC con membresía activa; nunca constituye programa aceptado.
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const d=s=>{if(!s)return '—';const p=String(s).split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:String(s)};
function meeting(record){
 if(!record)return '';
 const p=record.payload||{};
 return '<section class="section panel"><h3>Hito de coordinación · '+h(d(p.meeting_date))+'</h3><p><strong>'+h(p.title)+'</strong></p><p>Programación de referencia: '+h(p.scheduled_start)+'–'+h(p.scheduled_end)+' · '+h(p.scheduled_location)+'. <strong>Realizada según confirmación del coordinador.</strong> No se dispone de acta ratificada.</p><p class="small muted">Evidencia: presentación de 15 diapositivas y fotografías aportadas en conversación; archivos originales no copiados a CX360 por autorización de custodia pendiente. Esta reunión no equivale a instrucción ni decisión contractual del GP.</p><h3>Compromisos A1–A7 · propuestas pendientes de ratificación</h3><div class="tablewrap"><table class="rtable"><thead><tr><th>N.º</th><th>Actividad propuesta</th><th>Responsable propuesto</th><th>Plazo propuesto</th></tr></thead><tbody>'+(p.actions||[]).map(a=>'<tr><td>'+h(a.code)+'</td><td>'+h(a.title)+'</td><td>'+h(a.proposed_owner)+'</td><td>'+h(d(a.proposed_due))+'</td></tr>').join('')+'</tbody></table></div><p class="small"><strong>Próximo hito propuesto:</strong> '+h(d(p.subsequent_meeting?.date))+' · '+h(p.subsequent_meeting?.time)+' — pendiente de confirmación.</p></section>';
}
function alarm(record){
 if(!record)return '';
 const p=record.payload||{};
 return '<section class="section panel"><h3>Seguimiento asociado · Detección y alarma de incendios (TI-07)</h3><p><strong>'+h(p.document_code)+' / '+h(p.revision)+'</strong> · comunicación ACONEX '+h(p.aconex_ref)+' · '+h(d(p.aconex_message_date))+'. Recepción no equivale a aceptación.</p><div class="tablewrap"><table class="rtable"><thead><tr><th>Incidencia ACC</th><th>Revisión</th><th>Estado de origen</th></tr></thead><tbody>'+(p.acc_issues||[]).map(x=>'<tr><td>#'+h(x.id)+'</td><td>'+h(x.subject)+'</td><td>'+h(x.state)+'</td></tr>').join('')+'</tbody></table></div><p class="small muted">Estados según reporte ACC aportado (corte 17/11/2026); verificar en ACC antes de decidir. No se autoriza liberación de pruebas por esta ficha.</p></section>';
}
// Reuniones y seguimientos vinculados. El cronograma y sus versiones están en agenda-ui.js.
export function meetings(data,error){
 if(error||!Array.isArray(data?.records))return '';
 const byType=t=>data.records.find(r=>r.type===t),fire=data.records.find(r=>r.type==='technical_reference'&&r.payload?.system==='TI-07'&&r.payload?.kind!=='acc_snapshot');
 const newer=fire&&data.records.some(r=>r.payload?.kind==='acc_snapshot'&&r.payload.document_code===fire.payload.document_code);
 return meeting(byType('coordination_meeting'))+(newer?'':alarm(fire));
}
