// Metadatos y documentos de la RPC privada; no consulta ni modifica Aconex.
const fold=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function aconexInventory(c){
 const {h,S}=c,records=S.cmtData?.records||[];
 const latest=records.filter(r=>r.payload?.kind==='aconex_inventory').sort((a,b)=>String(b.recorded_at||'').localeCompare(String(a.recorded_at||'')))[0];
 if(!latest)return '';
 const p=latest.payload,q=fold(S.axMailQuery).trim(),rows=p.rows||[],seen=new Set();
 const unique=rows.filter(r=>{const key=fold(r.code).trim();if(!key||seen.has(key))return false;seen.add(key);return true;});
 const found=unique.filter(r=>!q||fold([r.code,r.subject,r.date_display,r.sender,r.organization,r.mail_type].join(' ')).includes(q));
 const sources=records.filter(r=>r.payload?.kind==='source_document_review');
 return `<section class="panel section" aria-label="Inventario de búsqueda Aconex"><h3>Inventario de búsqueda Aconex</h3>
 <p><b>${unique.length} códigos únicos</b> · ${h(p.counts?.DIRECTA_CX_POR_ASUNTO||0)} asuntos directos de Cx · ${h(p.counts?.INTERFAZ_O_MENCION_EN_CUERPO||0)} interfaces o menciones.</p>
 <p class="notice">Son metadatos exportados. La clasificación por asunto no acredita revisión del cuerpo, alcance definitivo, aceptación ni cierre. La búsqueda cubre el filtro indicado y no todo Aconex.</p>
 <p class="small">Filtro: ${h(p.search_filter)} · Generado: ${h(p.generated_display)} · Fuente: ${h(p.source_file)}</p>
 <details><summary>Ver ${found.length} ${found.length===1?'coincidencia':'coincidencias'} del inventario</summary><div class="tablewrap"><table class="rtable"><thead><tr><th>Código / fecha</th><th>Asunto</th><th>Clasificación preliminar</th><th>Origen</th></tr></thead><tbody>${found.map(r=>`<tr><td>${h(r.code)}<br>${h(r.date_display)}</td><td>${h(r.subject)}</td><td>${r.classification==='DIRECTA_CX_POR_ASUNTO'?'Directa Cx por asunto':'Interfaz o mención'}<br><small>${r.scope==='CONTINGENCIA_EXPLICITA'?'Contingencia explícita en asunto':'Alcance por cotejar'}</small></td><td>${h(r.source_sheet)}, fila ${h(r.source_row)}<br>${h(r.sender)}<br><small>${h(r.organization)}</small></td></tr>`).join('')||'<tr><td colspan="4">Sin coincidencias.</td></tr>'}</tbody></table></div></details>
 <details><summary>Huella de la exportación</summary><code>${h(p.sha256)}</code></details>
 ${sources.map(r=>{const d=r.payload;return `<details><summary>Fuente revisada: ${h(d.title)}</summary><p>${h(d.review_note)}</p><p class="small">${h(d.source_ref)} · ${h(d.coverage_label || (d.pages ? d.pages+' páginas' : 'Cobertura por precisar'))} · ${h(d.document_date)}</p><ul>${(d.findings||[]).map(f=>`<li><b>${h(f.title)}</b>: ${h(f.description)} <small>${h(f.locator)}</small></li>`).join('')}</ul><code>${h(d.sha256)}</code></details>`;}).join('')}</section>`;
}
