// Inventario privado: solo recibe datos de la RPC existente con membresía activa.
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// La fecha se guarda en UTC; se muestra en hora de Lima.
const cutLabel=v=>{const t=new Date(v);return v&&!Number.isNaN(t.getTime())?new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',dateStyle:'short',timeStyle:'short'}).format(t):String(v??'')};
export function documentAudit(data){
 const audits=(data?.records||[]).filter(r=>r.payload?.kind==='document_audit').sort((a,b)=>String(b.recorded_at||'').localeCompare(String(a.recorded_at||'')));
 if(!audits.length)return '';
 const p=audits[0].payload,c=p.counts||{};
 return '<section class="panel section"><h3>Control de la revisión documental</h3><p>'+h(p.scope_note)+'</p><p class="small">Corte: '+h(cutLabel(p.cut))+' · Archivos: '+h(c.physical_files)+' · Miembros de ZIP: '+h(c.archive_members)+' · Contenidos únicos: '+h(c.unique_hashes)+' · Grupos idénticos: '+h(c.duplicate_groups)+'</p>'+
 '<p class="notice">La extracción de texto y las huellas digitales no acreditan revisión técnica completa, aceptación ni cierre. Las páginas con poco texto requieren comprobación visual.</p>'+
 '<details><summary>Pendientes y discrepancias ('+(p.findings||[]).length+')</summary><ul>'+(p.findings||[]).map(f=>'<li><b>'+h(f.title)+'</b>: '+h(f.description)+'<br><small>'+h(f.source)+'</small></li>').join('')+'</ul></details>'+
 '<details><summary>Inventario y trazabilidad ('+(p.files||[]).length+')</summary><div class="tablewrap"><table class="rtable"><thead><tr><th>Archivo</th><th>Lectura</th><th>SHA-256</th></tr></thead><tbody>'+(p.files||[]).map(f=>'<tr><td>'+h(f.path)+'</td><td>'+h(f.status)+(f.low_text_pages?.length?' · Comprobar páginas '+h(f.low_text_pages.join(', ')):'')+'</td><td><code>'+h(f.sha256)+'</code></td></tr>').join('')+'</tbody></table></div></details></section>';
}
