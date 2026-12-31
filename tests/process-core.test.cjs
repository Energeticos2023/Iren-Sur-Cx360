const test=require('node:test'),assert=require('node:assert/strict');
const pr=require('../site/process-core.cjs');
// Datos sintéticos: ningún código, fecha ni nombre del proyecto.
const T='2030-03-01';
const act=(source_code,catalog_system,a,b,specialty='IIEE')=>({title:'Actividad '+source_code,source_code,catalog_system,specialty,proposed_start:a,proposed_finish:b});
const sched=(extra={})=>({code:'S',type:'schedule_review',payload:{issued_on:'2030-02-20',proposed_start:'2030-03-05',proposed_finish:'2030-06-10',activities:[act('01','EL-91','2030-03-05','2030-03-06'),act('02','TI-91','2030-06-01','2030-06-10','TIC')],...extra}});
const proc=(decision,extra={})=>({code:'P',type:'technical_reference',payload:{kind:'acc_snapshot',document_code:'DOC-1',document_revision:'C01',short_title:'Procedimiento',specialty:'IIEE',systems:['EL-91'],issues:[],final_decision:decision,source_captured_on:'2030-02-25',...extra}});
const reg=(extra={})=>({code:'R',type:'technical_reference',payload:{kind:'aconex_register',cut:'2030-02-28',pending:[{id:'P-1',by:'CONTRATISTA',what:'Entregar algo',ref:'REF-1',due:'2030-02-20',specialties:['IIEE'],systems:['EL-91']}],
 plan:{title:'Plan',status:'RECHAZADO',decided_on:'2030-01-10',unresolved:3,acc:'9',ref:'REF-9',trail:[]},defects:[{id:'NOD 901',status:'ABIERTA',turn:'CONTRATISTA',due:'2030-03-20',title:'Falla',systems:['EL-91'],specialties:['IIEE']}],alerts:[],
 tests:{npi_count:12,npi_commissioning:0,checked_on:'2030-02-28',results:[]},accepted:{rows:[{title:'Puesta en marcha (SC3)',finish:'2030-07-31'},{title:'Culminación física (KD6)',finish:'2030-06-30'}]},...extra}});
const row=(id,status,extra={})=>({id,group:'G',req:'Exigencia '+id,src:[{doc:'D',num:'num. 1'}],status,seen:'Visto.',gap:'Falta '+id,by:'CONTRATISTA',...extra});
const scope=(rows,extra={})=>({code:'A',type:'technical_reference',payload:{kind:'scope_compliance',cut:'2030-03-01',aconex_cut:'2030-02-28',groups:[{key:'G',title:'Grupo'}],docs:[{doc:'D',name:'Documento',long:'Documento largo'}],catalog:['EL-91','TI-91','SA-91'],rows,...extra}});
const systems=[['EL-91','IIEE'],['TI-91','TIC'],['SA-91','IISS']].map(([code,specialty],i)=>({id:'s'+i,kind:'system',specialty,state:'BORRADOR',payload:{code,title:'Sistema '+code}}));
const input=(...cmt)=>({cmt:{records:cmt},records:systems,today:T});

test('sin revisión cargada no hay titular, filas ni respuesta',()=>{
 const i=input(sched(),reg());assert.equal(pr.headline(i),null);assert.deepEqual(pr.rows(i),[]);assert.equal(pr.sc3(i),null);assert.equal(pr.answer('¿Se cumple el Alcance?',i),null);
});
test('el titular nunca afirma cumplimiento si queda algo sin evidencia',()=>{
 const h=rows=>pr.headline(input(sched(),reg(),scope(rows))).text;
 assert.match(h([row('1','CUMPLE'),row('2','SIN_EVIDENCIA')]),/todavía no cumple/);assert.match(h([row('1','CUMPLE'),row('2','NO_VERIFICADO')]),/todavía no cumple/);
 assert.match(h([row('1','CUMPLE'),row('2','PENDIENTE')]),/etapas posteriores/);assert.match(h([row('1','CUMPLE')]),/tienen evidencia/);
 assert.equal(pr.rows(input(scope([row('1','CUALQUIERA')])))[0].status,'NO_VERIFICADO','un estado desconocido no se muestra como cumplido');
});
test('los conteos suman el total y separan lo que aún no corresponde',()=>{
 const k=pr.count(pr.rows(input(sched(),reg(),scope([row('1','CUMPLE'),row('2','OBSERVADO'),row('3','PENDIENTE'),row('4','SIN_EVIDENCIA')]))));
 assert.equal(k.total,4);assert.equal(k.open,2);assert.equal(pr.ORDER.reduce((a,s)=>a+k[s],0),4);
});
test('procedimientos: solo cumple si todas las actividades tienen aceptación sin comentarios',()=>{
 const live=(...c)=>pr.rows(input(...c,reg(),scope([row('1','CUMPLE',{live:'procedures'})])))[0];
 let x=live(sched(),proc('ACEPTADO'));assert.equal(x.status,'PENDIENTE');assert.match(x.seen,/1 con procedimiento aceptado, 1 sin procedimiento/);
 x=live(sched(),proc('ACEPTADO_CON_COMENTARIOS'));assert.notEqual(x.status,'CUMPLE');
 x=live(sched(),proc('RECHAZADO'));assert.equal(x.status,'NO_CUMPLE');assert.match(x.seen,/En 1 ya pasó la fecha de seis semanas/);
 x=live(sched({activities:[act('01','EL-91','2030-03-05','2030-03-06')]}),proc('ACEPTADO'));assert.equal(x.status,'CUMPLE');
});
test('avisos, defectos y sistemas se recalculan con los registros vigentes',()=>{
 const one=(live,...c)=>pr.rows(input(...c,scope([row('1','CUMPLE',{live,seen:''})])))[0];
 assert.equal(one('notices',sched(),reg()).status,'SIN_EVIDENCIA');assert.match(one('notices',sched(),reg()).seen,/En 1 actividad ya pasó/);
 assert.equal(one('defects',sched(),reg()).status,'OBSERVADO');assert.equal(one('defects',sched(),reg({defects:[]})).status,'NO_VERIFICADO','sin defectos abiertos no equivale a cumplir');
 assert.match(one('systems',sched(),reg()).seen,/1 de 3 sistemas del catálogo: SA-91/);
 const i=input(sched(),reg(),scope([row('1','CUMPLE',{live:'systems',seen:''})]));i.records=[systems[0]];assert.match(pr.rows(i)[0].seen,/1 de 3/,'el especialista ve el mismo total que el coordinador');
});
test('las fechas de entrega se calculan desde la SC3 proyectada',()=>{
 const x=pr.rows(input(sched(),reg(),scope([row('1','PENDIENTE',{due_rule:{from:'SC3',days:-28}})])))[0];assert.equal(x.due,'2030-07-03');assert.equal(x.projected,true);
 assert.equal(pr.rows(input(sched(),scope([row('1','PENDIENTE',{due_rule:{from:'SC3',days:-28}})])))[0].due,'','sin fecha proyectada no se inventa');
});
test('qué falta: no repite lo ya notificado ni lo que se calcula solo',()=>{
 const m=pr.missing(input(sched(),reg(),scope([row('1','OBSERVADO',{links:['P-1']}),row('2','SIN_EVIDENCIA'),row('3','CUMPLE'),row('4','PENDIENTE'),row('5','CUMPLE',{live:'defects'}),row('6','OBSERVADO',{links:['YA-CERRADO']})])));
 assert.deepEqual(m.unasked.map(x=>x.id),['2','6']);assert.deepEqual(m.later.map(x=>x.id),['4']);assert.equal(m.notified.length,1);
 assert.equal(pr.missing(input(sched(),reg(),scope([row('2','SIN_EVIDENCIA',{specialties:['EM']})])),'IIEE').unasked.length,0);
});
test('etapas: situación, quién responde y plazo',()=>{
 const s=pr.stages(input(sched({official_review:{by:'CONTRATISTA',on:'2030-02-25',due:'2030-03-08',ref:'REF-3',items:[{severity:'CRITICA'},{severity:'MENOR'}]}}),proc('ACEPTADO_CON_COMENTARIOS'),reg(),scope([row('1','CUMPLE')],{plan_note:'Aclaración.'})));
 const by=Object.fromEntries(s.map(x=>[x.key,x]));assert.deepEqual(Object.keys(by),['plan','proc','crono','prueba','alcance']);
 assert.equal(by.plan.tone,'red');assert.equal(by.plan.note,'Aclaración.');assert.equal(by.proc.state,'1 de 1 aceptado, con comentarios');assert.notEqual(by.proc.tone,'green');
 assert.match(by.crono.text,/2 observaciones, 1 crítica/);assert.equal(by.prueba.state,'Sin avisos de prueba');
});
test('por sistema: combina cronograma, procedimiento y defectos',()=>{
 const s=pr.systems(input(sched(),proc('RECHAZADO'),reg(),scope([])));assert.deepEqual(s.map(x=>x.code),['EL-91','TI-91','SA-91']);
 assert.deepEqual(s[0].missing,['Nueva revisión del procedimiento','Cerrar NOD 901']);assert.equal(s[0].leadLate,true);assert.equal(s[1].leadLate,false);assert.match(s[2].missing[0],/cronograma/);
 assert.deepEqual(pr.systems(input(sched(),reg(),scope([])),'TIC').map(x=>x.code),['TI-91']);
});
test('el asistente responde por el proceso y deja pasar las preguntas de método o de un sistema',()=>{
 for(const [q,k] of [['¿Cómo va el proceso de comisionamiento?','estado'],['¿Cuál es el estado del comisionamiento?','estado'],['¿Se cumple el Alcance?','alcance'],['¿El cronograma cumple con el alcance?','alcance'],['¿Qué falta para la SC3?','falta'],['¿Qué nos falta?','falta']])assert.equal(pr.intent(q),k,q);
 for(const q of ['¿Cuál es el alcance del comisionamiento de gases medicinales?','¿Cómo va el comisionamiento del grupo electrógeno?','¿En qué estado está el Plan de Comisionamiento?','¿Qué toca hoy?','¿Qué exige el Anexo 16 para el Manual de OyM?','¿Qué falta en Aconex?'])assert.equal(pr.intent(q),null,q);
 const a=pr.answer('¿Se cumple el Alcance?',input(sched(),reg(),scope([row('1','NO_CUMPLE'),row('2','CUMPLE')]))).answer;assert.match(a,/Exigencia 1.*Documento, num. 1/);assert.match(a,/No califica incumplimiento contractual/);
});
test('la descarga conserva una fila por exigencia',()=>{
 const c=pr.csvRows(input(sched(),reg(),scope([row('1','CUMPLE'),row('2','OBSERVADO',{refs:['REF-1'],due:'2030-03-02'})])));assert.equal(c.length,3);assert.equal(c[2][8],'02/03/2030');assert.equal(c[2][9],'REF-1');
});
