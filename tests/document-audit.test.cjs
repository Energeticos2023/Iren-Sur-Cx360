const test=require('node:test'),assert=require('node:assert/strict');
const {remediationCounts}=require('../site/issue-control.cjs');
test('Completado, cierre de flujo y subsanación técnica conservan estados independientes',()=>{
 const a=[{id:'1',status:'Completado',result:'Subsanada parcialmente'},{id:'2',status:'Completado',result:'No subsanada'},{id:'3',status:'Cerrado',result:'Cerrado en ACC'},{id:'4',status:'Abierto',result:'Subsanada'},{id:'H01',status:'Publicación en ACC no acreditada'},{id:'5',status:'Completado',result:'Cierre recomendado'}];
 assert.deepEqual(remediationCounts([...a,a[0]]),{total:6,subsanada:1,parcial:1,noSubsanada:1,porVerificar:3,cierreOficial:1,internas:1});
 assert.equal(remediationCounts([{id:'1',status:'Cerrado',result:'No subsanada'}]).noSubsanada,1);
});
test('Inventario privado distingue extracción de revisión técnica y escapa sus fuentes',async()=>{
 const {documentAudit}=await import('../site/document-audit-ui.js');
 assert.equal(documentAudit(null),'');
 const html=documentAudit({records:[{payload:{kind:'document_audit',counts:{physical_files:2},files:[{path:'<script>',sha256:'abc',status:'extraído',low_text_pages:[2]}],findings:[{title:'<img>',description:'Pendiente',source:'<svg>'}]}}]});
 assert.match(html,/no acreditan revisión técnica completa/);assert.match(html,/Comprobar páginas 2/);assert.doesNotMatch(html,/<script>|<img>|<svg>/);
});
test('Hallazgos internos no se presentan con número oficial de incidencia ACC',async()=>{
 const {accScreen}=await import('../site/acc-ui.js');
 const html=accScreen({S:{member:{role:'auditor'},cmtData:{records:[{payload:{kind:'acc_snapshot',document_code:'SINT-1',document_revision:'C01',issues:[{id:'H01',title:'Sintético',status:'No registrada en ACC'}]}}]}}});
 assert.match(html,/Ref\. interna H01/);assert.doesNotMatch(html,/#H01/);
});
