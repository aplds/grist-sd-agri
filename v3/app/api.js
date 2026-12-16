// Transports de données v3 : le widget Grist en production, une fixture
// locale en mode démo (recette de l'interface, aperçu du guide).
//
// Les deux transports exposent la même interface : list, create, update.
// Le mode démo n'écrit que dans la mémoire de la page : rien ne touche
// un document Grist, et les colonnes dérivées y sont précalculées.

export class ApiGrist {
  constructor() {
    this.pret = false;
  }

  async boot() {
    await globalThis.grist.ready();
    const tok = await globalThis.grist.getAccessToken({ readOnly: false });
    if (!tok || !tok.token) throw new Error("token d'accès absent (niveau Full access requis)");
    this.base = tok.baseUrl.replace("0.0.0.0", location.hostname);
    this.token = tok.token;
    this.pret = true;
  }

  _url(p) {
    return this.base + p + (p.includes("?") ? "&" : "?") + "auth=" + encodeURIComponent(this.token);
  }

  async _json(res) {
    const t = await res.text();
    if (!res.ok) throw new Error("HTTP " + res.status + " : " + t.slice(0, 300));
    try { return JSON.parse(t); } catch { return t; }
  }

  async list(table) {
    const j = await this._json(await fetch(this._url("/tables/" + table + "/records")));
    return (j.records || []).map((r) => ({ id: r.id, fields: r.fields || {} }));
  }

  async create(table, fields) {
    const j = await this._json(await fetch(this._url("/tables/" + table + "/records"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: [{ fields }] }),
    }));
    return (j.records && j.records[0] && j.records[0].id) || null;
  }

  async update(table, id, fields) {
    await this._json(await fetch(this._url("/tables/" + table + "/records"), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ records: [{ id, fields }] }),
    }));
  }
}

export class ApiDemo {
  constructor(donnees) {
    this.donnees = donnees;
    this.pret = true;
    this._seq = {};
  }

  async boot() {}

  _table(t) {
    if (!this.donnees[t]) this.donnees[t] = [];
    return this.donnees[t];
  }

  async list(table) {
    return JSON.parse(JSON.stringify(this._table(table)));
  }

  async create(table, fields) {
    const t = this._table(table);
    const max = t.reduce((m, r) => Math.max(m, r.id), 0);
    const id = max + 1;
    t.push({ id, fields: { ...fields } });
    return id;
  }

  async update(table, id, fields) {
    const r = this._table(table).find((x) => x.id === id);
    if (r) Object.assign(r.fields, fields);
  }
}
