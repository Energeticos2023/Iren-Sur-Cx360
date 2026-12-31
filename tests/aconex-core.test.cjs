const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{buildSync}=require('esbuild');
const ax=require('../site/aconex-core.cjs'),ag=require('../site/agenda-core.cjs');
// Datos sintéticos: ningún código, nombre ni fecha del proyecto se versiona.
const act=(title,specialty,sys,code,s,f)=>({title,specialty,catalog_system:sys,source_code:code,proposed_start:s,proposed_finish:f});
const sched={code:'S',type:'schedule_review',payload:{issued_on:'2030-02-01',code_label:'SINT',activities:[act('Alfa','IIEE','EL-91','01','2030-02-10','2030-02-11'),act('Beta','IIEE','EL-92','02','2030-02-20','2030-02-28'),act('Gamma','TIC','TI-91','03','2030-03-01','2030-03-02')],
 official_review:{ref:'ANIN-EC-RESEWN-900003',on:'2030-02-08',due:'2030-02-15',by:'CONTRATISTA',report:'Informe sintético',items:[{id:'X-01',severity:'CRITICA',text:'Orden invertido',systems:['EL-91']},{id:'X-02',severity:'MENOR',text:'Sin sistema',systems:[]}]}}};
const proc=(code,sys,extra)=>({code:'P-'+code,type:'technical_reference',payload:{kind:'acc_snapshot',document_code:code,document_revision:'C01',short_title:'Procedimiento '+code,specialty:'IIEE',systems:[sys],issues:[],source_captured_on:'2030-02-01',final_decision:'NO_VERIFICADA',...extra}});
const rejected=proc('DOC-1','EL-91',{final_decision:'RECHAZADO',final_decision_ref:'ANIN-EC-PCom-900001',final_decision_on:'2030-02-03',aconex:{unresolved:7,pending:{by:'CONTRATISTA',due:'2030-02-09',what:'Presentar la C02',ref:'ANIN-EC-PCom-900001'},trail:[{on:'2030-02-03',by:'ANIN',what:'Devuelve',ref:'ANIN-EC-PCom-900001'}]}});
const inReview=proc('DOC-2','EL-92',{also_specialties:['TIC'],aconex:{pending:{by:'SUPERVISION',due:'2030-02-10',what:'Pronunciarse',ref:'ANIN-PS-SMC-900002'},trail:[]}});
const reg={code:'R',type:'technical_reference',payload:{kind:'aconex_register',cut:'2030-02-10',scope_note:'Sintético <b>x</b>.',url_template:'https://ejemplo.invalid/ver?id={id}',
 pending:[{id:'G1',by:'CONTRATISTA',what:'Sin plazo',ref:'JYS-EC-CCom-900009',due:null,specialties:['EM'],systems:[]},{id:'G2',by:'ANIN',what:'Responder',ref:'JYS-EC-CCom-900009',due:'2030-03-30',specialties:[],systems:['EL-92']}],
 warnings:[{id:'NAT 901',ref:'ANIN-EC-EWN-900004',last_ref:'ANIN-EC-RESEWN-900003',opened:'2030-01-05',status:'ABIERTA',title:'Riesgo sintético',summary:'Sigue abierta.',systems:['EL-92'],specialties:['IIEE'],agreements:[{what:'Entregar algo',owner:'CONTRATISTA',due:'2030-01-09',result:'FUERA_DE_PLAZO'}]}],
 defects:[{id:'NOD 902',ref:'CNCI-PSC-NOD-900011',last_ref:'CNCI-PSC-NOD-900011',opened:'2030-02-01',status:'ABIERTA',turn:'CONTRATISTA',due:'2030-02-25',title:'Falla <i>sintética</i> de cable',summary:'Corregir y repetir.',action:'No energice.',systems:['EL-92'],specialties:['IIEE']},{id:'NOD 903',ref:'CNCI-PSC-NOD-900012',last_ref:'JYS-PSC-QSC-900013',opened:'2030-01-15',status:'ABIERTA',turn:'SUPERVISION',due:'2030-02-08',title:'Bandeja sin orden',systems:['TI-91'],specialties:['TIC']},{id:'NOD 904',ref:'CNCI-PSC-NOD-900014',last_ref:'CNCI-PSC-QSC-900015',opened:'2030-01-10',status:'CERRADA',turn:'',due:null,title:'Defecto resuelto',systems:['EL-92'],specialties:['IIEE']}],defects_note:'Nota sintética.',
 alerts:[{tone:'red',systems:['EL-91'],title:'Condición previa',text:'No energizar.',refs:['ANIN-EC-RESEWN-900003']}],
 tests:{checked_on:'2030-02-10',npi_from:'2030-01-01',npi_to:'2030-02-10',npi_count:12,npi_commissioning:0,note:'Solo otros temas.',results:[{nrp:'9001',title:'Tablero',result:'RECHAZADO',acc:'99',ref:'JYS-PSC-TRN-900005',specialties:['IIEE']}]},
 accepted:{title:'Cronograma sintético',ref:'ANIN-EC-PCom-900006',decided_on:'2030-01-20',acc:'98',note:'Por confirmar.',rows:[{title:'Energización con SEAL',start:'2030-02-08',finish:'2030-02-20',kind:'ACTIVIDAD',specialty:'IIEE',match:['01']},{title:'Comisionamiento eléctrico',start:'2030-02-25',finish:'2030-02-26',kind:'COMISIONAMIENTO',specialty:'IIEE'},{title:'Puesta en marcha (SC3)',start:null,finish:'2030-04-01',kind:'HITO'}]},
 plan:{title:'Plan',status:'RECHAZADO',ref:'ANIN-EC-PCom-900007',decided_on:'2030-01-10',acc:'97',unresolved:3,trail:[]},
 seal:{request_ref:'JYS-EC-RESEWN-900008',letter:'Carta',requested_for:'2030-02-05',confirmed:false},
 team:[{name:'Persona Uno',org:'SUPERVISION',specialty:'IIEE',role:'Supervisor',ref:'CNCI-PSC-QSC-900010'},{name:'Persona Dos',org:'ANIN',specialty:'IIEE',role:'Especialista',ref:'ANIN-EC-PCom-900006'}],
 mails:[{ref:'ANIN-EC-PCom-900001',id:'111',on:'2030-02-03',status:'Vencido',due:'2030-02-09',subject:'Gases <i>sintéticos</i>'},{ref:'JYS-EC-CCom-900009',id:'x"1',on:'2030-02-04',status:'Pendiente',due:null,subject:'Otro'}]}};
const records=[sched,rejected,inReview,reg],today='2030-02-10',input={cmt:{records},today};

test('La decisión del GP manda sobre la recomendación y nunca equivale a liberación',()=>{
 const st=(o,i)=>ag.procedureState(ag.procedures([proc('D','EL-91',{final_decision:o,...i})])[0]);
 assert.equal(st('RECHAZADO'),'rechazado');assert.equal(st('ACEPTADO_CON_COMENTARIOS',{issues:[{status:'Abierto'}]}),'comentarios');assert.equal(st('ACEPTADO'),'aceptado');
 assert.equal(st('NO_VERIFICADA',{opinion:'RECHAZADO'}),'observado');assert.equal(st('NO_VERIFICADA'),'revision');
 for(const s of Object.values(ag.DOC_STATES))assert.doesNotMatch(s.label+s.hint,/liberad[ao] para|puede ejecutar/i);
 assert.notEqual(ag.DOC_STATES.comentarios.tone,'green');
});
test('Pendientes: une procedimientos y registro, ordena por urgencia y respeta la especialidad',()=>{
 const all=ax.pending(records,today);
 assert.deepEqual(all.map(x=>x.state.key),['VENCIDO','HOY','SIN_PLAZO','EN_PLAZO']);
 assert.deepEqual(ax.byParty(all).map(([k,xs])=>[k,xs.length]),[['CONTRATISTA',2],['SUPERVISION',1],['ANIN',1]]);
 assert.deepEqual(ax.totals(all),{total:4,late:1,today:1,soon:0,open:1});
 assert.deepEqual(ax.pending(records,today,'TIC').map(x=>x.what),['Pronunciarse','Responder'],'lo transversal y lo compartido llegan a TIC');
 assert.deepEqual(ax.pending(records,today,'EM').map(x=>x.what),['Sin plazo','Responder']);
});
test('El vencimiento cambia solo con la fecha',()=>{
 assert.equal(ax.dueStatus('2030-02-09',today).label,'Vencido hace 1 día');assert.equal(ax.dueStatus('2030-02-10',today).key,'HOY');
 assert.equal(ax.dueStatus('2030-02-17',today).key,'POR_VENCER');assert.equal(ax.dueStatus('2030-02-18',today).key,'EN_PLAZO');assert.equal(ax.dueStatus('',today).key,'SIN_PLAZO');
});
test('Cada actividad recibe solo las condiciones de sus sistemas',()=>{
 assert.deepEqual(ax.conditions(records,['EL-91']).map(x=>x.title),['Condición previa','ANIN observó el cronograma (X-01)']);
 assert.deepEqual(ax.conditions(records,['TI-91']).map(x=>x.title),['NOD 903: defecto abierto']);assert.equal(ax.warningsFor(records,['EL-92']).length,1);
});
test('Defectos: solo los abiertos condicionan su sistema y el turno sale del último correo',()=>{
 assert.deepEqual(ax.defects(records,today).map(d=>[d.id,d.state.key]),[['NOD 903','VENCIDO'],['NOD 902','EN_PLAZO']]);
 assert.deepEqual(ax.defects(records,today,{specialty:'TIC'}).map(d=>d.id),['NOD 903']);assert.deepEqual(ax.defects(records,today,{closed:true}).map(d=>d.id),['NOD 904']);
 assert.deepEqual(ax.conditions(records,['EL-92']).map(x=>x.title),['NOD 902: defecto abierto']);assert.match(ax.conditions(records,['EL-92'])[0].text,/No energice/);assert.deepEqual(ax.defects([sched],today),[]);
 const pr={...reg,payload:{...reg.payload,defects:reg.payload.defects.map(d=>d.id==='NOD 902'?{...d,priority:true}:d)}};assert.equal(ax.defects([pr],today)[0].id,'NOD 902','lo prioritario va primero');
 const a=q=>ax.answer(q,input)?.answer||'';
 assert.match(a('¿Qué defectos siguen abiertos?'),/2 defectos abiertos/);assert.match(a('NOD 902'),/Abierta.*Sigue: Contratista, plazo 25\/02\/2030/s);assert.match(a('¿Cómo está la NOD 904?'),/Cerrada/);
 assert.match(a('NOD 77'),/no está en el registro/);assert.match(a('¿Qué defectos debe revisar la Supervisión?'),/NOD 903/);assert.doesNotMatch(a('¿Qué defectos debe revisar la Supervisión?'),/NOD 902/);
 assert.match(a('¿Qué defectos hay en EL-92?'),/1 defecto abierto.*NOD 902/s);assert.match(a('¿Qué defectos hay en gases?'),/Sin defectos abiertos/);
 assert.match(a('CNCI-PSC-NOD-900011'),/no está en el índice/,'el código completo se busca como correo');
});
test('Compara la propuesta con el programa aceptado sin convertirla en línea base',()=>{
 const g=ax.againstAccepted(records);
 assert.deepEqual([g.rows[0].proposed.startShift,g.rows[0].proposed.finishShift],[2,-9]);
 assert.deepEqual([g.rows[1].proposed.start,g.rows[1].proposed.finish,g.rows[1].proposed.count],['2030-02-10','2030-02-28',2]);
 assert.equal(g.rows[2].proposed,null);assert.equal(ax.againstAccepted(records,'TIC').rows.length,1,'solo el hito común');
});
test('Los enlaces solo salen con identificador numérico y dirección HTTPS sin credenciales',()=>{
 const p=reg.payload;assert.equal(ax.linkOf(p,'ANIN-EC-PCom-900001'),'https://ejemplo.invalid/ver?id=111');assert.equal(ax.linkOf(p,'JYS-EC-CCom-900009'),'');
 for(const t of ['http://ejemplo.invalid/{id}','https://a:b@ejemplo.invalid/{id}','javascript:alert({id})','https://ejemplo.invalid/fijo'])assert.equal(ax.linkOf({...p,url_template:t},'ANIN-EC-PCom-900001'),'',t);
});
test('Asistente: responde con los registros y deja las preguntas de método a los documentos',()=>{
 const a=q=>ax.answer(q,input)?.answer||'';
 assert.match(a('¿Qué está vencido?'),/Presentar la C02/);assert.doesNotMatch(a('¿Qué está vencido?'),/Responder/);
 assert.match(a('¿Qué debe responder la Supervisión?'),/Supervisión: 1/);
 assert.match(a('¿Quién es el especialista eléctrico de la Supervisión?'),/Persona Uno/);assert.doesNotMatch(a('¿Quién es el especialista eléctrico de la Supervisión?'),/Persona Dos/);
 assert.match(a('¿Cómo está la alerta temprana 901?'),/Entregar algo.*fuera de plazo/s);
 assert.match(a('¿Hay NPI de comisionamiento?'),/No se encontró ningún aviso/);
 assert.match(a('¿Cuándo está programada la energización con SEAL?'),/08\/02\/2030 al 20\/02\/2030.*No se encontró la confirmación/s);
 assert.match(a('¿Cuál es la fecha de la SC3?'),/01\/04\/2030/);assert.match(a('¿En qué estado está el Plan de Comisionamiento?'),/rechazado/);
 assert.match(a('PCom-900001'),/Gases/);assert.match(a('CCom-123456'),/no está en el índice/);
 assert.match(a('¿Qué pendientes tiene la Supervisión?'),/Supervisión: 1/);
 for(const q of ['¿Cómo se mide la puesta a tierra?','¿Qué pruebas se hacen al grupo electrógeno y con qué equipos?','¿Qué toca hoy?','¿Con cuánta anticipación se avisa una prueba presenciada?','¿Qué EPP se requiere en media tensión?','¿Qué debe medirse en el pozo a tierra?','¿Qué debe verificar la Supervisión en gases?'])assert.equal(ax.answer(q,input),null,q);
 assert.equal(ax.answer('¿Qué está vencido?',{cmt:{records:[sched]},today}),null,'sin registro no inventa');
});
const load=f=>{const out=buildSync({entryPoints:[path.join(__dirname,'../site/',f)],bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text,m={exports:{}};new Function('module','exports','require',out)(m,m.exports,require);return m.exports};
const ui=load('aconex-register-ui.js'),agu=load('agenda-ui.js');
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const systems=['EL-91','EL-92','TI-91'].map(code=>({id:code,kind:'system',specialty:code[0]==='E'?'IIEE':'TIC',payload:{code,title:code}}));
const ctx=(tab,data=records,member={role:'admin'})=>({S:{member,cmtData:{records:data},axTab:tab,scope:null},h,today,records:k=>k?systems.filter(r=>r.kind===k):systems,button:(t,a)=>`<button data-action="${h(a)}">${h(t)}</button>`});
test('La pantalla escapa el contenido, abre enlaces seguros y conserva el registro manual',()=>{
 for(const t of ['pendientes','defectos','alertas','pruebas','programa','equipo','correos']){const x=ui.registerScreen(ctx(t),'MANUAL');assert.doesNotMatch(x,/<b>x<\/b>|<i>sint/,t);assert.doesNotMatch(x,/MANUAL|undefined|NaN/,t)}
 assert.match(ui.registerScreen(ctx('registro'),'MANUAL'),/MANUAL/);assert.equal(ui.registerScreen(ctx('pendientes',[sched]),'MANUAL'),'MANUAL','sin registro queda la pantalla anterior');
 assert.match(ui.registerScreen(ctx('correos')),/rel="noopener noreferrer"/);
});
test('La pestaña de defectos separa por quién sigue y guarda las cerradas aparte',()=>{
 const x=ui.registerScreen(ctx('defectos'));assert.match(x,/2 defectos abiertos/);assert.match(x,/Sigue: Contratista/);assert.doesNotMatch(x,/chip green">En plazo/,'un defecto abierto no sale en verde');assert.match(x,/Cerradas <span class="count">1/);assert.match(x,/&lt;i&gt;sintética/);
 assert.match(ui.systemBlock(ctx(),'EL-92'),/NOD 902/);assert.doesNotMatch(ui.systemBlock(ctx(),'EL-92'),/NOD 90[34]/);assert.match(agu.homeScreen(ctx()),/2 defectos \(NOD\) abiertos/);
 const p={...reg,payload:{...reg.payload,defects:undefined}};assert.match(ui.registerScreen(ctx('defectos',[sched,p])),/Sin defectos registrados/);
});
test('Hoy, cronograma y procedimientos muestran lo que dice Aconex',()=>{
 const home=agu.homeScreen(ctx());assert.match(home,/Respuestas pendientes en Aconex/);assert.match(home,/No energizar\./);assert.match(home,/ni se encontró un NPI/);
 assert.match(agu.scheduleSection(ctx()),/Observaciones de ANIN al cronograma/);assert.match(agu.scheduleSection(ctx()),/Frente al cronograma de avance aceptado/);
 const p=agu.proceduresSection(ctx());assert.match(p,/7 incidencias sin resolver en ACC al 03\/02\/2030/);assert.match(p,/Responde: Contratista/);
 assert.doesNotMatch(agu.homeScreen(ctx('',[sched])),/Aconex al|undefined/,'sin registro no se afirma nada sobre Aconex');
});
test('La exportación separa columnas y conserva las referencias',()=>{const r=ui.csvRows(ctx());assert.equal(r.length,5);assert.ok(r.every(x=>x.length===r[0].length));assert.match(ui.printHtml(ctx()),/Contratista \(2\)/);assert.match(ui.printHtml(ctx()),/Defectos \(NOD\) abiertos \(2\)/)});
