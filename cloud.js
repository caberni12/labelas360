'use strict';

const LabelCloud = (() => {
  const endpoint = window.ASL_LICENSE_CONFIG.endpoint;
  const origin = new URL(endpoint).origin;
  const storagePrefix = 'aslabel360-v1cloud-ksxpzcfeyuibjiyhwpzw-';
  const listeners = new Set();
  const requests = new Map();

  function read(key, storage = 'localStorage') {
    try { return JSON.parse(window[storage].getItem(key)); }
    catch { return null; }
  }
  function write(key, value, storage = 'localStorage') {
    try {
      if (value === null) window[storage].removeItem(storagePrefix + key);
      else window[storage].setItem(storagePrefix + key, JSON.stringify(value));
    } catch {
      // El acceso funciona durante esta sesión aunque el navegador bloquee el almacenamiento.
    }
  }

  class CloudError extends Error {
    constructor(message, status = 0) {
      super(message);
      this.status = status;
    }
  }

  function readPublicKey(value) {
    const key = String(value || '').trim();
    if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return key;
    try {
      const parts = key.split('.');
      if (parts.length === 3 && JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon') return key;
    } catch {
      // Una clave con formato JWT tiene que contener el rol anon.
    }
    throw new CloudError('El servidor no entregó una configuración de acceso válida.');
  }

  const legacy = read('aslabel360-v1auth');
  const storedKey = read(storagePrefix + 'key');
  let apiKey = '';
  try {
    apiKey = readPublicKey(storedKey || (legacy?.url === origin ? legacy.key : ''));
  } catch {
    // La configuración se obtiene automáticamente al iniciar sesión.
  }

  function validSession(value) {
    return Boolean(value?.user?.id && typeof value.access_token === 'string' && typeof value.refresh_token === 'string');
  }
  const tabSession = read(storagePrefix + 'session', 'sessionStorage');
  const previous = tabSession ?? read(storagePrefix + 'session') ??
    (!storedKey && legacy?.url === origin ? read('aslabel360-v1session') : null);
  let rememberSession = !validSession(tabSession);
  let session = validSession(previous) ? previous : null;
  let recovery = read(storagePrefix + 'recovery', 'sessionStorage');
  let profile = null;
  let revision = 0;
  let refreshPromise = null;
  let configPromise = null;

  function publish() {
    for (const listener of listeners) { try { listener(profile); } catch (error) { console.error("Error de actualización de interfaz:", error); } }
  }

  function applySession(next, approved = null, remember = rememberSession) {
    const before = profile?.id;
    const sameAccount = next?.user?.id === session?.user?.id;
    session = next;
    profile = next ? approved || (sameAccount ? profile : null) : null;
    rememberSession = remember;
    write('session', remember ? next : null);
    write('session', remember ? null : next, 'sessionStorage');
    if (next && legacy?.url === origin) {
      try { localStorage.removeItem('aslabel360-v1session'); } catch {}
    }
    if (before !== profile?.id) {
      requests.clear();
      publish();
    }
  }

  async function fetchJSON(url, options = {}, signal, timeout = 30000) {
    const deadline = AbortSignal.timeout(timeout);
    const combined = signal ? AbortSignal.any([deadline, signal]) : deadline;
    let response;
    try {
      response = await fetch(url, {
        ...options, signal: combined, cache: 'no-store', redirect: 'error', credentials: 'omit'
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      if (deadline.aborted) throw new CloudError('Supabase tardó demasiado en responder. Reintenta.', 504);
      throw new CloudError('No se pudo conectar con Supabase. Revisa la conexión o prueba desde la web alojada.');
    }
    const body = response.status === 204 ? null : await response.json().catch(() => null);
    if (!response.ok) {
      const message = body?.error?.message || body?.msg || body?.message || body?.error_description ||
        'Supabase respondió con HTTP ' + response.status + '.';
      const error = new CloudError(String(message), response.status);
      error.code = body?.code || body?.error?.code || body?.error_code;
      throw error;
    }
    return body;
  }

  async function ensureConfig() { return true; }
  async function authJSON(path, body) {
    if(!path.startsWith('token?grant_type='))throw new CloudError('Utiliza el acceso con Google.');
    return fetchJSON(endpoint+'?resource=auth_token',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({grant:path.split('=')[1],...body})});
  }

  function withExpiry(next) {
    if (!validSession(next)) throw new CloudError('Supabase devolvió una sesión incompleta.');
    const expires = Number(next.expires_at) || (Math.floor(Date.now() / 1000) + (Number(next.expires_in) || 3600));
    return {...next, expires_at: expires};
  }

  async function exchange(grant, payload) {
    return withExpiry(await authJSON('token?grant_type=' + grant, payload));
  }

  async function readProfile(value) {
    const current=await fetchJSON(endpoint+'?resource=identity',{headers:{Authorization:'Bearer '+value.access_token}});
    if(current?.id!==value.user.id)throw new CloudError('Identidad no válida.',403);
    return {id:current.id,email:current.email,displayName:current.name,admin:current.admin===true,role:current.role};
  }

  async function activate(next, attempt, remember = rememberSession) {
    const approved = await readProfile(next);
    if (attempt === revision) applySession(next, approved, remember);
  }

  async function restore() {
    if (!session) return false;
    const attempt = revision;
    try {
      await ensureConfig();
      await token();
      if (attempt !== revision || !session) return false;
      await activate(session, attempt);
      return Boolean(profile);
    } catch (error) {
      if (attempt === revision && [401,403].includes(error.status)) applySession(null);
      throw error;
    }
  }

  async function password(email, password, remember = true) {
    const attempt = ++revision;
    const next = await exchange('password', {email, password});
    await activate(next, attempt, remember);
  }

  function returnURL() {
    if (!['https:', 'http:'].includes(location.protocol) || !crypto.subtle) {
      throw new CloudError('Abre la app en HTTPS o localhost para usar Google o los enlaces de correo.');
    }
    // Los alias antiguos deben volver al HTML plano, no a una carpeta eliminada.
    const path=location.pathname;
    const admin=/\/admin(?:\.html|\/index\.html|\/)?$/i.test(path);
    const base=location.origin==='https://caberni12.github.io'?'/labelas360/':(location.origin==='http://127.0.0.1:17360'?'/':null);
    if(!base)throw new CloudError('Abre la web oficial o inicia el BAT de ASLabel360.');
    return location.origin+base+(admin?'admin.html':'');
  }

  async function pkce(flow, remember) {
    const redirect = returnURL();
    const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    try {
      sessionStorage.setItem(storagePrefix + 'pkce', JSON.stringify({flow, remember, verifier, redirect}));
    } catch {
      throw new CloudError('Permite el almacenamiento de esta pestaña para completar el acceso.');
    }
    return {redirect, challenge: b64url(new Uint8Array(digest))};
  }

  async function google(remember = true) {
    await ensureConfig();
    const state = await fetchJSON(endpoint+'?resource=auth_status');
    if (state?.google !== true || state?.mode !== 'direct' || state?.version !== '1.1.9') throw new CloudError('Actualiza la función labelas360 a la versión 1.1.9 antes de ingresar.', 503);
    const {redirect, challenge} = await pkce('google', remember);
    const target = new URL(endpoint);
    target.search = new URLSearchParams({
      resource:'auth_start', redirect_to: redirect, code_challenge: challenge, format:'json'
    });
    const result=await fetchJSON(target.href);
    const destination=new URL(result?.url||'https://invalid.invalid');
    if(destination.origin!=='https://accounts.google.com'||destination.pathname!=='/o/oauth2/v2/auth')throw new CloudError('El servidor no entregó un acceso Google válido.');
    location.assign(destination.href);
  }

  async function register(name, email, password, remember = true) {
    const redirect = returnURL();
    const attempt = ++revision;
    const result = await authJSON('signup', {email, password, data: {full_name: name}}, {redirect});
    if (validSession(result)) {
      await activate(withExpiry(result), attempt, remember);
      return 'signed-in';
    }
    return 'confirm-email';
  }

  async function resend(email) {
    await authJSON('resend', {type: 'signup', email}, {redirect: returnURL()});
  }

  async function recover(email) {
    const {redirect, challenge} = await pkce('recovery', false);
    await authJSON('recover', {email, code_challenge: challenge, code_challenge_method: 's256'}, {redirect});
  }

  function clearRecovery() {
    recovery = null;
    write('recovery', null, 'sessionStorage');
  }

  function pendingRecovery() {
    return validSession(recovery) && recovery.expires_at * 1000 > Date.now();
  }

  async function changePassword(password) {
    if (!pendingRecovery()) {
      clearRecovery();
      throw new CloudError('El enlace de recuperación venció. Solicita uno nuevo.');
    }
    await authJSON('user', {password}, {method: 'PUT', token: recovery.access_token});
    const previous = recovery;
    clearRecovery();
    await revoke(previous);
  }

  function clearCallback(address) {
    for (const name of ['code', 'error', 'error_code', 'error_description']) address.searchParams.delete(name);
    address.hash = '';
    window.history.replaceState(null, '', address);
  }

  async function finishReturn() {
    const address = new URL(location.href);
    const fragment = new URLSearchParams(address.hash.slice(1));
    if (fragment.has('asl_error') || address.searchParams.has('error_description')) {
      clearCallback(address);
      sessionStorage.removeItem(storagePrefix + 'pkce');
      throw new CloudError('El acceso con Google se canceló o no se completó. Vuelve a intentarlo.');
    }
    const code = fragment.get('asl_code');
    if (!code) return null;
    const state = fragment.get('asl_state');
    const raw = sessionStorage.getItem(storagePrefix + 'pkce');
    let flow;
    try { flow = JSON.parse(raw); } catch {}
    if (!flow?.verifier || flow.flow !== 'google' || !state) { clearCallback(address); throw new CloudError('Completa el acceso en la misma pestaña donde lo iniciaste.'); }
    const attempt = ++revision;
    let next;
    try { next = await exchange('google_direct', {auth_code: code, code_verifier: flow.verifier, state, redirect_to: flow.redirect || returnURL()}); }
    catch (error) { if (error.status && error.status < 500) { clearCallback(address); sessionStorage.removeItem(storagePrefix + 'pkce'); } throw new CloudError('Retorno de Google: ' + error.message, error.status); }
    if (attempt !== revision) return null;
    // Guarda la sesión emitida antes de consultar el perfil. No concede acceso al editor.
    applySession(next, null, flow.remember !== false);
    clearCallback(address);
    sessionStorage.removeItem(storagePrefix + 'pkce');
    try { await activate(next, attempt, flow.remember !== false); }
    catch (error) { throw new CloudError('Validación de identidad: ' + error.message, error.status); }
    if (!profile) throw new CloudError('No se pudo confirmar la identidad. Pulsa Reintentar.');
    return 'signed-in';
  }

  async function token(force = false) {
    if (!session) throw new CloudError('Inicia sesión para usar Supabase.', 401);
    if (!force && session.expires_at * 1000 > Date.now() + 60000) return session.access_token;
    if (refreshPromise?.revision !== revision) {
      const expected = revision;
      const renewing = session.refresh_token;
      const result = exchange('refresh_token', {refresh_token: renewing}).then((next) => {
        if (expected !== revision) throw new CloudError('La sesión cambió. Vuelve a consultar.', 401);
        applySession(next);
        return next.access_token;
      }).catch((error) => {
        if (expected === revision && [400, 401, 403].includes(error.status)) {
          applySession(null);
          throw new CloudError('La sesión venció. Vuelve a iniciar sesión.', 401);
        }
        throw error;
      }).finally(() => {
        if (refreshPromise?.result === result) refreshPromise = null;
      });
      refreshPromise = {revision, result};
    }
    return refreshPromise.result;
  }

  async function revoke(value) {
    if(!value)return;
    await fetchJSON(endpoint+'?resource=auth_logout',{method:'POST',headers:{Authorization:'Bearer '+value.access_token}}).catch(()=>{});
  }

  async function logout() {
    const previous = session;
    revision++;
    clearRecovery();
    if (legacy?.url === origin) {
      try { localStorage.removeItem('aslabel360-v1session'); } catch {}
    }
    applySession(null);
    await revoke(previous);
  }

  async function request(resource, options = {}) {
    const {params, method = 'GET', body, signal} = options;
    const address = new URL(endpoint);
    address.search = new URLSearchParams({resource, ...params});
    if (!profile) throw new CloudError('Inicia sesión para usar Supabase.', 401);
    const owner = profile.id;
    const started = revision;
    const access = await token();
    if (started !== revision) throw new CloudError('La sesión cambió. Vuelve a consultar.', 401);
    const send = (accessToken) => fetchJSON(address, {
      method,
      headers: {'X-ASL-Device': device(), Authorization: 'Bearer ' + accessToken, ...(body ? {'Content-Type': 'application/json'} : {})},
      body: body ? JSON.stringify(body) : undefined
    }, signal);
    let response;
    try {
      response = await send(access);
    } catch (error) {
      if (error.status !== 401 || owner !== profile?.id || started !== revision || signal?.aborted) throw error;
      response = await send(await token(true));
    }
    if (owner !== profile?.id || started !== revision) throw new CloudError('La sesión cambió. Vuelve a consultar.', 401);
    return response;
  }

  async function list(resource, params = {}, cap = 50000, signal) {
    const entries = [];
    let offset = 0;
    while (entries.length < cap) {
      const limit = Math.min(1000, cap - entries.length);
      const result = await request(resource, {params: {...params, limit, offset}, signal});
      if (!Array.isArray(result?.records)) throw new CloudError('La función no devolvió una lista de registros.');
      entries.push(...result.records.slice(0, limit));
      const next = result.pagination?.next_offset;
      if (!Number.isInteger(next) || next <= offset) break;
      offset = next;
    }
    return entries;
  }

  function newUUID() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
  }

  async function createWithRetry(resource, payload) {
    const signature = JSON.stringify(payload);
    let entry = requests.get(resource);
    if (entry?.signature !== signature) {
      entry = {signature, id: newUUID()};
      requests.set(resource, entry);
    }
    try {
      const result = await request(resource, {method: 'POST', body: {...payload, request_id: entry.id}});
      if (requests.get(resource) === entry) requests.delete(resource);
      return result.record;
    } catch (error) {
      if (error.status >= 400 && error.status < 500 && requests.get(resource) === entry) requests.delete(resource);
      throw error;
    }
  }

  function device(){let d=localStorage.getItem('asl-license-v1-device');if(!/^[a-f0-9]{48}$/.test(d||'')){d=Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem('asl-license-v1-device',d);}return d;}
  async function license(action,p={}){const r=await request('license',{method:'POST',body:{...p,action,device:device()}});return r.data;}
  return {
    device, license, origin, endpoint, get key() { return apiKey; }, get user() { return profile; }, get hasSession() { return !!session; },
    password, google, register, resend, recover, changePassword, clearRecovery, finishReturn, restore, logout, token, request, list, createWithRetry,
    subscribe: (callback) => listeners.add(callback)
  };
})();
