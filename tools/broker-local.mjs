/**
 * Broker de TESTE (cópia do broker do material "Código completo — API e Broker", para rodar no computador).
 * O broker de verdade é do Grupo 1, no Render. Porta 8090 para não brigar com o simulador da Sprint 2 (8080).
 *   node tools/broker-local.mjs
 */
import { WebSocketServer } from "ws";

const PORTA = Number(process.env.PORT || 8090);
const TOKENS = new Set(["unidade1-agente", "unidade1-grupo1", "unidade1-grupo2", "unidade1-grupo3", "unidade1-grupo4", "unidade1-grupo5"]);
const conexoes = new Map();
const wss = new WebSocketServer({ port: PORTA });

wss.on("connection", (socket, req) => {
  const token = new URL(req.url, "http://x").searchParams.get("token");
  if (!token || !TOKENS.has(token)) return socket.close(4001, "Token inválido");
  conexoes.get(token)?.close(4002, "Substituída por nova conexão");
  conexoes.set(token, socket);
  const unidade = token.split("-")[0];
  console.log(`[conectado] ${token}`);
  socket.on("message", (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (token.endsWith("-agente")) {
      for (const [t, s] of conexoes) if (t.startsWith(`${unidade}-grupo`) && s.readyState === 1) s.send(JSON.stringify(msg));
      return;
    }
    const agente = conexoes.get(`${unidade}-agente`);
    if (agente?.readyState === 1) agente.send(JSON.stringify({ ...msg, origem: token }));
    else socket.send(JSON.stringify({ tipo: "erro", mensagem: "Agente da bancada offline" }));
  });
  socket.on("close", () => { if (conexoes.get(token) === socket) conexoes.delete(token); console.log(`[desconectado] ${token}`); });
});
console.log(`[broker de teste] ouvindo em ws://localhost:${PORTA}`);
