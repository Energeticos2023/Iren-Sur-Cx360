'use strict';
const fold=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
// El resultado técnico y el estado del flujo son ejes independientes.
function remediationCounts(issues=[]){
 const out={total:0,subsanada:0,parcial:0,noSubsanada:0,porVerificar:0,cierreOficial:0,internas:0};
 const seen=new Set();
 for(const i of issues){
  const key=i.id==null?i:String(i.id).trim();if(seen.has(key))continue;seen.add(key);out.total++;
  const r=fold(i.result),s=fold(i.status||i.state);
  if(!/^\d+$/.test(String(i.id||'')))out.internas++;
  if(/^(cerrado|cerrada|closed)$/.test(s))out.cierreOficial++;
  if(/^(no subsanad[ao]|sin subsanar)/.test(r))out.noSubsanada++;
  else if(/parcial/.test(r))out.parcial++;
  else if(/^subsanad[ao]$/.test(r))out.subsanada++;
  else out.porVerificar++;
 }
 return out;
}
module.exports={remediationCounts};
