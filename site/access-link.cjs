'use strict';
// CX360 – enlaces de acceso. Funciones puras, sin red ni DOM.
// El enlace privado lleva su código después de «#»: el navegador no lo envía a ningún servidor y las vistas previas
// de WhatsApp, Outlook o Teams no pueden gastarlo. El acceso se confirma solo cuando la persona toca el botón.
const TYPES = ['invite', 'recovery'];
function read(hash) {
  const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  if (p.get('error') || p.get('error_code')) return {type: null, token: null, error: {code: p.get('error_code') || p.get('error'), description: p.get('error_description') || ''}};
  const token = p.get('cx_acceso');
  if (token) return /^[A-Za-z0-9_-]{16,200}$/.test(token) && TYPES.includes(p.get('tipo'))
    ? {type: p.get('tipo'), token, error: null}
    : {type: null, token: null, error: {code: 'bad_link', description: ''}};
  return {type: p.get('type'), token: null, error: null};
}
function problem(error) {
  const code = String(error?.code || '') + ' ' + String(error?.description || '');
  if (/expired|otp|invalid or has/i.test(code)) return {title: 'Este enlace ya venció o ya se usó.', detail: 'Cada enlace sirve una sola vez. Si ya creó su contraseña, ingrese aquí con su correo. Si no, pida un enlace nuevo.'};
  if (/bad_link/.test(code)) return {title: 'El enlace está incompleto.', detail: 'Ábralo de nuevo desde el mensaje original o pida uno nuevo.'};
  return {title: 'No se pudo validar el enlace.', detail: 'Pida un enlace nuevo o ingrese con su correo y contraseña.'};
}
// Convierte el enlace del servidor de autenticación en el enlace privado de CX360.
function privateLink(actionLink, base) {
  const u = new URL(actionLink), token = u.searchParams.get('token'), type = u.searchParams.get('type');
  if (!token || !TYPES.includes(type)) throw Error('El servidor devolvió un enlace no reconocido');
  return base.replace(/[#?].*$/, '') + '#cx_acceso=' + encodeURIComponent(token) + '&tipo=' + type;
}
function inviteMessage(name, link, kind) {
  return `${name}: este es su acceso personal a CX360, la aplicación de comisionamiento del Hospital de Contingencia IREN Sur.\n\n1. Abra el enlace.\n2. Toque «${kind === 'recovery' ? 'Continuar' : 'Activar mi acceso'}».\n3. Cree su contraseña, de 12 caracteres o más.\n\n${link}\n\nEl enlace es solo para usted, sirve una vez y vence. Por favor, no lo reenvíe.`;
}
const EXPLAIN = [
  [/AAL2 session is required/i, 'Falta el código del segundo factor. Escríbalo junto con la contraseña nueva.'],
  [/should be different from the old/i, 'La contraseña nueva debe ser distinta de la anterior.'],
  [/Password should be at least|weak.?password/i, 'La contraseña es muy corta o fácil de adivinar. Use 12 caracteres o más.'],
  [/Invalid TOTP code|mfa_verification_failed/i, 'El código del segundo factor no es correcto o ya cambió. Escriba el que muestra ahora su aplicación.'],
  [/For security purposes, you can only request this after (\d+)/i, 'Espere un minuto antes de pedir otro enlace.'],
  [/email rate limit|over_email_send_rate_limit/i, 'Se alcanzó el límite de correos por hora. Pida al coordinador un enlace personal.'],
  [/link is invalid or has expired|otp_expired|token has expired/i, 'Este enlace ya venció o ya se usó. Pida uno nuevo.'],
  [/Failed to fetch|NetworkError|Load failed/i, 'No hay conexión con el servicio. Revise su internet e inténtelo de nuevo.'],
];
function explain(message) { return EXPLAIN.find(([re]) => re.test(String(message || '')))?.[1] || null; }
module.exports = {read, problem, privateLink, inviteMessage, explain};
