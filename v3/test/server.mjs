// Serveur de test du widget v3 : sert le dépôt en statique (le widget est
// à la racine, ses modules ES sous /v3/), collecte les résultats de recette.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.env.ROOT || "/var/home/lechat/Projects/grist-sd-agri";
const RESULT = process.env.RESULT || "/tmp/grist-sd-v3-results.log";
const PORT = Number(process.env.PORT || 8111);
// Hôte d'écoute : 127.0.0.1 par défaut ; HOST=0.0.0.0 expose l'app sur le
// LAN (consultation de la démo depuis le réseau local, à la demande du rédacteur).
const HOST = process.env.HOST || "127.0.0.1";
let last = "";

const MIME = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml" };

http.createServer((req, res) => {
  // CORS : le pilote peut importer ces modules depuis le contexte de la page Grist.
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "POST" && req.url === "/result") {
    let body = "";
    req.on("data", (c) => body += c);
    req.on("end", () => {
      last = body;
      fs.appendFileSync(RESULT, "[" + new Date().toISOString() + "]\n" + body + "\n---\n");
      res.writeHead(200); res.end("ok");
    });
    return;
  }
  if (req.method === "GET" && req.url === "/last-result") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end(last);
    return;
  }
  let p = req.url.split("?")[0];
  const q = req.url.includes("?") ? "?" + req.url.split("?").slice(1).join("?") : "";
  // Le widget des documents de test pointe sur la racine. On REDIRIGE vers
  // l'application plutôt que de servir index.html en interne : ses chemins
  // relatifs (app.js, styles/) doivent se résoudre contre /v3/app/, sinon
  // ils atteignent les fichiers homonymes du v2 à la racine du dépôt.
  // WIDGET= sert toujours une sonde échangeable à la place (phases 0-1).
  if (p === "/" && process.env.WIDGET) p = process.env.WIDGET;
  else if (p === "/") {
    res.writeHead(302, { Location: "/v3/app/" + q, "Cache-Control": "no-store" });
    res.end();
    return;
  }
  let file = path.normalize(path.join(ROOT, decodeURIComponent(p)));
  if (file.startsWith(ROOT) && fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    file = path.join(file, "index.html");
  }
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end("introuvable : " + p);
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "text/plain", "Cache-Control": "no-store" });
  res.end(fs.readFileSync(file));
}).listen(PORT, HOST, () => console.log("serveur test v3 sur " + HOST + ":" + PORT));
