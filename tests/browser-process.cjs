// Recorrido de «Estado del proceso» con servidor simulado y datos inventados: franja de Hoy, pestañas, filtros, impresión, móvil y asistente.
// Uso: node scripts/preview.cjs & node tests/browser-process.cjs   (variables: CX360_CHROME, CX360_PLAYWRIGHT, CX360_SHOTS)
const assert=require('node:assert/strict');
const {chromium}=require(process.env.CX360_PLAYWRIGHT||'playwright');
const uid='10000000-0000-4000-8000-000000000001',now=new Date().toISOString(),API='https://azajuquqksrjyfbtcujq.supabase.co';
const lima=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima'}).format(new Date(Date.now()+d*864e5));
const user={id:uid,aud:'authenticated',role:'authenticated',email:'persona@ejemplo.invalid',email_confirmed_at:now,app_metadata:{},user_metadata:{}};
const act=(title,specialty,sys,code,a,b)=>({title,specialty,catalog_system:sys,source_code:code,proposed_start:lima(a),proposed_finish:lima(b)});
const cmt=[{code:'S',type:'schedule_review',payload:{issued_on:lima(-5),code_label:'SINT',proposed_start:lima(0),proposed_finish:lima(20),activities:[act('Actividad eléctrica','IIEE','EL-91','01',0,1),act('Actividad TIC','TIC','TI-91','02',5,6)],
  official_review:{ref:'ANIN-EC-RESEWN-900003',on:lima(-2),due:lima(5),by:'CONTRATISTA',report:'Informe sintético',items:[{id:'X-01',severity:'CRITICA',text:'Orden invertido',systems:['EL-91']}]}}},
 {code:'P1',type:'technical_reference',payload:{kind:'acc_snapshot',document_code:'DOC-1',document_revision:'C01',short_title:'Procedimiento sintético',specialty:'IIEE',systems:['EL-91'],issues:[],source_captured_on:lima(-1),final_decision:'RECHAZADO',final_decision_ref:'ANIN-EC-PCom-900001',final_decision_on:lima(-3),aconex:{unresolved:4,pending:{by:'CONTRATISTA',due:lima(-1),what:'Presentar la C02',ref:'ANIN-EC-PCom-900001'},trail:[{on:lima(-3),by:'ANIN',what:'Devuelve la C01',ref:'ANIN-EC-PCom-900001'}]}}},
 {code:'R',type:'technical_reference',payload:{kind:'aconex_register',cut:lima(0),scope_note:'Registro sintético.',url_template:'https://ejemplo.invalid/ver?id={id}',
  pending:[{id:'G',by:'SUPERVISION',what:'Revisar el resultado TIC',ref:'JYS-PSC-TRN-900005',due:lima(3),specialties:['TIC'],systems:['TI-91']}],
  warnings:[{id:'NAT 901',ref:'ANIN-EC-EWN-900004',last_ref:'ANIN-EC-RESEWN-900003',opened:lima(-30),status:'ABIERTA',title:'Riesgo sintético',summary:'Sigue abierta.',systems:['EL-91'],specialties:['IIEE'],agreements:[{what:'Entregar algo',owner:'CONTRATISTA',due:lima(-9),result:'PENDIENTE'}]}],
  defects:[{id:'NOD 902',ref:'CNCI-PSC-NOD-900011',last_ref:'CNCI-PSC-NOD-900011',opened:lima(-8),status:'ABIERTA',turn:'CONTRATISTA',due:lima(9),title:'Falla sintética de cable',summary:'Corregir y repetir.',systems:['EL-91'],specialties:['IIEE']}],
  alerts:[],tests:{checked_on:lima(0),npi_from:lima(-60),npi_to:lima(0),npi_count:12,npi_commissioning:0,note:'Otros temas.',results:[]},
  accepted:{title:'Cronograma sintético',ref:'ANIN-EC-PCom-900006',decided_on:lima(-40),acc:'98',note:'Por confirmar.',rows:[{title:'Hito (SC3)',start:null,finish:lima(80),kind:'HITO'}]},
  team:[{name:'Persona Uno',org:'SUPERVISION',specialty:'TIC',role:'Supervisor',ref:'CNCI-PSC-QSC-900010'}],
  mails:[{ref:'ANIN-EC-PCom-900001',id:'111',on:lima(-3),status:'Vencido',due:lima(-1),subject:'Devolución sintética'},{ref:'JYS-PSC-TRN-900005',id:'222',on:lima(-1),status:'Pendiente',due:lima(3),subject:'Resultado sintético'}]}}];
const records=[['EL-91','IIEE'],['TI-91','TIC']].map(([code,specialty],i)=>({id:`4000000${i}-0000-4000-8000-000000000001`,kind:'system',specialty,state:'BORRADOR',payload:{code,title:'Sistema '+code}}));
const row=(id,status,extra={})=>({id,group:'G',req:'Exigencia sintética '+id,src:[{doc:'D',num:'num. 1'}],status,seen:'Visto.',gap:'Falta sintética '+id,by:'CONTRATISTA',refs:[],...extra});
cmt.push({code:'A',type:'technical_reference',payload:{kind:'scope_compliance',cut:lima(0),aconex_cut:lima(-1),plan_note:'Aclaración sintética.',groups:[{key:'G',title:'Grupo sintético'}],docs:[{doc:'D',name:'Documento',long:'Documento largo',note:''}],catalog:['EL-91','TI-91'],
 rows:[row('1','CUMPLE'),row('2','NO_CUMPLE',{live:'procedures'}),row('3','SIN_EVIDENCIA'),row('4','PENDIENTE',{due_rule:{from:'SC3',days:-14}})],sc3:{src:'Documento, num. 2',conditions:[{id:'X',what:'Condición sintética',status:'SIN_EVIDENCIA',seen:'No figura.'}],note:'Nota.'},
 dispute:{title:'Diferencia sintética',text:'Dos posiciones.',reading:['Lectura.'],note:'Define el GP.',refs:[]},limits:['Límite sintético.']}});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CX360_CHROME||undefined,headless:true});
 for(const [width,member] of [[1360,{role:'admin',specialty:null}],[390,{role:'especialista_supervision',specialty:'TIC'}]]){
  const me={user_id:uid,email:user.email,full_name:'Persona de prueba',organization:'ANIN',active:true,...member},writes=[];
  const c=await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
  const jwt=['eyJhbGciOiJIUzI1NiJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated'})).toString('base64url'),'s'].join('.');
  await c.addInitScript(({jwt,user})=>localStorage.setItem('sb-azajuquqksrjyfbtcujq-auth-token',JSON.stringify({access_token:jwt,refresh_token:'s',expires_at:Math.floor(Date.now()/1000)+3600,expires_in:3600,token_type:'bearer',user})),{jwt,user});
  await c.route(API+'/**',async r=>{const q=r.request(),p=new URL(q.url()).pathname;let body=[];
   if(!['GET','OPTIONS','HEAD'].includes(q.method())&&!p.includes('/rpc/')&&!p.startsWith('/auth/')&&!p.startsWith('/functions/'))writes.push(q.method()+' '+p);
   if(p==='/auth/v1/user')body=user;else if(p.endsWith('/cx_members'))body=[me];
   else if(p.endsWith('cx_snapshot'))body={cut:now,members:[me],records,files:[],events:[],settings:{}};
   else if(p.endsWith('cx_catalog_status'))body={batches:[]};else if(p.endsWith('cx_cmt_review_snapshot'))body={records:cmt};else if(p.endsWith('cx_scope_matrix'))body={};
   else if(p.includes('/functions/v1/'))body={docs:[],enabled:true,daily_limit:80,used_today:0,ai:false};
   await r.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify(body)})});
  const page=await c.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const fits=async n=>{assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),n+' no cabe en '+width);if(process.env.CX360_SHOTS)await page.screenshot({path:`${process.env.CX360_SHOTS}/proceso-${width}-${n}.png`,fullPage:true})};
  await page.addInitScript(()=>{window.print=()=>{window.__printed=document.querySelector('#print-report')?.innerText||''}});
  await page.goto('http://127.0.0.1:4173');await page.getByRole('heading',{name:'Estado del proceso'}).waitFor();assert.equal(await page.locator('.pcell').count(),4);await fits('hoy');
  await page.locator('[data-action="process-tab:resumen"]').click();await page.getByRole('heading',{name:'Estado del proceso',level:2}).waitFor();await fits('resumen');
  const body=page.locator('.axbody');
  assert.match(await page.locator('.agenda-sum').innerText(),/todavía no cumple lo que pide el Alcance/);assert.match(await body.innerText(),/Condición sintética/);
  await page.locator('.axtabs [data-action="process-tab:alcance"]').click();await fits('alcance');assert.equal(await page.locator('table.scope tbody tr').count(),4);assert.match(await body.innerText(),/Dos posiciones/);
  await page.locator('[data-action="process-filter:SIN_EVIDENCIA"]').click();assert.equal(await page.locator('table.scope tbody tr').count(),1);
  await page.locator('[data-action="process-print"]').click();assert.match(await page.evaluate(()=>window.__printed),/Exigencia sintética 4/,'la impresión incluye toda la matriz, no solo el filtro');
  await page.locator('.axtabs [data-action="process-tab:sistemas"]').click();await fits('sistemas');
  if(member.specialty){assert.equal(await page.locator('table.scope tbody tr').count(),1);await page.locator('[data-action="agenda-spec:"]').click()}
  assert.equal(await page.locator('table.scope tbody tr').count(),2);assert.match(await body.innerText(),/Cerrar NOD 902/);
  await page.locator('.axtabs [data-action="process-tab:falta"]').click();await fits('falta');assert.match(await body.innerText(),/Falta sintética 3/);assert.doesNotMatch(await body.innerText(),/Falta sintética 1/);assert.match(await body.innerText(),/Revisar el resultado TIC/);
  await page.locator('[data-action="process-print-missing"]').click();assert.match(await page.evaluate(()=>window.__printed),/Sin un pedido registrado/);
  await page.evaluate(()=>[...document.querySelectorAll('[data-nav="asistente"]')][0].click());await page.fill('#f-question','¿Se cumple el Alcance?');await page.locator('#ask-form button[type=submit]').click();
  await page.getByText(/De 4 exigencias revisadas, 1 se cumple/).waitFor();
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[],'consultar no escribe datos');await c.close();
 }
 await browser.close();console.log('Estado del proceso: escritorio y móvil correctos.');
})().catch(e=>{console.error(e);process.exit(1)});
