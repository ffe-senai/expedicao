/**
 * Agente local FALSO: publica no broker, a cada 500 ms, a telemetria no formato do contrato-global.ts
 * e grava na API MES os 5 eventos de cada pedido (como o agente/Node-RED de verdade faria).
 * Para testar o Caminho A sem a bancada:
 *   node tools/agente-falso.mjs [ws://localhost:8090] [http://localhost:4321]
 */
import WebSocket from "ws";

const BROKER = (process.argv[2] || "ws://localhost:8090") + "?token=unidade1-agente";
const API = process.argv[3] || "http://localhost:4321";
let ws;
let t = 0;
let pedido = 1000 + Math.floor(Date.now() / 1000) % 9000; // número novo a cada execução

const conectar = () => {
  ws = new WebSocket(BROKER);
  ws.on("open", () => console.log("[agente falso] conectado ao broker"));
  ws.on("close", () => setTimeout(conectar, 2000));
  ws.on("error", () => {});
};
conectar();

const evento = (rota, corpo) =>
  fetch(`${API}/api/Events/${rota}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...corpo, timeStamp: new Date().toISOString() }) }).catch(() => {});

setInterval(() => {
  t++;
  const emergencia = t % 120 >= 110; // 5 s de emergência a cada minuto
  const status = (ok) => (emergencia ? "EMERGENCIA" : ok ? "OPERANDO" : "AGUARDANDO");
  const telemetria = {
    timestamp: new Date().toISOString(),
    origem: "simulado",
    roboUR: { posicaoCartesiana: { x: 300 + (t % 50), y: -120, z: 215 }, posicaoJuntas: [t % 90, -90, 90, -90, -90, 0], garraFechada: t % 8 < 4 },
    esteira: { motorLigado: !emergencia, pecaAtual: `TAG-${pedido}` },
    estacoes: {
      estoque: { status: status(true), magazine: 3 },
      processo: { status: status(t % 40 < 30), magazine: 0 },
      montagem: { status: status(true), magazine: 1 },
      expedicao: { status: status(t % 60 < 50), magazine: 2 },
    },
    pedidoAtual: { trackingCode: `OP${pedido}`, status: "EM_PRODUCAO" },
  };
  if (ws?.readyState === 1) ws.send(JSON.stringify(telemetria));
  // um pedido a cada 8 s passando pela Expedição (estação 4)
  const fase = t % 16;
  const op = `OP${pedido}`;
  if (fase === 0) evento("order/movedin", { componentId: 4, trackingCode: op });
  if (fase === 1) evento("process/started", { componentId: 4, processCode: "4", trackingCode: op });
  if (fase === 9) evento("process/finished", { componentId: 4, processCode: "4", trackingCode: op });
  if (fase === 10) evento("order/movedout", { componentId: 4, trackingCode: op });
  if (fase === 11) { evento("order/completed", { componentId: 4, trackingCode: op }); pedido++; }
}, 500);
console.log(`[agente falso] publicando em ${BROKER.split("?")[0]} e gravando em ${API}`);
