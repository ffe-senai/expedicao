/**
 * API do MES — Smart 4.0, Caminho A. Substitui o Elipse F4 com os MESMOS endpoints e campos do manual
 * (componentId, trackingCode, processCode, timeStamp), para o agente local / Node-RED só trocar a URL.
 *
 * Correções em relação ao código do PDF:
 *  1. /order/current vem ANTES de /order/:trackingCode (senão "current" vira código de pedido e dá 404);
 *  2. a ordem é criada ANTES do evento (a tabela eventos depende de ordens: o 1º evento de um pedido novo falhava);
 *  3. pedido CONCLUIDA não volta para EM_PRODUCAO se chegar um evento atrasado;
 *  4. erro no banco responde 500 em vez de deixar a requisição pendurada; JSON inválido responde 400;
 *  5. evento repetido (reenvio) é aceito sem duplicar;
 *  6. existe uma rota para registrar o pedido CRIADO (antes, "criadas" ficava sempre 0);
 *  7. /metrics também traz o tempo de ciclo de cada estação e o lead time — o que o OEE do Grupo 5 precisa.
 */
import express from "express";

export const ESTACOES = { 1: "Estoque", 2: "Processo", 3: "Montagem", 4: "Expedição" };
const STATUS_RANK = { CRIADA: 0, EM_PRODUCAO: 1, CONCLUIDA: 2 };

/** Aceita 4 ou "4" (o Node-RED às vezes manda número como texto) */
const toComponent = (v) => (typeof v === "string" && /^\d+$/.test(v) ? Number(v) : v);

export function validarEvento(body, exigeProcesso = false) {
  if (!body || typeof body !== "object") return "corpo JSON obrigatório";
  const componentId = toComponent(body.componentId);
  if (!ESTACOES[componentId]) return "componentId inválido (use 1 a 4)";
  if (!body.trackingCode || typeof body.trackingCode !== "string") return "trackingCode obrigatório";
  if (!body.timeStamp || Number.isNaN(Date.parse(body.timeStamp))) return "timeStamp inválido (use ISO 8601)";
  if (exigeProcesso && (body.processCode === undefined || body.processCode === null || body.processCode === "")) return "processCode obrigatório neste evento";
  return null;
}

/** Mediana de uma lista de números (null se vazia) */
export function mediana(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Tempo de ciclo por estação: para cada pedido e estação, finished − started.
 * Recebe as linhas de eventos (tipo start/finish) em ordem de tempo.
 */
export function ciclosPorEstacao(linhas) {
  const abertos = new Map();
  const ciclos = { 1: [], 2: [], 3: [], 4: [] };
  for (const l of linhas) {
    const chave = `${l.tracking_code}|${l.component_id}`;
    const t = new Date(l.time_stamp).getTime();
    if (l.tipo === "start") abertos.set(chave, t);
    else if (l.tipo === "finish" && abertos.has(chave)) {
      const d = t - abertos.get(chave);
      abertos.delete(chave);
      if (d >= 0 && ciclos[l.component_id]) ciclos[l.component_id].push(d);
    }
  }
  return ciclos;
}

export function createApp({ db, origins = [], apiToken } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  // CORS: a SPA (Vercel) só CONSULTA; quem grava eventos é o agente local / Node-RED (servidor, sem CORS)
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (origins.includes("*") || origins.includes(origin))) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    }
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });

  // Token opcional para GRAVAR: se API_TOKEN estiver definido, os POST precisam de "Authorization: Bearer <token>"
  const exigeToken = (req, res, next) => {
    if (!apiToken) return next();
    const h = req.headers.authorization ?? "";
    const enviado = h.startsWith("Bearer ") ? h.slice(7) : req.headers["x-api-token"];
    if (enviado !== apiToken) return res.status(401).json({ erro: "token inválido ou ausente" });
    next();
  };

  /** Grava o evento numa transação: primeiro a ordem (correção 2), depois o evento */
  async function registrar(tipo, body, novoStatus) {
    const componentId = toComponent(body.componentId);
    const { trackingCode, timeStamp } = body;
    const processCode = body.processCode === undefined || body.processCode === null ? null : String(body.processCode);
    const client = await db.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO ordens (tracking_code, status) VALUES ($1, $2)
         ON CONFLICT (tracking_code) DO NOTHING`,
        [trackingCode, novoStatus],
      );
      // só avança o status (correção 3): CRIADA -> EM_PRODUCAO -> CONCLUIDA
      const { rows } = await client.query("SELECT status FROM ordens WHERE tracking_code = $1", [trackingCode]);
      if ((STATUS_RANK[novoStatus] ?? 0) > (STATUS_RANK[rows[0].status] ?? 0)) {
        await client.query(
          `UPDATE ordens SET status = $2, concluida_em = CASE WHEN $2 = 'CONCLUIDA' THEN $3::timestamptz ELSE concluida_em END
           WHERE tracking_code = $1`,
          [trackingCode, novoStatus, timeStamp],
        );
      }
      const ins = await client.query(
        `INSERT INTO eventos (tracking_code, tipo, component_id, process_code, time_stamp)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (tracking_code, tipo, component_id, time_stamp) DO NOTHING
         RETURNING id`,
        [trackingCode, tipo, componentId, processCode, timeStamp],
      );
      await client.query("COMMIT");
      return { duplicado: ins.rowCount === 0 };
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  const evento = (rota, tipo, novoStatus, { exigeProcesso = false, soExpedicao = false } = {}) =>
    app.post(rota, exigeToken, async (req, res) => {
      const erro = validarEvento(req.body, exigeProcesso);
      if (erro) return res.status(400).json({ erro });
      if (soExpedicao && toComponent(req.body.componentId) !== 4) return res.status(400).json({ erro: "completed só é válido na Expedição (componentId 4)" });
      const r = await registrar(tipo, req.body, novoStatus);
      res.status(r.duplicado ? 200 : 201).json({ ok: true, ...(r.duplicado ? { duplicado: true } : {}) });
    });

  // --- Os cinco eventos do manual (mesmos caminhos do Elipse F4) ---
  evento("/api/Events/order/movedin", "moved-in", "EM_PRODUCAO");
  evento("/api/Events/process/started", "start", "EM_PRODUCAO", { exigeProcesso: true });
  evento("/api/Events/process/finished", "finish", "EM_PRODUCAO", { exigeProcesso: true });
  evento("/api/Events/order/movedout", "moved-out", "EM_PRODUCAO");
  evento("/api/Events/order/completed", "completed", "CONCLUIDA", { soExpedicao: true });

  // Pedido criado na loja (correção 6): entra como CRIADA
  app.post("/api/Events/order", exigeToken, async (req, res) => {
    const code = req.body?.trackingCode;
    if (!code || typeof code !== "string") return res.status(400).json({ erro: "trackingCode obrigatório" });
    const r = await db.query(`INSERT INTO ordens (tracking_code) VALUES ($1) ON CONFLICT (tracking_code) DO NOTHING`, [code]);
    res.status(r.rowCount ? 201 : 200).json({ ok: true, ...(r.rowCount ? {} : { duplicado: true }) });
  });

  // --- Consultas (para a SPA e o agente local). /current ANTES de /:trackingCode (correção 1) ---
  app.get("/api/Events/order/current", async (_req, res) => {
    const { rows } = await db.query(
      `SELECT o.tracking_code, o.status,
              (SELECT e.component_id FROM eventos e WHERE e.tracking_code = o.tracking_code ORDER BY e.time_stamp DESC, e.id DESC LIMIT 1) AS component_id
         FROM ordens o WHERE o.status = 'EM_PRODUCAO' ORDER BY o.criada_em DESC, o.id DESC LIMIT 1`,
    );
    if (!rows.length) return res.json(null);
    res.json({ trackingCode: rows[0].tracking_code, status: rows[0].status, componentId: rows[0].component_id ?? null });
  });

  app.get("/api/Events/orders", async (req, res) => {
    const limite = Math.min(Number(req.query.limit) || 50, 200);
    const { rows } = await db.query(
      `SELECT tracking_code AS "trackingCode", status, criada_em AS "criadaEm", concluida_em AS "concluidaEm"
         FROM ordens ORDER BY criada_em DESC, id DESC LIMIT $1`,
      [limite],
    );
    res.json({ ordens: rows });
  });

  app.get("/api/Events/order/:trackingCode", async (req, res) => {
    const ordem = await db.query("SELECT * FROM ordens WHERE tracking_code = $1", [req.params.trackingCode]);
    if (!ordem.rowCount) return res.status(404).json({ erro: "Ordem não encontrada" });
    const eventos = await db.query(
      `SELECT tipo, component_id, process_code, time_stamp FROM eventos WHERE tracking_code = $1 ORDER BY time_stamp ASC, id ASC`,
      [req.params.trackingCode],
    );
    res.json({ ordem: ordem.rows[0], eventos: eventos.rows });
  });

  // Indicadores para o OEE do Grupo 5 (correção 7)
  app.get("/api/Events/metrics", async (_req, res) => {
    const porStatus = Object.fromEntries((await db.query(`SELECT status, COUNT(*)::int AS total FROM ordens GROUP BY status`)).rows.map((r) => [r.status, r.total]));
    const linhas = (
      await db.query(
        `SELECT tracking_code, tipo, component_id, time_stamp FROM (
           SELECT * FROM eventos WHERE tipo IN ('start','finish') ORDER BY time_stamp DESC, id DESC LIMIT 2000
         ) t ORDER BY time_stamp ASC, id ASC`,
      )
    ).rows;
    const ciclos = ciclosPorEstacao(linhas);
    const lead = (
      await db.query(
        `SELECT EXTRACT(EPOCH FROM (o.concluida_em - MIN(e.time_stamp))) * 1000 AS ms
           FROM ordens o JOIN eventos e ON e.tracking_code = o.tracking_code
          WHERE o.status = 'CONCLUIDA' AND o.concluida_em IS NOT NULL
          GROUP BY o.tracking_code, o.concluida_em ORDER BY o.concluida_em DESC LIMIT 200`,
      )
    ).rows.map((r) => Number(r.ms)).filter((x) => x >= 0);
    const ultimaHora = (await db.query(`SELECT COUNT(*)::int AS n FROM ordens WHERE status = 'CONCLUIDA' AND concluida_em > NOW() - INTERVAL '1 hour'`)).rows[0].n;
    res.json({
      criadas: porStatus.CRIADA ?? 0,
      emProducao: porStatus.EM_PRODUCAO ?? 0,
      concluidas: porStatus.CONCLUIDA ?? 0,
      concluidasUltimaHora: ultimaHora,
      // mediana de finished − started, em ms, por estação (null = ainda sem ciclo)
      cicloMedianoMs: Object.fromEntries(Object.entries(ciclos).map(([k, v]) => [k, mediana(v)])),
      ciclosContados: Object.fromEntries(Object.entries(ciclos).map(([k, v]) => [k, v.length])),
      leadTimeMedianoMs: mediana(lead),
      geradoEm: new Date().toISOString(),
    });
  });

  app.get("/saude", async (_req, res) => {
    try {
      await db.query("SELECT 1");
      res.json({ ok: true, banco: "ok" });
    } catch {
      res.status(503).json({ ok: false, banco: "fora do ar" });
    }
  });
  app.get("/", (_req, res) => res.type("text").send("API MES Smart 4.0 (Grupo 5). Veja /saude e /api/Events/metrics\n"));

  // JSON inválido -> 400; qualquer outro erro -> 500 (correção 4; o Express 5 já repassa erros de rotas async)
  app.use((err, _req, res, _next) => {
    if (err?.type === "entity.parse.failed") return res.status(400).json({ erro: "JSON inválido" });
    console.error("[api-mes] erro:", err?.message ?? err);
    res.status(500).json({ erro: "erro interno" });
  });
  return app;
}
