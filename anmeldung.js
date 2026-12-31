// Ein Code für alle Apps: Stände auf dem Server speichern (VERTRAG.md, „Ein Code für alle Apps“).
// Liegt unverändert in jeder App, die online speichert. Kein Konto: Aus dem Code entstehen auf dem Gerät Dateiname und
// Schlüssel, zum Server gehen nur unlesbare Daten (Server: colab-knowledge-graph/learning-app/server/lernstand.mjs).
(() => {
  const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', MERK = 'hb:code';
  const server = () => window.HB_SERVER || 'https://insel.tsoo.de/api/lernstand';
  const lies = t => { const c = String(t ?? '').toUpperCase().replace(/[\s-]/g, ''); return c.length === 16 && [...c].every(x => ABC.includes(x)) ? c : ''; };
  const sha = async t => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  const durch = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
  const kennung = async (app, c) => [...await sha(`hb-${app}-id:${c}`)].map(b => b.toString(16).padStart(2, '0')).join('');
  const schluessel = async (app, c) => crypto.subtle.importKey('raw', await sha(`hb-${app}-key:${c}`), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function hole(pfad, o = {}) {
    const a = new AbortController(), t = setTimeout(() => a.abort(), 20000);
    try { return await fetch(server() + '/' + pfad, { ...o, signal:a.signal, credentials:'omit', referrerPolicy:'no-referrer' }); } finally { clearTimeout(t); }
  }
  async function auf(app, c, u) {
    const b = new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv:u.slice(1, 13) }, await schluessel(app, c), u.slice(13)));
    return JSON.parse(new TextDecoder().decode(u[0] ? await durch(b, new DecompressionStream('gzip')) : b));
  }
  async function zu(app, c, daten) {
    const b = await durch(new TextEncoder().encode(JSON.stringify(daten)), new CompressionStream('gzip')), iv = crypto.getRandomValues(new Uint8Array(12));
    const x = new Uint8Array(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, await schluessel(app, c), b)), aus = new Uint8Array(13 + x.length);
    aus[0] = 1; aus.set(iv, 1); aus.set(x, 13); return aus;
  }
  window.hbAnmeldung = {
    lies, zeige:c => c.match(/.{4}/g).join('-'),
    neu:() => [...crypto.getRandomValues(new Uint8Array(16))].map(b => ABC[b & 31]).join(''),
    code() { try { return lies(localStorage.getItem(MERK)); } catch { return ''; } },
    // '' heißt abgemeldet, und zwar in allen Apps
    setze(c) { try { localStorage.setItem(MERK, lies(c)); } catch {} },
    // Stand holen, mit dem eigenen zusammenführen (zusammen(fremd) -> neuer Stand), zurückschreiben
    async gleiche(app, zusammen) {
      const c = this.code(); if (!c) return false;
      const id = await kennung(app, c);
      for (let i = 0; i < 4; i++) {
        const g = await hole(id); if (!g.ok && g.status !== 404) throw Error('http ' + g.status);
        const fremd = g.ok ? await auf(app, c, new Uint8Array(await g.arrayBuffer())) : null;
        const stand = zusammen(fremd);
        if (fremd && JSON.stringify(fremd) === JSON.stringify(stand)) return true;
        const p = await hole(id, { method:'PUT', headers:{ 'x-version':g.ok ? g.headers.get('x-version') : 'new' }, body:await zu(app, c, stand) });
        if (p.ok) return true;
        if (p.status !== 409) throw Error('http ' + p.status);
      }
      throw Error('belegt');
    },
  };
})();
