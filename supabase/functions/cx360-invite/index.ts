import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.119.0';

const origins:Record<string,string>={
 'https://iren-sur-cx360.energ-ticos-7536.chatgpt.site':'https://iren-sur-cx360.energ-ticos-7536.chatgpt.site/',
 'https://energeticos2023.github.io':'https://energeticos2023.github.io/Iren-Sur-Cx360/'
};
const baseHeaders:Record<string,string>={
 'Access-Control-Allow-Headers':'authorization,apikey,content-type',
 'Access-Control-Allow-Methods':'POST,OPTIONS',
 'Content-Type':'application/json',
 'Cache-Control':'no-store, private, max-age=0',
 'Pragma':'no-cache',
 'Referrer-Policy':'no-referrer',
 'Vary':'Origin'
};
type Role='especialista_anin'|'especialista_supervision'|'auditor';
Deno.serve(async(req:Request)=>{
 const requestOrigin=req.headers.get('origin')||'';
 const origin=Object.hasOwn(origins,requestOrigin)?requestOrigin:'';
 const site=origins[origin]||'';
 const headers={...baseHeaders,...(origin?{'Access-Control-Allow-Origin':origin}:{})};
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{code:'METHOD_NOT_ALLOWED',error:'Método no permitido'});
 if(!origin)return reply(403,{code:'ORIGIN_DENIED',error:'Origen no autorizado'});
 const token=req.headers.get('authorization')?.replace(/^Bearer /,'');
 if(!token)return reply(401,{code:'LOGIN_REQUIRED',error:'Sesión requerida'});
 const url=Deno.env.get('SUPABASE_URL')||'';
 const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
 if(!url||!serviceKey)return reply(503,{code:'CONFIG_MISSING',error:'Servicio de invitaciones no configurado'});
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:userError}=await db.auth.getUser(token);
 if(userError||!user)return reply(401,{code:'IDENTITY_FAILED',error:'Identidad no verificada'});
 const {data:member,error:memberError}=await db.from('cx_members').select('user_id,role,active').eq('user_id',user.id).maybeSingle();
 if(memberError||!member?.active||member.role!=='admin')return reply(403,{code:'ADMIN_REQUIRED',error:'Administrador autorizado requerido'});
 let claims:Record<string,unknown>;
 try{claims=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')))}
 catch{return reply(401,{code:'BAD_SESSION',error:'Sesión inválida'})}
 if(claims.aal!=='aal2')return reply(403,{code:'MFA_REQUIRED',error:'Primero verifique el MFA en esta sesión'});
 let p:Record<string,unknown>;
 try{p=await req.json()}catch{return reply(400,{code:'BAD_JSON',error:'Solicitud inválida'})}
 const email=String(p.email||'').trim().toLowerCase();
 const mode=p.mode==='manual'?'manual':'email';
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!p.confirm_nominal)return reply(400,{code:'INVALID_NOMINAL',error:'Correo y confirmación nominal requeridos'});
 if(mode==='email'&&p.confirm_email_send!==true)return reply(400,{code:'SEND_NOT_CONFIRMED',error:'Confirme el envío por correo'});
 if(mode==='manual'&&p.confirm_manual_send!==true)return reply(400,{code:'PRIVATE_SEND_NOT_CONFIRMED',error:'Confirme la entrega privada del enlace personal'});
 const {data:roster,error:rosterError}=await db.from('cx_pilot_roster').select('email,full_name,organization,role,specialty').eq('email',email).maybeSingle();
 if(rosterError)return reply(503,{code:'ROSTER_UNAVAILABLE',error:'Nómina no disponible'});
 if(!roster)return reply(403,{code:'NOT_IN_ROSTER',error:'El destinatario no figura en la nómina autorizada de CX360'});
 const name=String(p.full_name||'').trim();
 const organization=String(p.organization||'');
 const role=String(p.role||'') as Role;
 const specialty=String(p.specialty||'')||null;
 if(name!==roster.full_name||organization!==roster.organization||role!==roster.role||specialty!==roster.specialty){
  return reply(409,{code:'ROSTER_MISMATCH',error:'Los datos no coinciden con la nómina controlada. Actualice CX360'});
 }
 const {data:prior,error:priorError}=await db.from('cx_members').select('user_id,active,full_name,role,organization,specialty').eq('email',email).maybeSingle();
 if(priorError)return reply(503,{code:'MEMBER_LOOKUP_FAILED',error:'No fue posible verificar duplicados'});
 if(prior&&(!prior.active||prior.full_name!==name||prior.role!==role||prior.organization!==organization||prior.specialty!==specialty)){
  return reply(409,{code:'ACCOUNT_REVIEW_REQUIRED',error:'Existe una membresía que requiere revisión del administrador. No se modificó'});
 }
 if(mode==='email'){
  if(prior)return reply(409,{code:'ALREADY_REGISTERED',error:'La cuenta ya fue creada. Para reenviar acceso, use la opción «Generar enlace privado»'});
  const invited=await db.auth.admin.inviteUserByEmail(email,{redirectTo:site});
  if(invited.error||!invited.data?.user){
   const e=invited.error;
   const errorCode=String(e?.code||'');
   if(e?.status===429||errorCode==='over_email_send_rate_limit'){
    return reply(429,{code:'EMAIL_RATE_LIMIT',error:'Se agotó el límite de correo de Supabase. Use «Generar enlace privado» o configure SMTP propio. No se creó esta membresía'});
   }
   if(errorCode.includes('unauthorized')||String(e?.message||'').toLowerCase().includes('not authorized')){
    return reply(503,{code:'SMTP_NOT_CONFIGURED',error:'Supabase no permite enviar a este destinatario sin un servicio SMTP autorizado. Use «Generar enlace privado»'});
   }
   return reply(502,{code:'EMAIL_PROVIDER_ERROR',error:'El proveedor de autenticación rechazó el envío. Use «Generar enlace privado» o revise SMTP'});
  }
  const ins=await db.from('cx_members').insert({user_id:invited.data.user.id,email,full_name:name,role,specialty,organization,active:true});
  if(ins.error)return reply(500,{code:'PARTIAL_INVITATION',error:'Cuenta creada, pero la membresía no se completó. No repita el envío; solicite conciliación'});
  return reply(200,{success:true,mode:'email',email,status:'EMAIL_SUBMITTED',message:'Solicitud de correo aceptada por Supabase. Confirme recepción con el destinatario'});
 }
 const kind=prior?'recovery':'invite';
 const generated=await db.auth.admin.generateLink({type:kind,email,options:{redirectTo:site}});
 if(generated.error||!generated.data?.user||!generated.data.properties?.action_link){
  return reply(502,{code:'LINK_GENERATION_FAILED',error:'No fue posible crear el enlace personal; no se modificaron permisos'});
 }
 const actionLink=generated.data.properties.action_link;
 let parsed:URL;
 try{parsed=new URL(actionLink)}catch{return reply(500,{code:'LINK_INVALID',error:'El proveedor devolvió un enlace no válido'})}
 if(parsed.protocol!=='https:'||parsed.host!==new URL(url).host||parsed.pathname!=='/auth/v1/verify'){
  return reply(500,{code:'LINK_ORIGIN_INVALID',error:'El enlace no pertenece al servidor de autenticación autorizado'});
 }
 if(prior&&generated.data.user.id!==prior.user_id)return reply(409,{code:'MEMBER_ID_MISMATCH',error:'Identidad discordante; no se entregó enlace'});
 if(!prior){
  const ins=await db.from('cx_members').insert({user_id:generated.data.user.id,email,full_name:name,role,specialty,organization,active:true});
  if(ins.error)return reply(500,{code:'LINK_PARTIAL',error:'La cuenta quedó pendiente de conciliación. No se entregó el enlace'});
 }
 return reply(200,{success:true,mode:'manual',email,full_name:name,action_link:actionLink,kind,status:'LINK_READY',message:'Enlace personal creado. Todavía no fue enviado; entréguelo solo al destinatario autorizado'});
});
