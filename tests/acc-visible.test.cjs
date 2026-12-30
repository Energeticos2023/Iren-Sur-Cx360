const test=require('node:test'),assert=require('node:assert/strict');
test('ACC cuenta versiones visibles sin duplicar fichas ni incidencias',async()=>{
 const {accScreen}=await import('../site/acc-ui.js');
 const p={kind:'acc_snapshot',document_code:'D',document_revision:'C02',acc_review_number:'22',specialty:'IIEE',previous_revision:{revision:'C01',acc_review_number:'11'},issues:[{id:'410',title:'Prueba'}]};
 const records=[{payload:p},{payload:p},{payload:{...p,document_code:'E',previous_revision:null,acc_review_number:'33',issues:[]}}];
 const view=(q='',extra={})=>accScreen({S:{member:{},accQuery:q,cmtData:{records},...extra}});
 assert.match(view(),/Revisiones visibles: 3/);
 for(const q of ['11','#22','410']){
  const html=view(q);
  assert.match(html,/Revisiones visibles: 2/);
  assert.equal(html.split('<strong>#410').length,2);
  assert.doesNotMatch(html,/No hay revisiones/);
 }
 assert.match(view('',{accRows:[{...p,document_code:' d ',document_revision:'c02'}]}),/Revisiones visibles: 3/);
 assert.match(view('',{accSpec:'TIC'}),/Revisiones visibles: 0/);
 assert.match(view('',{cmtError:'Error'}),/sin confirmar/);
});
