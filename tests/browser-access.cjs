// Flujo de acceso en navegador con un servidor simulado: enlace vencido, enlace privado y contraseña con segundo factor.
// Uso: node scripts/preview.cjs & node tests/browser-access.cjs   (variables: CX360_CHROME, CX360_PLAYWRIGHT, CX360_SHOTS)
const assert=require('node:assert/strict');
const {chromium}=require(process.env.CX360_PLAYWRIGHT||'playwright');
const uid='10000000-0000-4000-8000-000000000001',now=new Date().toISOString(),API='https://azajuquqksrjyfbtcujq.supabase.co';
const token='a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c';
const jwt=aal=>['eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',Buffer.from(JSON.stringify({sub:uid,exp:Math.floor(Date.now()/1000)+3600,role:'authenticated',aal,amr:[{method:'otp',timestamp:1}]})).toString('base64url'),'c2ln'].join('.');
const factor={id:'20000000-0000-4000-8000-000000000001',factor_type:'totp',status:'verified',friendly_name:'Prueba',created_at:now,updated_at:now};
const user={id:uid,aud:'authenticated',role:'authenticated',email:'persona@ejemplo.invalid',email_confirmed_at:now,app_metadata:{},user_metadata:{},factors:[factor]};
const session=aal=>({access_token:jwt(aal),refresh_token:'sintetico-'+aal,token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,user});
const member={user_id:uid,email:user.email,full_name:'Persona de prueba',role:'especialista_anin',specialty:'IISS',organization:'ANIN',active:true};
async function open(browser,hash,{expired=false}={}){
 const calls=[],c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});let aal='aal1';
 await c.route(API+'/**',async r=>{const q=r.request(),u=new URL(q.url()),p=u.pathname,m=q.method();let status=200,body=[];
  if(p.startsWith('/auth/'))calls.push(m+' '+p+(m==='PUT'||p.endsWith('/verify')?' '+(q.postData()||''):''));
  if(m==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'}});
  if(p==='/auth/v1/verify'){if(expired){status=403;body={code:403,error_code:'otp_expired',msg:'Email link is invalid or has expired'}}else body=session('aal1')}
  else if(p.endsWith('/challenge'))body={id:'30000000-0000-4000-8000-000000000001',type:'totp',expires_at:Math.floor(Date.now()/1000)+300};
  else if(p.includes('/factors/')&&p.endsWith('/verify')){aal='aal2';body=session('aal2')}
  else if(p==='/auth/v1/user'&&m==='PUT'){if(aal!=='aal2'){status=401;body={code:401,error_code:'insufficient_aal',msg:'AAL2 session is required to update email or password when MFA is enabled.'}}else body=user}
  else if(p==='/auth/v1/user')body=user;else if(p.endsWith('/cx_members'))body=[member];
  else if(p.endsWith('cx_snapshot'))body={cut:now,members:[member],records:[],files:[],events:[],settings:{}};
  else if(p.endsWith('cx_catalog_status'))body={batches:[]};else if(p.endsWith('cx_cmt_review_snapshot'))body={records:[]};else if(p.endsWith('cx_scope_matrix'))body={};
  await r.fulfill({status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},body:JSON.stringify(body)})});
 const page=await c.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:4173/'+hash);return {page,calls,errors,c};
}
const shot=async(p,n)=>process.env.CX360_SHOTS&&p.screenshot({path:process.env.CX360_SHOTS+'/'+n+'.png',fullPage:true});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CX360_CHROME||undefined,headless:true});
 // 1. Enlace vencido de Supabase
 let t=await open(browser,'#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=');
 await t.page.getByText(/venció o ya se usó/).waitFor();
 await t.page.getByRole('button',{name:/Enviarme un enlace nuevo/}).waitFor();
 assert.equal(new URL(t.page.url()).hash,'','la dirección queda limpia');await shot(t.page,'acceso-vencido');assert.deepEqual(t.errors,[]);await t.c.close();
 // 2. Enlace privado: abrirlo no lo consume; confirmar sí
 t=await open(browser,'#cx_acceso='+token+'&tipo=recovery');
 await t.page.getByRole('heading',{name:/Recupere su acceso/}).waitFor();await t.page.waitForTimeout(500);
 assert.deepEqual(t.calls,[],'abrir el enlace no contacta al servidor');assert.equal(new URL(t.page.url()).hash,'');await shot(t.page,'acceso-confirmar');
 await t.page.locator('[data-action="access-confirm"]').click();
 // 3. Contraseña: pide el segundo factor antes de guardar
 await t.page.locator('#password-form').waitFor();await t.page.locator('#password-mfa input').waitFor();await shot(t.page,'acceso-contrasena');
 await t.page.fill('#password-form [name=password]','clave-sintetica-2030');
 const confirm=t.page.locator('#password-form [name=confirm]');if(await confirm.count())await confirm.fill('clave-sintetica-2030');
 await t.page.fill('#password-mfa [name=code]','123456');await t.page.locator('#password-form button:not([type=button])').click();
 await t.page.locator('#password-form').waitFor({state:'detached'});
 const put=t.calls.findIndex(x=>x.startsWith('PUT /auth/v1/user')),mfa=t.calls.findIndex(x=>x.includes('/factors/')&&x.includes('/verify'));
 assert.ok(mfa>=0&&put>mfa,'el segundo factor se verifica antes de cambiar la contraseña');assert.deepEqual(t.errors,[]);await t.c.close();
 // 4. Enlace privado vencido: vuelve al ingreso con explicación
 t=await open(browser,'#cx_acceso='+token+'&tipo=invite',{expired:true});
 await t.page.getByRole('heading',{name:/Active su acceso/}).waitFor();await t.page.locator('[data-action="access-confirm"]').click();
 await t.page.getByText(/venció o ya se usó/).waitFor();assert.deepEqual(t.errors,[]);await t.c.close();
 // 5. La app ya estaba abierta y la persona toca su enlace
 t=await open(browser,'');await t.page.getByRole('button',{name:'Ingresar'}).waitFor();
 await t.page.evaluate(h=>{location.hash=h},'cx_acceso='+token+'&tipo=invite');
 await t.page.getByRole('heading',{name:/Active su acceso/}).waitFor();assert.deepEqual(t.errors,[]);await t.c.close();
 await browser.close();console.log('Acceso: 5 flujos correctos.');
})().catch(e=>{console.error(e);process.exit(1)});
