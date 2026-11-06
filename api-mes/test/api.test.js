/**
 * Testes da API MES. Os testes de banco precisam de um PostgreSQL de verdade em TEST_DATABASE_URL
 * (o GitHub Actions sobe um sozinho). Sem ele, só os testes de lógica rodam e os de banco são pulados.
 *   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/mes_teste npm test
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createApp, ciclosPorEstacao, mediana, validarEvento } from "../src/app.js";
import { migrate } from "../src/db.js";

let db;
let server;
let base;

const URL_TESTE = process.env.TEST_DATABASE_URL;
const comBanco = { skip: URL_TESTE ? false : "sem TEST_DATABASE_URL (PostgreSQL de teste)" };

before(async () => {
  if (!URL_TESTE) return;
  const pg = (await import("pg")).default;
  db = new pg.Pool({ connectionString: URL_TESTE });
  // banco de TESTE: começa limpo
  await db.query("DROP TABLE IF EXISTS eventos; DROP TABLE IF EXISTS ordens;");
  await migrate(db);
  const app = createApp({ db, origins: ["http://localhost:8084"] });
  await new Promise((r) => (server = app.listen(0, r)));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  if (!URL_TESTE) return;
  await new Promise((r) => server.close(r));
  await db.end();
});

const post = (path, body) => fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const get = async (path) => (await fetch(base + path)).json();
const ev = (componentId, trackingCode, timeStamp, processCode) => ({ componentId, trackingCode, timeStamp, ...(processCode ? { processCode } : {}) });

test("funções puras: validação, mediana e ciclo por estação", () => {
  assert.equal(validarEvento(ev(5, "OP1", "2026-11-04T10:00:00Z")), "componentId inválido (use 1 a 4)");
  assert.equal(validarEvento(ev("4", "OP1", "2026-11-04T10:00:00Z")), null); // número como texto é aceito
  assert.equal(validarEvento(ev(1, "OP1", "ontem")), "timeStamp inválido (use ISO 8601)");
  assert.equal(validarEvento(ev(1, "OP1", "2026-11-04T10:00:00Z"), true), "processCode obrigatório neste evento");
  assert.equal(mediana([5, 1, 3]), 3);
  assert.equal(mediana([]), null);
  const c = ciclosPorEstacao([
    { tracking_code: "A", tipo: "start", component_id: 4, time_stamp: "2026-11-04T10:00:00Z" },
    { tracking_code: "A", tipo: "finish", component_id: 4, time_stamp: "2026-11-04T10:00:07Z" },
  ]);
  assert.deepEqual(c[4], [7000]);
});

test("os 5 curl do roteiro: o 1º evento de um pedido NOVO funciona (antes falhava pela chave estrangeira)", comBanco, async () => {
  const r = [
    await post("/api/Events/order/movedin", ev(1, "OP1", "2026-11-04T10:00:00Z")),
    await post("/api/Events/process/started", ev(1, "OP1", "2026-11-04T10:00:05Z", "1")),
    await post("/api/Events/process/finished", ev(1, "OP1", "2026-11-04T10:00:30Z", "1")),
    await post("/api/Events/order/movedout", ev(1, "OP1", "2026-11-04T10:00:35Z")),
    await post("/api/Events/order/completed", ev(4, "OP1", "2026-11-04T10:05:00Z")),
  ];
  assert.deepEqual(r.map((x) => x.status), [201, 201, 201, 201, 201]);
  const h = await get("/api/Events/order/OP1");
  assert.equal(h.ordem.status, "CONCLUIDA");
  assert.deepEqual(h.eventos.map((e) => e.tipo), ["moved-in", "start", "finish", "moved-out", "completed"]);
});

test("completed fora da Expedição e dados inválidos dão 400; JSON quebrado dá 400", comBanco, async () => {
  assert.equal((await post("/api/Events/order/completed", ev(2, "OP2", "2026-11-04T10:00:00Z"))).status, 400);
  assert.equal((await post("/api/Events/process/started", ev(1, "OP2", "2026-11-04T10:00:00Z"))).status, 400); // sem processCode
  const quebrado = await fetch(base + "/api/Events/order/movedin", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{oi" });
  assert.equal(quebrado.status, 400);
});

test("/order/current funciona (antes caía na rota /:trackingCode e dava 404)", comBanco, async () => {
  await post("/api/Events/order/movedin", ev(4, "OP7", "2026-11-04T11:00:00Z"));
  const atual = await get("/api/Events/order/current");
  assert.equal(atual.trackingCode, "OP7");
  assert.equal(atual.status, "EM_PRODUCAO");
  assert.equal(atual.componentId, 4);
});

test("pedido concluído não volta para 'em produção' com evento atrasado; evento repetido não duplica", comBanco, async () => {
  await post("/api/Events/order/completed", ev(4, "OP8", "2026-11-04T12:00:10Z"));
  const atrasado = await post("/api/Events/order/movedout", ev(4, "OP8", "2026-11-04T12:00:05Z"));
  assert.equal(atrasado.status, 201);
  assert.equal((await get("/api/Events/order/OP8")).ordem.status, "CONCLUIDA");
  const repetido = await post("/api/Events/order/movedout", ev(4, "OP8", "2026-11-04T12:00:05Z"));
  assert.equal(repetido.status, 200);
  assert.equal((await repetido.json()).duplicado, true);
  assert.equal((await get("/api/Events/order/OP8")).eventos.length, 2);
});

test("pedido criado pela loja conta em 'criadas'; /metrics traz o ciclo da Expedição para o OEE", comBanco, async () => {
  assert.equal((await post("/api/Events/order", { trackingCode: "OP9" })).status, 201);
  await post("/api/Events/process/started", ev(4, "OP10", "2026-11-04T13:00:00Z", "4"));
  await post("/api/Events/process/finished", ev(4, "OP10", "2026-11-04T13:00:06Z", "4"));
  await post("/api/Events/order/completed", ev(4, "OP10", "2026-11-04T13:00:08Z"));
  const m = await get("/api/Events/metrics");
  assert.ok(m.criadas >= 1);
  assert.ok(m.concluidas >= 2);
  assert.equal(m.cicloMedianoMs["4"], 6000);
  assert.equal(m.cicloMedianoMs["1"], 25000); // OP1: started 10:00:05 -> finished 10:00:30
  assert.ok(m.leadTimeMedianoMs > 0);
});

test("CORS: a SPA pode consultar; origem desconhecida não recebe permissão", comBanco, async () => {
  const ok = await fetch(base + "/api/Events/metrics", { headers: { Origin: "http://localhost:8084" } });
  assert.equal(ok.headers.get("access-control-allow-origin"), "http://localhost:8084");
  const outra = await fetch(base + "/api/Events/metrics", { headers: { Origin: "https://site-qualquer.com" } });
  assert.equal(outra.headers.get("access-control-allow-origin"), null);
  assert.deepEqual(await get("/saude"), { ok: true, banco: "ok" });
});

test("com API_TOKEN, gravar exige token; consultar continua livre", comBanco, async () => {
  const app = createApp({ db, apiToken: "segredo-teste" });
  const s = await new Promise((r) => { const x = app.listen(0, () => r(x)); });
  const b = `http://127.0.0.1:${s.address().port}`;
  const semToken = await fetch(b + "/api/Events/order/movedin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ev(1, "OP20", "2026-11-04T14:00:00Z")) });
  const comToken = await fetch(b + "/api/Events/order/movedin", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer segredo-teste" }, body: JSON.stringify(ev(1, "OP20", "2026-11-04T14:00:00Z")) });
  assert.equal(semToken.status, 401);
  assert.equal(comToken.status, 201);
  assert.equal((await fetch(b + "/api/Events/metrics")).status, 200);
  await new Promise((r) => s.close(r));
});
