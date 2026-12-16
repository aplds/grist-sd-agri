// Pilote d'évaluation : ouvre une page Grist (session authentifiée) et
// évalue un fichier d'expression dans le contexte de la page. Sert à piloter
// l'API de document en same-origin (création de document vierge, bootstrap
// complet) sans passer par le widget.
import { setTimeout as sleep } from "node:timers/promises";
import fs from "node:fs";

const [,, pageUrl, exprFile] = process.argv;
if (!pageUrl || !exprFile) { console.log("usage : node pilot-eval.mjs <url-page> <fichier-expr>"); process.exit(1); }
const expr = fs.readFileSync(exprFile, "utf8");

const watchdog = setTimeout(() => { console.log("WATCHDOG_TIMEOUT"); process.exit(1); }, 280000);
const res = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(pageUrl), { method: "PUT" });
const tab = await res.json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
let mid = 0; const pending = new Map();
function send(method, params = {}) { return new Promise((resolve, reject) => { const id = ++mid; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
await new Promise((r) => { ws.onopen = r; });
await send("Runtime.enable");
for (let i = 0; i < 60; i++) {
  let st;
  try { st = await send("Runtime.evaluate", { expression: "document.readyState", returnByValue: true }); } catch (e) { await sleep(1000); continue; }
  if (st.result && st.result.value === "complete") break;
  await sleep(500);
}
await sleep(1500);
let ev;
try { ev = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); }
catch (e) { console.log("NAVIGATED_MID_EVAL: " + String(e).slice(0, 200)); clearTimeout(watchdog); process.exit(0); }
if (ev.exceptionDetails) console.log("PAGE_EXCEPTION: " + JSON.stringify(ev.exceptionDetails).slice(0, 3000));
else console.log(typeof ev.result.value === "string" ? ev.result.value : JSON.stringify(ev.result.value));
clearTimeout(watchdog);
await fetch("http://127.0.0.1:9222/json/close/" + tab.id, { method: "PUT" }).catch(() => {});
process.exit(0);
