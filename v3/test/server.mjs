// Serveur de test du widget v3 : sert le dépôt en statique (le widget est
// à la racine, ses modules ES sous /v3/), collecte les résultats de recette.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.env.ROOT || "/var/home/lechat/Projects/grist-sd-agri";
const RESULT = process.env.RESULT || "/tmp/grist-sd-v3-results.log";
const PORT = Number(process.env.PORT || 8111);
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
  if (p === "/") {
    // Le widget servi à la racine est échangeable (sondes, recette) sans toucher
    // au document Grist : l'URL du widget y pointe en effet sur "/".
    const probe = "/var/home/lechat/tmp-p1/root-widget.html";
    p = fs.existsSync(probe) ? "/__root__" : "/v3/widget-init.html";
    if (p === "/__root__") {
      res.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-store" });
      res.end(fs.readFileSync(probe));
      return;
    }
  }
  const file = path.normalize(path.join(ROOT, decodeURIComponent(p)));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404); res.end("introuvable : " + p);
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "text/plain", "Cache-Control": "no-store" });
  res.end(fs.readFileSync(file));
}).listen(PORT, "127.0.0.1", () => console.log("serveur test v3 sur " + PORT));
