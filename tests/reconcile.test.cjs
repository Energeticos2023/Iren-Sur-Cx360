const test=require('node:test'),assert=require('node:assert/strict');
const sample=()=>({
 corte:'2025-01-01',zona:'America/Lima',estado:'PENDIENTE_SINCRONIZACION',
 eventos:[{clave:'a',proyecto:'CONTINGENCIA',fecha:'2025-01-01',estado_sync:'PENDIENTE_SINCRONIZACION',accion:'A',decision:'D',referencia:'R',evidencia_ref:'F',siguiente_accion:'S',detalle:[{obs:'X',hallazgo:'<img>',criticidad_original:'A',estado:'B'}]}],
 controles_informe_38:[{id:'T',titulo:'Test',evidencia:'F',estado:'NO_VERIFICADO'}],
 propuesta_R01:[{source_wbs:'X',specialty:'EM',description:'Test',proposed_start:'2025-01-01',proposed_finish:'2025-01-02',days_calendar:2,days_source:1,advance:null}],
 historico_02_dic:{activities:[{id:'x',description:'Test',proposed_start:'2025-01-01',proposed_finish:'2025-01-01'}]},
 fuentes:[{nombre:'test',sha256:'a'.repeat(64)}]
});
test('review validates scope, keys, dates and escapes content',async()=>{
 const {preview}=await import('../site/reconcile.mjs');
 assert.match(preview(sample()),/&lt;img&gt;/);
 assert.match(preview(sample()),/Duración declarada/);
 for(const change of [d=>d.eventos[0].proyecto='OTHER',d=>d.eventos.push(d.eventos[0]),d=>d.propuesta_R01[0].advance=1,d=>d.corte='2025-02-31']){
  const d=sample();change(d);assert.throws(()=>preview(d));
 }
});
test('session, private draft, duplicate, conflict and readback',async()=>{
 const {save}=await import('../site/reconcile.mjs');
 const member={active:true,role:'admin'};let rows=[],calls=0,level='aal1';
 const db={auth:{mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:level}})}},rpc:async(name,p)=>{
 if(name==='cx_snapshot')return {data:{records:rows}};
 assert.equal(name,'cx_save_record');assert.equal(p.p_kind,'document');assert.equal(p.p_state,'BORRADOR');assert.equal(p.p_expected_version,0);
 calls++;rows.push({kind:p.p_kind,state:p.p_state,payload:p.p_payload,id:p.p_id});return {};
 }};
 await assert.rejects(save(db,member,sample()),/factor/);level='aal2';
 await assert.rejects(save(db,{active:true,role:'auditor'},sample()),/reservado/);
 await save(db,member,sample());assert.match(await save(db,member,sample()),/idéntico/);
 rows[0].state='ACEPTADO';await assert.rejects(save(db,member,sample()),/Conflicto/);assert.equal(calls,1);
 db.rpc=async()=>({data:{records:[]}});await assert.rejects(save(db,member,sample()),/sin confirmar/);
});
