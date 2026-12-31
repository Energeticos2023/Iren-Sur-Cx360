const test=require('node:test'),assert=require('node:assert/strict');
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
test('El índice privado deduplica códigos y busca sin acentos sin acreditar lectura de cuerpos',async()=>{
 const {aconexInventory}=await import('../site/aconex-inventory-ui.js');
 assert.equal(aconexInventory({S:{},h}),'');
 const rows=[{code:'SINT-1',subject:'Inyección <script>',scope:'CONTINGENCIA_EXPLICITA',classification:'DIRECTA_CX_POR_ASUNTO',source_sheet:'Mail',source_row:11},{code:'SINT-1',subject:'Duplicado'},{code:'SINT-2',subject:'Otro'}];
 const S={axMailQuery:'inyeccion',cmtData:{records:[{payload:{kind:'aconex_inventory',rows,counts:{DIRECTA_CX_POR_ASUNTO:1}}},{payload:{kind:'source_document_review',title:'Fuente <svg>',findings:[{title:'<img>',description:'Anexo ausente',locator:'p. 2'}]}}]}};
 const out=aconexInventory({S,h});
 assert.match(out,/2 códigos únicos/);assert.match(out,/Ver 1 coincidencias/);assert.match(out,/no acredita revisión del cuerpo/);assert.match(out,/Anexo ausente/);assert.doesNotMatch(out,/<script>|<svg>|<img>|Duplicado|SINT-2/);
});
