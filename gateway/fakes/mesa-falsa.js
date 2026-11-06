/**
 * MESA FALSA (para testar o gateway longe da mesa): imita o MES (Elipse F4) e o Gestor de Estoque
 * com o MESMO formato que o Swagger e o Node-RED da mesa mostram. Usuário e senha de teste: teste / teste.
 *   MES    -> http://localhost:5678   (POST /api/Users/login, GET /api/productionOrders, GET /api/productionOrders/{code}/orderstate)
 *   Gestor -> http://localhost:8088   (GET /api/blocks, Basic auth)
 * Um pedido novo entra a cada 5 s, passa pelas 4 estações e é guardado no magazine da expedição.
 */
import http from "node:http";

const USER = "teste";
const PASS = "teste";
const TOKEN = "token-de-teste";
const orders = [];
const blocks = [{ storageId: 1, position: 1, color: 1 }, { storageId: 1, position: 2, color: 2 }];
let next = 300;
let tick = 0;

function novoPedido() {
  const n = next++;
  const andares = 1 + (n % 3);
  const cores = [1 + (n % 3), 1 + ((n + 1) % 3), 1 + ((n + 2) % 3)].slice(0, andares);
  const livres = Array.from({ length: 12 }, (_, i) => i + 1).filter((p) => !blocks.some((b) => b.storageId === 2 && b.position === p) && !orders.some((o) => o.pos === p && o.status !== 3));
  const params = [{ key: "andares", value: String(andares) }, ...cores.map((c, i) => ({ key: `corAndar${i + 1}`, value: String(c) })), { key: "posicaoExpedicao", value: String(livres[0] ?? 0) }];
  orders.unshift({ n, status: 1, station: null, pos: livres[0] ?? 0, cor: cores[0], productCode: `BLOCO${andares}`, params, startTime: null, finishTime: null });
}

setInterval(() => {
  tick++;
  if (tick % 10 === 0) novoPedido();
  for (const o of orders) {
    if (o.status === 1 && !orders.some((x) => x.status === 2)) { o.status = 2; o.station = 1; o.startTime = new Date().toISOString(); o.since = tick; continue; }
    if (o.status === 2 && tick - o.since >= 4) {
      if (o.station < 4) { o.station++; o.since = tick; }
      else {
        o.status = 3; o.station = null; o.finishTime = new Date().toISOString();
        if (o.pos) blocks.push({ storageId: 2, position: o.pos, color: o.cor, productionOrder: `OP${o.n}` });
      }
    }
  }
  // magazine cheio: o operador esvazia
  if (blocks.filter((b) => b.storageId === 2).length >= 12) for (let i = blocks.length - 1; i >= 0; i--) if (blocks[i].storageId === 2) blocks.splice(i, 1);
}, 500);
novoPedido();

const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(body)); };

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "POST" && url.pathname === "/api/Users/login") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { const b = JSON.parse(body || "{}"); b.username === USER && b.password === PASS ? json(res, 200, { token: TOKEN }) : json(res, 401, { title: "login inválido" }); });
    return;
  }
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, { title: "sem token" });
  if (req.method !== "GET") return json(res, 405, { title: "a mesa falsa só aceita leitura" });
  if (url.pathname === "/api/productionOrders") {
    return json(res, 200, { productionLineId: 1, productionOrders: orders.slice(0, 50).map((o) => ({ id: o.n, code: String(o.n), trackingCode: `OP${o.n}`, productCode: o.productCode, productName: "Bloco Simples", priority: 1, dueDate: new Date(Date.now() + 86400000).toISOString(), startTime: o.startTime, finishTime: o.finishTime, productionOrderStatusId: o.status, productionLineId: 1, parameters: o.params })) });
  }
  const m = url.pathname.match(/^\/api\/productionOrders\/OP(\d+)\/orderstate$/);
  if (m) {
    const o = orders.find((x) => x.n === Number(m[1]));
    if (!o) return json(res, 404, { title: "não achei" });
    return json(res, 200, { name: `OP${o.n}`, productionOrderState: ["", "Pendente", "Em produção", "Finalizado"][o.status], componentDetails: [1, 2, 3, 4].map((c) => ({ componentId: c, componetLabel: ["Estoque", "Processo", "Montagem", "Expedição"][c - 1], currentProcessId: o.station === c ? c : null })) });
  }
  json(res, 404, { title: "rota não existe na mesa falsa" });
}).listen(5678, () => console.log("[mesa falsa] MES em http://localhost:5678 (usuário teste / senha teste)"));

http.createServer((req, res) => {
  const ok = req.headers.authorization === "Basic " + Buffer.from(`${USER}:${PASS}`).toString("base64");
  if (!ok) return json(res, 401, { title: "sem autenticação" });
  if (req.method === "GET" && req.url === "/api/blocks") return json(res, 200, blocks);
  json(res, 405, { title: "a mesa falsa só aceita leitura" });
}).listen(8088, () => console.log("[mesa falsa] Gestor de Estoque em http://localhost:8088 (usuário teste / senha teste)"));
