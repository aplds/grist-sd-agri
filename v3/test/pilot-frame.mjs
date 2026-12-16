// Pilote d'évaluation en contexte iframe : ouvre une page Grist (session
// authentifiée), attend le contexte d'exécution du widget (origine ORIGINE)
// et y évalue l'expression. Sert au smoke test du widget embarqué, que le
// pilote classique ne peut pas atteindre (iframe cross-origin).
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";

const [,, pageUrl, exprFile] = process.argv;
if (!pageUrl || !exprFile) { console.log("usage : node pilot-frame.mjs <url-page> <fichier-expr>"); process.exit(1); }
const expr = fs.readFileSync(exprFile, "utf8");
const ORIGINE = process.env.ORIGINE || "http://127.0.0.1:8111";

const watchdog = setTimeout(() => { console.log("WATCHDOG_TIMEOUT"); process.exit(1); }, 280000);
const res = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(pageUrl), { method: "PUT" });
const tab = await res.json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let mid = 0; const pending = new Map();
const contexts = new Map();
function send(method, params = {}) { return new Promise((resolve, reject) => { const id = ++mid; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); }
  if (m.method === "Runtime.executionContextCreated") {
    const c = m.params.context;
    contexts.set(c.id, c);
  }
};
await new Promise((r) => { ws.onopen = r; });
await send("Runtime.enable");

// Le profil chrome peut avoir en cache une ancienne mouture du widget servi
// à la racine (sondes P0-P1) : on vide le cache et on recharge la page sans
// cache avant de chercher le contexte du widget.
await send("Network.enable").catch(() => {});
await send("Network.clearBrowserCache").catch(() => {});
await send("Page.enable").catch(() => {});
await sleep(1000);
await send("Page.reload", { ignoreCache: true }).catch(() => {});

// Attendre le contexte du widget (l'iframe peut charger après la page).
// Le champ origin peut valoir "null" (iframe sandboxée) : on sonde
// location.href dans chaque contexte par défaut pour identifier l'iframe.
let ctxWidget = null;
for (let i = 0; i < 90; i++) {
  for (const c of contexts.values()) {
    if (!(c.auxData && c.auxData.isDefault)) continue;
    try {
      const hv = await send("Runtime.evaluate", { expression: "location.href", returnByValue: true, contextId: c.id });
      const href = hv.result && hv.result.value || "";
      if (href.startsWith(ORIGINE)) { ctxWidget = c; break; }
    } catch (e) { /* contexte disparu : on continue */ }
  }
  if (ctxWidget) break;
  await sleep(1000);
}
if (!ctxWidget) {
  console.log("WIDGET_CONTEXT_ABSENT (contextes : " + [...contexts.values()].map(c => c.origin).join(", ") + ")");
  clearTimeout(watchdog);
  await fetch("http://127.0.0.1:9222/json/close/" + tab.id, { method: "PUT" }).catch(() => {});
  process.exit(0);
}
await sleep(1500);
let ev;
try { ev = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true, contextId: ctxWidget.id }); }
catch (e) { console.log("NAVIGATED_MID_EVAL: " + String(e).slice(0, 200)); clearTimeout(watchdog); process.exit(0); }
if (ev.exceptionDetails) console.log("PAGE_EXCEPTION: " + JSON.stringify(ev.exceptionDetails).slice(0, 3000));
else console.log(typeof ev.result.value === "string" ? ev.result.value : JSON.stringify(ev.result.value));
clearTimeout(watchdog);
await fetch("http://127.0.0.1:9222/json/close/" + tab.id, { method: "PUT" }).catch(() => {});
process.exit(0);
