const test=require('node:test'),assert=require('node:assert/strict');
const ag=require('../site/agenda-core.cjs');
// Datos sintéticos: ningún dato del proyecto se versiona.
const act=(title,specialty,sys,s,f,extra={})=>({title,specialty,catalog_system:sys,source_code:'00.'+sys,proposed_start:s,proposed_finish:f,...extra});
const v1={code:'S-1',type:'schedule_review',payload:{issued_on:'2030-01-01',code_label:'SINT 1',activities:[act('Alfa','IIEE','EL-91','2030-02-01','2030-02-02'),act('Beta','IIMM','EL-92','2030-02-10','2030-02-11'),act('Retirada','TIC','TI-91','2030-02-03','2030-02-03')]}};
const v2={code:'S-2',type:'schedule_review',payload:{issued_on:'2030-02-01',code_label:'SINT 2',activities:[act('Alfa','IIEE','EL-91','2030-02-10','2030-02-11'),act('Beta','IIEE','EL-92, ME-91','2030-02-20','2030-02-22'),act('Nueva','IISS','SA-91','2030-02-24','2030-02-24'),act('Lejana','TIC','TI-92','2030-04-01','2030-04-02')]}};
const proc=(code,rev,systems,extra={})=>({code:'P-'+code+rev,type:'technical_reference',payload:{kind:'acc_snapshot',document_code:code,document_revision:rev,systems,specialty:'IIEE',issues:[],source_captured_on:'2030-02-05',final_decision:'NO_VERIFICADA',...extra}});
const records=[['EL-91','IIEE'],['EL-92','IIEE'],['ME-91','IIMM'],['SA-91','IISS'],['TI-92','TIC'],['TI-99','TIC']].map(([code,specialty])=>({id:code,kind:'system',specialty,state:'BORRADOR',payload:{code,title:'Sistema '+code}}));
const base={cmt:{records:[v1,v2]},records,today:'2030-02-10'};

test('Usa el cronograma más reciente aunque llegue en otro orden y compara con el primero',()=>{
 const g=ag.agenda({...base,cmt:{records:[v2,v1]}});
 assert.equal(g.current.code_label,'SINT 2');assert.equal(g.first.code_label,'SINT 1');
 assert.deepEqual(g.items.find(x=>x.activity.title==='Alfa').change.start,9);
 assert.equal(g.items.find(x=>x.activity.title==='Beta').change.moved,'IIMM');
 assert.equal(g.items.find(x=>x.activity.title==='Nueva').change.added,true);
 assert.deepEqual(g.removed.map(a=>a.title),['Retirada']);
});
test('Separa hoy, próximos 14 días y después, con los bordes incluidos',()=>{
 const g=ag.agenda(base),t=xs=>xs.map(x=>x.activity.title);
 assert.deepEqual(t(g.now),['Alfa']);assert.deepEqual(t(g.next),['Beta','Nueva']);assert.deepEqual(t(g.later),['Lejana']);
 assert.deepEqual(t(ag.agenda({...base,today:'2030-02-11'}).now),['Alfa'],'el último día sigue en curso');
 assert.deepEqual(t(ag.agenda({...base,today:'2030-02-12'}).past),['Alfa']);
});
test('Una actividad llega a su especialidad de origen y a la del sistema',()=>{
 for(const [sp,n] of [['IIEE',2],['IIMM',1],['IISS',1],['TIC',1],['EM',0]])assert.equal(ag.agenda({...base,specialty:sp}).items.length,n,sp);
});
test('Aviso al Supervisor: 14 días antes; vencido, por vencer y en plazo',()=>{
 assert.deepEqual(ag.notice({proposed_start:'2030-02-24'},'2030-02-10'),{by:'2030-02-10',days:0,status:'POR VENCER'});
 assert.equal(ag.notice({proposed_start:'2030-02-23'},'2030-02-10').status,'VENCIDO');
 assert.equal(ag.notice({proposed_start:'2030-03-10'},'2030-02-10').status,'EN PLAZO');
 assert.equal(ag.notice({proposed_start:null},'2030-02-10'),null);
});
test('El estado documental nunca declara liberada una actividad',()=>{
 const st=(...ps)=>ag.documentState({catalog_system:'EL-91'},ag.procedures(ps)).key;
 assert.equal(st(),'sin');
 assert.equal(st(proc('DOC-1','C01',['EL-91'])),'revision');
 assert.equal(st(proc('DOC-1','C01',['EL-91'],{issues:[{status:'Completado',severity:'Grave'}]})),'observado','respondida no es cerrada');
 assert.equal(st(proc('DOC-1','C01',['EL-91'],{issues:[{status:'Cerrado'}]})),'revision');
 assert.equal(st(proc('DOC-1','C01',['EL-91'],{opinion:'RECHAZADO'})),'observado');
 assert.equal(st(proc('DOC-1','C01',['EL-91'],{final_decision:'ACEPTADO'})),'aceptado');
 assert.equal(st(proc('DOC-1','C01',['EL-91'],{final_decision:'ACEPTADO'}),proc('DOC-2','C01',['EL-91'],{opinion:'RECHAZADO'})),'observado','prevalece el más restrictivo');
 for(const s of Object.values(ag.DOC_STATES))assert.doesNotMatch(s.label+s.hint,/liberad[ao] para|puede ejecutar/i);
});
test('Conteo de incidencias: abiertas, respondidas, internas y cerradas no se mezclan',()=>{
 const c=ag.issueCounts([{status:'Abierto',severity:'Grave'},{status:'Pendiente'},{status:'Completado',severity:'Crítica'},{status:'Cerrado',severity:'Crítica'},{status:'No registrada en ACC',severity:'Grave'},{status:'Publicación en ACC no acreditada'},{state:'ABIERTO'}]);
 assert.deepEqual([c.total,c.open,c.answered,c.internal,c.closed,c.pending,c.critical,c.serious],[7,3,1,2,1,6,1,2]);
 assert.match(ag.countsText(c),/3 abiertas, 1 respondida sin cierre, 2 hallazgos no publicados en ACC, 1 cerrada/);
});
test('Un mismo documento y revisión se muestra una vez y prevalece la ficha completa',()=>{
 const short={code:'A',type:'technical_reference',payload:{system:'TI-92',document_code:'DOC-9',revision:'C01',acc_issues:[{state:'ABIERTO'}],date:'2030-02-09'}};
 const list=ag.procedures([short,proc('DOC-9','C01',['TI-92'])]);
 assert.equal(list.length,1);assert.equal(list[0].full,true);
});
test('Señala sistemas del catálogo sin actividad y cortes antiguos',()=>{
 const g=ag.agenda(base);
 assert.deepEqual(ag.uncovered(g.current,records).map(r=>r.payload.code),['TI-99']);
 assert.equal(ag.isStale('2030-01-20','2030-02-10'),true);assert.equal(ag.isStale('2030-02-01','2030-02-10'),false);
});
test('Sin cronograma registrado no inventa agenda',()=>{
 const g=ag.agenda({cmt:null,records,today:'2030-02-10'});
 assert.equal(g.current,null);assert.deepEqual(g.now,[]);assert.equal(ag.answer('¿Qué toca hoy?',{cmt:null,records,today:'2030-02-10'}),null);
});
test('El asistente distingue agenda, estado del procedimiento y preguntas de método',()=>{
 const k=q=>ag.intent(q)?.kind||null;
 for(const q of ['¿Qué toca hoy en sanitarias?','que toca comisionar hoy en electricas','¿Cuándo se comisionan los gases medicinales?','¿Qué hay esta semana?'])assert.equal(k(q),'agenda',q);
 for(const q of ['¿En qué estado está el procedimiento de media tensión?','incidencias de sonido','¿Cómo va el procedimiento de gases?'])assert.equal(k(q),'procedimiento',q);
 for(const q of ['¿Cómo se mide la resistencia de un pozo a tierra?','¿Qué pruebas se hacen al grupo electrógeno y con qué equipos?','¿Qué actividades se desarrollan en el precomisionamiento de IIEE?','¿Con cuánta anticipación se avisa una prueba presenciada?','¿Qué exige el Anexo 16 para el Manual de OyM?','¿Qué significan IIEE, IISS, IIMM, TIC y EM?'])assert.equal(k(q),null,q);
 assert.equal(ag.intent('¿Qué toca hoy en sanitarias?').specialty,'IISS');
});
test('La respuesta de agenda da fechas, estado y fuente, y advierte su alcance',()=>{
 const a=ag.answer('¿Qué toca hoy en eléctricas?',base).answer;
 assert.match(a,/\*\*Alfa\*\* · 10\/02\/2030 al 11\/02\/2030 · sin procedimiento registrado/);
 assert.match(a,/No es programa aceptado ni libera pruebas/);
 assert.doesNotMatch(a,/Nueva/,'no mezcla especialidades');
 assert.match(ag.answer('¿Qué toca hoy?',{...base,specialty:'IISS'}).answer,/no programa actividades de Instalaciones Sanitarias/);
});
