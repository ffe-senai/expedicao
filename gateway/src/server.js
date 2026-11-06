/**
 * Saída do gateway: WebSocket com token + conferência de origem (mesmo modelo do simulador do professor)
 * e uma rota /saude para ver se cada fonte está respondendo. Mensagens = envelopes do contrato.
 */
import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";

export function startServer(cfg, { health, snapshot, log = console.log }) {
  const server = http.createServer((req, res) => {
    if (req.url?.startsWith("/saude")) {
      res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" });
      res.end(JSON.stringify(health(), null, 2));
      return;
    }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Gateway SMART 4.0 - Grupo 5 (somente leitura). Conecte por WebSocket com ?token=...\n");
  });
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://gateway");
    const origin = req.headers.origin;
    if (url.searchParams.get("token") !== cfg.token) {
      socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
      return socket.destroy();
    }
    if (origin && !cfg.origins.includes(origin)) {
      socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
  });

  wss.on("connection", (ws) => {
    log(`[gateway] cliente conectado (${wss.clients.size})`);
    // quem chega agora recebe o último estado de tudo, sem esperar a próxima leitura
    for (const ev of snapshot()) ws.send(JSON.stringify(ev));
    ws.on("message", () => log("[gateway] mensagem do cliente ignorada: o gateway é somente leitura"));
  });

  server.listen(cfg.port, () => log(`[gateway] ouvindo na porta ${cfg.port} (WebSocket e /saude)`));

  return {
    broadcast(ev) {
      const text = JSON.stringify(ev);
      for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(text);
    },
    clients: () => wss.clients.size,
    close: () => new Promise((r) => { for (const c of wss.clients) c.terminate(); wss.close(); server.close(() => r()); }),
  };
}
