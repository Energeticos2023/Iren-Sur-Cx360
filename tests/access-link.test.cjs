const test=require('node:test'),assert=require('node:assert/strict');
const al=require('../site/access-link.cjs');
test('Un enlace vencido se explica y ofrece salida',()=>{
 const r=al.read('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=');
 assert.equal(r.error.code,'otp_expired');assert.match(al.problem(r.error).title,/venció o ya se usó/);
});
test('Los enlaces normales de Supabase conservan su tipo',()=>{
 assert.deepEqual(al.read('#access_token=x&type=recovery'),{type:'recovery',token:null,error:null});
 assert.deepEqual(al.read(''),{type:null,token:null,error:null});
});
test('El enlace privado lleva el código tras # y se vuelve a leer igual',()=>{
 const token='a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c';
 const link=al.privateLink('https://x.supabase.co/auth/v1/verify?token='+token+'&type=invite&redirect_to=https://sitio/',' https://sitio/app/?a=1#b'.trim());
 assert.equal(link,'https://sitio/app/#cx_acceso='+token+'&tipo=invite');
 assert.equal(new URL(link).search,'','nada del código viaja al servidor');
 assert.deepEqual(al.read(new URL(link).hash),{type:'invite',token,error:null});
 assert.match(al.inviteMessage('Persona',link,'invite'),/Activar mi acceso/);
});
test('Rechaza tipos y códigos no reconocidos',()=>{
 assert.throws(()=>al.privateLink('https://x/verify?token=abc&type=email_change','https://sitio/'));
 assert.equal(al.read('#cx_acceso=<script>&tipo=invite').error.code,'bad_link');
 assert.equal(al.read('#cx_acceso=a1b2c3d4e5f60718293a&tipo=magiclink').error.code,'bad_link');
});
test('Los mensajes del servidor se muestran en español',()=>{
 assert.match(al.explain('AAL2 session is required to update email or password when MFA is enabled.'),/segundo factor/);
 assert.match(al.explain('New password should be different from the old password.'),/distinta/);
 assert.equal(al.explain('otro mensaje'),null);
});
