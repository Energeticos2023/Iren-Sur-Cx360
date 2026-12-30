const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),{buildSync}=require('esbuild');
const out=buildSync({entryPoints:[path.join(__dirname,'../site/agenda-ui.js')],bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text;
const m={exports:{}};new Function('module','exports','require',out)(m,m.exports,require);const ui=m.exports;
const h=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const act=(title,specialty,sys,s,f)=>({title,specialty,catalog_system:sys,source_code:'00.'+sys,proposed_start:s,proposed_finish:f});
const cmt={records:[{code:'S',type:'schedule_review',payload:{issued_on:'2030-02-01',proposed_start:'2030-02-10',proposed_finish:'2030-04-02',activities:[act('Alfa <b>x</b>','IIEE','EL-91','2030-02-10','2030-02-11'),act('Beta','IISS','SA-91','2030-02-20','2030-02-22'),act('Gamma','TIC','TI-91','2030-04-01','2030-04-02')]}}]};
const all=[['EL-91','IIEE'],['SA-91','IISS'],['TI-91','TIC'],['EM-91','EM']].map(([code,specialty])=>({id:code,kind:'system',specialty,payload:{code,title:code}}));
const ctx=(member,data=cmt)=>({S:{member,cmtData:data,cmtError:null,scope:null},h,today:'2030-02-10',records:k=>k?all.filter(r=>r.kind===k):all,button:(t,a)=>`<button data-action="${h(a)}">${h(t)}</button>`});
test('Hoy muestra todo al coordinador y solo lo propio al especialista',()=>{
 const admin=ui.homeScreen(ctx({role:'admin'})),iiss=ui.homeScreen(ctx({role:'especialista_supervision',specialty:'IISS'}));
 assert.match(admin,/<b>1 actividad<\/b>/);assert.match(admin,/Beta/);
 assert.doesNotMatch(iiss,/Alfa/);assert.match(iiss,/Hoy no hay actividades programadas de Instalaciones Sanitarias/);
});
test('El resumen suma los avisos vencidos de hoy y de los próximos días',()=>assert.match(ui.homeScreen(ctx({role:'admin'})),/2 tienen vencida la fecha del aviso/));
test('El contenido de los registros se escapa',()=>{const x=ui.homeScreen(ctx({role:'admin'}));assert.doesNotMatch(x,/Alfa <b>x/);assert.match(x,/Alfa &lt;b&gt;/)});
test('Cada pantalla advierte que es propuesta y no libera pruebas',()=>{
 assert.match(ui.homeScreen(ctx({role:'admin'})),/No es programa aceptado, no libera pruebas ni autoriza energización/);
 assert.match(ui.scheduleSection(ctx({role:'admin'})),/NO ES PROGRAMA ACEPTADO/);
 assert.match(ui.agendaPrintHtml(ctx({role:'admin'})),/No es programa aceptado/);
});
test('Sin cronograma se dice y no se muestran fechas',()=>{const x=ui.homeScreen(ctx({role:'admin'},{records:[]}));assert.match(x,/Agenda no disponible/);assert.doesNotMatch(x,/Próximos 14 días/)});
