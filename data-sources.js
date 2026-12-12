'use strict';

const LabelSources = (() => {
  const maxRows = 50000;
  const maxBytes = 30 * 1024 * 1024;
  const sqliteAsset = new URL('vendor/sql-asm.js?v=113', document.currentScript.src);
  let sqliteReady;

  function recordsFromJSON(text) {
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw Error('El origen no contiene JSON válido.');
    }
    if (Array.isArray(payload)) return payload;
    for (const field of ['data', 'records', 'rows']) {
      if (Array.isArray(payload?.[field])) return payload[field];
    }
    throw Error('El JSON debe contener una lista de registros.');
  }

  function initSQLite() {
    if (!sqliteReady) {
      sqliteReady = new Promise((resolve, reject) => {
        if (globalThis.initSqlJs) return resolve(globalThis.initSqlJs({useOldExtensionFunctions: false}));
        const script = document.createElement('script');
        script.src = sqliteAsset.href;
        script.onload = () => resolve(globalThis.initSqlJs({useOldExtensionFunctions: false}));
        script.onerror = () => {
          script.remove();
          reject(Error('No se pudo cargar el lector SQLite. Extrae el ZIP completo.'));
        };
        document.head.append(script);
      }).catch(error => {
        sqliteReady = null;
        throw error;
      });
    }
    return sqliteReady;
  }

  async function openSQLite(file) {
    if (await file.slice(0, 16).text() !== 'SQLite format 3\0') {
      throw Error('El archivo no es una base SQLite 3 válida.');
    }
    const SQL = await initSQLite();
    const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
    try {
      db.run('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF;');
      const catalog = db.exec(`SELECT name FROM pragma_table_list
        WHERE schema = 'main' AND type IN ('table', 'view') AND name NOT GLOB 'sqlite_*'
        ORDER BY name COLLATE NOCASE`);
      const names = (catalog[0]?.values ?? []).map(([name]) => name);
      if (!names.length) throw Error('La base SQLite no tiene tablas o vistas para cargar.');
      return {
        type: 'SQLite', selector: 'Tabla o vista', names,
        read(index) {
          const name = '"' + names[index].replaceAll('"', '""') + '"';
          const statement = db.prepare(`SELECT * FROM main.${name} LIMIT ${maxRows + 1}`);
          try {
            const columns = statement.getColumnNames();
            const rows = [];
            while (statement.step()) {
              const values = statement.get(null, {useBigInt: true});
              const entries = columns.map((column, i) => {
                const value = values[i];
                return [column, typeof value === 'bigint' ? String(value) : value instanceof Uint8Array ? '' : value];
              });
              rows.push(Object.fromEntries(entries));
            }
            return rows;
          } finally {
            statement.free();
          }
        },
        close: () => db.close()
      };
    } catch (error) {
      db.close();
      throw error;
    }
  }

  async function local(file) {
    if (file.size > maxBytes) throw Error('El archivo supera el máximo de 30 MB.');
    const extension = file.name.split('.').pop().toLowerCase();
    if (['sqlite', 'sqlite3', 'db', 'db3'].includes(extension)) return openSQLite(file);
    if (extension === 'xlsx') {
      const sheets = await readXlsx(file);
      return {type: 'Excel', selector: 'Hoja', names: sheets.map(sheet => sheet.name), read: index => sheets[index].rows};
    }
    if (!['csv', 'tsv', 'json'].includes(extension)) throw Error('Formato de archivo incompatible.');
    const text = await file.text();
    const rows = extension === 'json' ? recordsFromJSON(text) :
      LabelCore.records(LabelCore.csv(text, extension === 'tsv' ? '\t' : undefined));
    return {type: extension.toUpperCase(), names: [], read: () => rows};
  }

  function sourceURL(address) {
    let url;
    try {
      url = new URL(address);
    } catch {
      throw Error('Ingresa una URL de origen válida.');
    }
    const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !local) throw Error('Usa HTTPS para una base en línea.');
    if (url.username || url.password) throw Error('Escribe las credenciales en el campo de acceso correspondiente.');
    return url;
  }

  async function onlineText(url, headers, signal, authenticated = false) {
    const deadline = AbortSignal.timeout(30000);
    const combinedSignal = AbortSignal.any([signal, deadline]);
    try {
      const response = await fetch(url, {
        headers, signal: combinedSignal, credentials: 'omit', cache: 'no-store',
        redirect: authenticated ? 'error' : 'follow'
      });
      if (!response.ok) throw Error('La fuente respondió con HTTP ' + response.status + '.');
      if (Number(response.headers.get('Content-Length')) > maxBytes) throw Error('La respuesta supera 30 MB.');
      if (!response.body) return '';
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const chunks = [];
      let bytes = 0;
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > maxBytes) {
          await reader.cancel();
          throw Error('La respuesta supera 30 MB.');
        }
        chunks.push(decoder.decode(value, {stream: true}));
      }
      chunks.push(decoder.decode());
      return chunks.join('');
    } catch (error) {
      if (deadline.aborted) throw Error('La fuente tardó demasiado en responder.');
      if (error instanceof TypeError) throw Error('No se pudo consultar la URL. Revisa la conexión y los permisos CORS.');
      throw error;
    }
  }

  async function online({type, url, token, table, publicKey}, signal) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (type === 'supabase') {
      const endpoint = new URL('/rest/v1/' + encodeURIComponent(table), url.origin);
      headers.apikey = publicKey;
      endpoint.searchParams.set('select', '*');
      const rows = [];
      while (rows.length <= maxRows) {
        const limit = Math.min(1000, maxRows + 1 - rows.length);
        endpoint.searchParams.set('limit', String(limit));
        endpoint.searchParams.set('offset', String(rows.length));
        const batch = recordsFromJSON(await onlineText(endpoint, headers, signal, true));
        rows.push(...batch.slice(0, limit));
        if (batch.length < limit) break;
      }
      return rows;
    }
    const text = await onlineText(url, headers, signal, Boolean(token));
    return type === 'csv' ? LabelCore.records(LabelCore.csv(text)) : recordsFromJSON(text);
  }

  return {maxRows, local, sourceURL, online};
})();
