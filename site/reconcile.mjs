// Private review snapshots. No writes to schedules, tests, or formal decisions.
const fail = message => {throw Error(message)};
const str = v => typeof v==='string' && v.trim() && v.length<=5000;
const date = v => typeof v==='string' && /^\d{4}-\d\d-\d\d$/.test(v) &&
  Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0,10)===v;
const h = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const marker='cx-review-v1';
const allowed = m => m?.active && ['admin','gp','kp1'].includes(m.role);
function group(rows,key,check){
  if(!Array.isArray(rows)||!rows.length||rows.length>1000||
     !rows.every(r=>r && str(r[key]) && check(r))||
     new Set(rows.map(r=>r[key].trim())).size!==rows.length)
    fail('Hay filas incompletas, inválidas o repetidas en '+key);
}
export function validate(d){
  if(!date(d?.corte)||d.zona!=='America/Lima'||d.estado!=='PENDIENTE_SINCRONIZACION')
    fail('Seleccione un paquete de conciliación pendiente de Contingencia.');
  group(d.eventos,'clave',r=>r.proyecto==='CONTINGENCIA' && date(r.fecha)&&r.fecha<=d.corte &&
    r.estado_sync===d.estado && [r.accion,r.decision,r.referencia,r.evidencia_ref,r.siguiente_accion].every(str));
  const obs=d.eventos.flatMap(e=>e.detalle||[]);
  group(obs,'obs',r=>[r.hallazgo,r.criticidad_original,r.estado].every(str));
  group(d.controles_informe_38,'id',r=>str(r.titulo)&&str(r.evidencia)&&r.estado==='NO_VERIFICADO');
  group(d.propuesta_R01,'source_wbs',r=>['IIEE','IISS','IIMM','TIC','EM'].includes(r.specialty)&&
    str(r.description)&&date(r.proposed_start)&&date(r.proposed_finish)&&r.proposed_start<=r.proposed_finish&&
    Number.isInteger(r.days_source)&&r.days_source>0&&r.advance===null&&
    r.days_calendar===1+(Date.parse(r.proposed_finish)-Date.parse(r.proposed_start))/86400000);
  group(d.historico_02_dic?.activities,'id',r=>str(r.description)&&date(r.proposed_start)&&date(r.proposed_finish));
  group(d.fuentes,'sha256',r=>str(r.nombre)&&/^[a-f0-9]{64}$/.test(r.sha256));
  return obs;
}
function list(title,rows,line){
  return '<details><summary>'+h(title)+' ('+rows.length+')</summary><ul>'+
    rows.map(r=>'<li>'+h(line(r))+'</li>').join('')+'</ul></details>';
}
export function preview(d){
  const obs=validate(d),rows=d.propuesta_R01;
  const schedule=r=>[r.source_wbs,r.specialty,r.description,r.proposed_start+' → '+r.proposed_finish].join(' · ');
  return '<h3>Corte '+h(d.corte)+'</h3><p class="notice">Revisión documental. Las fechas son propuestas. No se modifica la línea base ni se libera ninguna prueba.</p>'+
    rows.filter(r=>r.days_source!==r.days_calendar).map(r=>'<p class="notice error">'+h(r.source_wbs)+' · Duración declarada '+r.days_source+' d. Calendario '+r.days_calendar+' d. Revisar.</p>').join('')+
    list('Actividades propuestas',rows,schedule)+
    list('Observaciones',obs,r=>[r.obs,r.criticidad_original,r.estado,r.hallazgo].join(' · '))+
    list('Controles por verificar',d.controles_informe_38,r=>r.id+' · '+r.titulo+' · '+r.evidencia+' (p. '+r.pagina+')')+
    list('Actuaciones',d.eventos,r=>[r.fecha,r.referencia,r.accion,r.decision,r.siguiente_accion,r.evidencia_ref].join(' · '))+
    list('Programación anterior',d.historico_02_dic.activities,schedule)+
    list('Fuentes',d.fuentes,r=>r.nombre);
}
function canonical(x){
  if(Array.isArray(x))return '['+x.map(canonical).join(',')+']';
  if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
  return JSON.stringify(x);
}
async function digest(s){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export async function save(db,member,d){
  if(!allowed(member))fail('Acceso reservado a coordinación.');
  validate(d);
  const mfa=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(mfa.error||mfa.data?.currentLevel!=='aal2')fail('Verifique el segundo factor antes de guardar.');
  const hash=await digest(canonical(d));
  const id=hash.slice(0,8)+'-'+hash.slice(8,12)+'-8'+hash.slice(13,16)+'-a'+hash.slice(17,20)+'-'+hash.slice(20,32);
  const payload={code:'CX-REV-'+d.corte+'-'+hash.slice(0,10),title:'Conciliación del comisionamiento · '+d.corte,revision:d.corte,format:marker,pack:d};
  async function read(){
    const r=await db.rpc('cx_snapshot');
    if(r.error||!Array.isArray(r.data?.records))fail('No se pudo verificar el registro privado.');
    const rec=r.data.records.find(x=>x.id===id);
    if(!rec)return false;
    if(rec.kind!=='document'||rec.state!=='BORRADOR'||canonical(rec.payload)!==canonical(payload))
      fail('Conflicto de versión. Se conserva el registro existente.');
    return true;
  }
  if(await read())return 'Corte idéntico ya registrado y verificado.';
  const result=await db.rpc('cx_save_record',{p_id:id,p_kind:'document',p_specialty:null,p_assigned_to:null,p_state:'BORRADOR',p_payload:payload,p_expected_version:0});
  if(result.error||!(await read()))fail('Guardado sin confirmar. Actualice la vista antes de reintentar.');
  return 'Corte guardado y verificado · '+payload.code;
}
export function panel(member,records){
  const history=records.filter(r=>r.kind==='document'&&r.payload?.format===marker).map(r=>{
    try{return '<details><summary>'+h(r.payload.code)+' · '+h(r.state)+'</summary>'+preview(r.payload.pack)+'</details>'}
    catch{return '<p>Revise el formato del corte '+h(r.payload.code)+'</p>'}
  }).join('');
  if(!allowed(member)&&!history)return '';
  return '<section class="panel"><h2>Conciliación de comisionamiento</h2>'+history+
    (allowed(member)?'<p>Seleccione el JSON privado. Revise el contenido antes de guardar un único documento en borrador. Acceso según permisos de coordinación y auditoría.</p><input type="file" id="cx-pack-file" aria-label="Paquete de conciliación" accept=".json,application/json"><div id="cx-pack-review"></div><p id="cx-pack-status" role="status"></p>':'')+'</section>';
}
export function bind(db,S,refresh){
  document.addEventListener('change',async e=>{
    const input=e.target;
    if(input.id!=='cx-pack-file')return;
    const box=document.getElementById('cx-pack-review'),status=document.getElementById('cx-pack-status');
    box.replaceChildren();status.textContent='';
    const file=input.files[0];if(!file)return;
    try{
      if(file.size>750000)fail('Paquete demasiado grande.');
      const d=JSON.parse(await file.text());
      if(!input.isConnected||file!==input.files[0])return;
      box.innerHTML=preview(d)+'<button type="button" class="btn">Guardar corte privado</button>';
      const button=box.querySelector('button');
      button.onclick=async()=>{
        if(S.busy||!input.isConnected)return;
        S.busy=true;input.disabled=button.disabled=true;
        status.textContent='Verificando el registro privado…';
        try{const result=await save(db,S.member,d);await refresh(result)}
        catch(err){status.textContent=err.message}
        finally{S.busy=false;input.disabled=button.disabled=false}
      };
    }catch(err){status.textContent=err instanceof SyntaxError?'Archivo JSON inválido.':err.message}
  });
}
