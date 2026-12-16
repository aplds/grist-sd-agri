// Transports de données v3 : le widget Grist en production, une fixture
// locale en mode démo (recette de l'interface, aperçu du guide).
//
// Les deux transports exposent la même interface : list, create, update.
// Le mode démo n'écrit que dans la mémoire de la page : rien ne touche
// un document Grist, et les colonnes dérivées y sont précalculées.

import { roleActif } from "./roles.js";
import { isoLocale } from "./ui.js";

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

  // Transport brut du bootstrap (get/post/patch/del) : l'initialisation
  // depuis l'interface utilise les mêmes routes que la page dédiée
  // widget-init.html (le bouton « Initialiser l'établissement » passe
  // l'instance entière au bootstrap, qui parle en chemins d'API).
  async get(p) { return this._json(await fetch(this._url(p))); }
  async post(p, body) {
    return this._json(await fetch(this._url(p), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
  }
  async patch(p, body) {
    return this._json(await fetch(this._url(p), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }));
  }
  async del(p, body) {
    return this._json(await fetch(this._url(p), {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }));
  }

  // Suppression d'une ligne, au mieux-effort : l'API de Grist n'expose
  // aucune route DELETE dans certaines versions (constat 1.7.22). Renvoie
  // true si la ligne a réellement été supprimée, false sinon (l'appelant
  // garde alors la ligne comme coquille vide, masquée par l'interface).
  async supprime(table, id) {
    try {
      const res = await fetch(this._url("/tables/" + table + "/records/" + id), {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  // ---- Pièces jointes (API attachments, éprouvée sur 1.7.22 et sur
  // grist.numerique.gouv.fr via le PoC grist-file-manager) ----

  // Envoie un fichier au document ; renvoie l'identifiant de la pièce,
  // à écrire dans une cellule de colonne Attachments au format ["L", id].
  async envoieFichier(fichier) {
    const fd = new FormData();
    fd.append("upload", fichier, fichier.name);
    // Piège anti-CSRF : sans cet en-tête, Grist répond 401 même avec jeton.
    const j = await this._json(await fetch(this._url("/attachments"), {
      method: "POST",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      body: fd,
    }));
    return Array.isArray(j) ? j[0] : null;
  }

  // Adresse de téléchargement directe (lien href, jeton inclus).
  urlFichier(idPiece) {
    return this._url("/attachments/" + idPiece + "/download");
  }

  // Retrait définitif de toutes les pièces qu'aucune cellule ne référence
  // (document entier). C'est la seule suppression exposée par Grist.
  async retirerOrphelins() {
    const res = await fetch(this._url("/attachments/removeUnused"), {
      method: "POST",
      headers: { "X-Requested-With": "XMLHttpRequest" },
    });
    if (res.status === 403 || res.status === 404) {
      throw new Error("cette version de Grist ne permet pas le retrait des pièces orphelines (HTTP " + res.status + ")");
    }
    await this._json(res);
  }
}

export class ApiDemo {
  constructor(donnees) {
    this.donnees = donnees;
    this.pret = true;
    this._seq = {};
    this._fichiers = new Map(); // id simulé -> { nom, blob }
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
    // Démo : pas de document Grist, l'auteur d'un message est le rôle
    // actif et l'horodatage est ramené à l'heure locale (en production,
    // c'est le document qui inscrit le compte réel à l'écriture, via la
    // formule déclenchée de la colonne Auteur).
    if (table === "Messages") {
      fields = { ...fields };
      if (!fields.Auteur) fields.Auteur = roleActif().libelle;
      if (typeof fields.Date === "string") fields.Date = isoLocale(new Date(fields.Date));
    }
    t.push({ id, fields: { ...fields } });
    return id;
  }

  async update(table, id, fields) {
    const r = this._table(table).find((x) => x.id === id);
    if (r) Object.assign(r.fields, fields);
  }

  async supprime(table, id) {
    const t = this._table(table);
    const i = t.findIndex((x) => x.id === id);
    if (i >= 0) t.splice(i, 1);
    return true;
  }

  // Démo : le fichier vit en mémoire dans la page (aucun document Grist).
  async envoieFichier(fichier) {
    const id = (this._seq.fichiers = (this._seq.fichiers || 1000) + 1);
    this._fichiers.set(id, { nom: fichier.name, blob: fichier });
    return id;
  }

  urlFichier(idPiece) {
    const f = this._fichiers.get(idPiece);
    return f ? URL.createObjectURL(f.blob) : null;
  }

  // Démo : retire du magasin les fichiers qu'aucune ligne ne référence.
  async retirerOrphelins() {
    const utilises = new Set();
    for (const p of this._table("Pieces")) {
      for (const id of p.fields.Fichier || []) if (typeof id === "number") utilises.add(id);
    }
    for (const id of [...this._fichiers.keys()]) if (!utilises.has(id)) this._fichiers.delete(id);
  }
}
