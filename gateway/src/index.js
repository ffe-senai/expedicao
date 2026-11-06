/**
 * Gateway SOMENTE LEITURA do Grupo 5 — roda no notebook da mesa SMART 4.0.
 *   CLP (S7) ─┐
 *   MES (F4) ─┼─> hub (traduz para o contrato) ─> WebSocket com token ─> App Shell / console
 *   Gestor  ──┘
 * O navegador nunca fala com o CLP, o MES ou o Gestor: só com este gateway.
 */
import { loadConfig } from "./config.js";
import { createHub } from "./hub.js";
import { startServer } from "./server.js";
import { startClp } from "./sources/clp.js";
import { startGestor } from "./sources/gestor.js";
import { startMes } from "./sources/mes.js";

const cfg = loadConfig();
if (cfg.pendentes.length) console.log(`[gateway] ainda falta preencher no .env: ${[...new Set(cfg.pendentes)].join(", ")}`);
const status = { clp: cfg.plc ? "iniciando" : "desligado", mes: cfg.mes ? "iniciando" : "desligado", gestor: cfg.gestor ? "iniciando" : "desligado" };
let server;
const hub = createHub({ cores: cfg.cores, emit: (ev) => server?.broadcast(ev) });
server = startServer(cfg, { health: () => ({ fontes: status, clientes: server?.clients() ?? 0, somenteLeitura: true }), snapshot: hub.snapshot });

const set = (k) => (s) => {
  if (status[k] !== s) console.log(`[gateway] ${k}: ${s}`);
  status[k] = s;
};
const stops = [];
if (cfg.plc) stops.push(startClp(cfg.plc, { onData: hub.clp, onStatus: set("clp") }));
if (cfg.mes) stops.push(startMes(cfg.mes, { onOrders: hub.orders, onOrderState: hub.orderState, onStatus: set("mes") }));
if (cfg.gestor) stops.push(startGestor(cfg.gestor, { onBlocks: hub.blocks, onStatus: set("gestor") }));
if (!stops.length) console.log("[gateway] nenhuma fonte configurada: preencha PLC_HOST, MES_URL ou GESTOR_URL no .env");

const shutdown = async () => {
  stops.forEach((s) => s());
  await server.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
