/**
 * `npm run descobrir` — roda UMA vez na mesa e mostra, sem senhas, o formato real que o MES
 * e o Gestor devolvem. Serve para confirmar as hipóteses do translate.js (cores, chaves dos parâmetros).
 */
import { loadConfig } from "./config.js";
import { basicAuth, httpGet, mesLogin } from "./http.js";

const cfg = loadConfig({ ...process.env, GATEWAY_TOKEN: process.env.GATEWAY_TOKEN || "descobrir" });
if (cfg.pendentes.length) console.log("Ainda falta preencher no .env:", [...new Set(cfg.pendentes)].join(", "));
const short = (v) => JSON.stringify(v, null, 2).split("\n").slice(0, 60).join("\n");

if (cfg.gestor) {
  try {
    const blocks = await httpGet(cfg.gestor.url + "/api/blocks", { headers: basicAuth(cfg.gestor.user, cfg.gestor.password) });
    console.log("\n=== Gestor /api/blocks (primeiros itens) ===\n" + short(Array.isArray(blocks) ? blocks.slice(0, 5) : blocks));
    console.log("Cores encontradas:", [...new Set((blocks ?? []).map((b) => b.color))].join(", "));
  } catch (e) { console.log("Gestor:", e.message); }
}
if (cfg.mes) {
  try {
    const token = cfg.mes.user ? await mesLogin(cfg.mes.url, cfg.mes.user, cfg.mes.password) : null;
    const h = token ? { Authorization: `Bearer ${token}` } : {};
    const list = await httpGet(cfg.mes.url + "/api/productionOrders?limit=3&descending=true", { headers: h });
    const po = list?.productionOrders?.[0];
    console.log("\n=== MES pedido mais recente ===\n" + short(po));
    if (po) {
      const code = po.trackingCode ?? po.code;
      console.log("\n=== MES orderstate de " + code + " ===\n" + short(await httpGet(`${cfg.mes.url}/api/productionOrders/${encodeURIComponent(code)}/orderstate`, { headers: h })));
    }
  } catch (e) { console.log("MES:", e.message); }
}
if (!cfg.gestor && !cfg.mes) console.log("Preencha MES_URL e/ou GESTOR_URL no .env");
