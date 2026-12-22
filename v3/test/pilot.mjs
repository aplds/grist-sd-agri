// Pilote CDP : ouvre le document Grist (le widget s'exécute au chargement),
// puis interroge le serveur de test jusqu'au résultat de la recette.
import { setTimeout as sleep } from "node:timers/promises";

const [,, docUrl] = process.argv;
if (!docUrl) { console.log("usage : node pilot.mjs <url-du-document>"); process.exit(1); }

const watchdog = setTimeout(() => { console.log("WATCHDOG_TIMEOUT"); process.exit(1); }, 150000);

const res = await fetch("http://127.0.0.1:9222/json/new?" + encodeURIComponent(docUrl), { method: "PUT" });
const tab = await res.json();
console.error("onglet ouvert : " + tab.id);

// Le widget poste son résultat à 8111 ; on le lit depuis Node (pas de CORS).
// On ignore le résultat présent au démarrage (run précédent).
let baseline = "";
try { baseline = await (await fetch("http://127.0.0.1:8111/last-result")).text(); } catch {}
let result = "";
for (let i = 0; i < 60; i++) {
  await sleep(2500);
  try {
    const r = await fetch("http://127.0.0.1:8111/last-result");
    const t = await r.text();
    if (t.includes("[[DONE]]") && t !== baseline) { result = t; break; }
  } catch {}
}
if (!result) console.log("PAS_DE_RÉSULTAT (délai dépassé)");
else console.log(result.replace("[[DONE]]", "").trim());

await fetch("http://127.0.0.1:9222/json/close/" + tab.id, { method: "PUT" }).catch(() => {});
clearTimeout(watchdog);
process.exit(0);
