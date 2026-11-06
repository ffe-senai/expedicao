/** Caminho A (migração para a nuvem): formato contrato-global.ts e consulta à API MES */
import { startApiMesPoller } from "./apiMes";
import { subscribe } from "./eventBus";
import { traduzirTelemetria } from "./telemetriaAdapter";
import { validateEvent } from "./validate";
import { initialState, medianCycleMs, reducer } from "../domain/store";
import type { ConsoleEvent } from "../contracts/events";

/** Pacote igual ao que o agente local do professor publica no broker (contrato-global.ts) */
const global = (expedicao = "OPERANDO", outra = "OPERANDO") => ({
  timestamp: "2026-11-06T22:00:00.000Z",
  roboUR: { posicaoCartesiana: { x: 350, y: -120, z: 215 }, posicaoJuntas: [0, -90, 90, -90, -90, 0], garraFechada: true },
  esteira: { motorLigado: true, pecaAtual: "TAG-01" },
  estacoes: {
    estoque: { status: outra, magazine: 3 },
    processo: { status: "AGUARDANDO", magazine: 0 },
    montagem: { status: "OPERANDO", magazine: 1 },
    expedicao: { status: expedicao, magazine: 2 },
  },
  pedidoAtual: { trackingCode: "OP141", status: "EM_PRODUCAO" },
});

describe("formato contrato-global.ts (agente local -> broker -> App Shell)", () => {
  it("vira eventos válidos, marcados como medidos, sem inventar o modo", () => {
    const evs = traduzirTelemetria(global())! as any[];
    expect(evs.map((e) => e.type)).toEqual(["machine.telemetry", "robot.telemetry"]);
    for (const e of evs) expect(validateEvent(e)).toMatchObject({ ok: true });
    expect(evs[0].data).toMatchObject({ status: "RUNNING", emergencyActive: false });
    expect(evs[0].data.mode).toBeUndefined();
    expect(evs[0]).toMatchObject({ source: "gateway", origin: "medido" });
    expect(evs[1].data).toMatchObject({ jointAnglesDeg: [0, -90, 90, -90, -90, 0], gripper: "CLOSED" });
  });

  it("emergência em qualquer estação é emergência da linha; AGUARDANDO é parada", () => {
    expect((traduzirTelemetria(global("OPERANDO", "EMERGENCIA"))! as any[])[0].data.status).toBe("EMERGENCY");
    expect((traduzirTelemetria(global("AGUARDANDO"))! as any[])[0].data.status).toBe("IDLE");
  });

  it("respeita a origem quando o pacote diz que é simulado", () => {
    const evs = traduzirTelemetria({ ...global(), origem: "simulado" })! as any[];
    expect(evs[0].origin).toBe("simulado");
  });
});

describe("API MES (só consulta)", () => {
  const metrics = { criadas: 2, emProducao: 1, concluidas: 5, concluidasUltimaHora: 3, cicloMedianoMs: { "1": 25000, "2": null, "3": null, "4": 6000 }, leadTimeMedianoMs: 300000 };

  it("mes.metrics é validado e alimenta o ciclo medido quando não há eventos da estação 4", () => {
    const ev = { schemaVersion: "0.1.0", eventId: "m1", type: "mes.metrics", timestamp: "2026-11-06T22:00:00.000Z", source: "gateway", data: metrics };
    const r = validateEvent(ev);
    expect(r.ok).toBe(true);
    expect(validateEvent({ ...ev, data: { ...metrics, cicloMedianoMs: { "9": 1 } } }).ok).toBe(false);
    const s = reducer(initialState(0), { kind: "event", event: (r as { event: ConsoleEvent }).event, receivedAt: 1 });
    expect(medianCycleMs(s)).toBe(6000);
  });

  it("pedido que conclui depois da 1ª leitura vira peça aprovada (o histórico não conta)", async () => {
    let rodada = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.includes("/metrics")) return new Response(JSON.stringify(metrics), { status: 200 });
      rodada++;
      const ordens = rodada === 1 ? [{ trackingCode: "OP1", status: "CONCLUIDA" }, { trackingCode: "OP2", status: "EM_PRODUCAO" }] : [{ trackingCode: "OP1", status: "CONCLUIDA" }, { trackingCode: "OP2", status: "CONCLUIDA" }];
      return new Response(JSON.stringify({ ordens }), { status: 200 });
    }));
    const bus = new EventTarget();
    const scans: string[] = [];
    const off = subscribe({ onEvent: (e) => e.type === "traceability.piece-scanned" && scans.push(e.data.pieceId) }, bus);
    const stop = startApiMesPoller("https://api.exemplo", { target: bus, intervalMs: 10 });
    await vi.waitFor(() => expect(rodada).toBeGreaterThanOrEqual(3));
    stop();
    off();
    vi.unstubAllGlobals();
    expect(scans).toEqual(["OP2"]);
  });

  it("o leitor consulta /metrics e /orders, publica no barramento e para ao desmontar", async () => {
    const urls: string[] = [];
    const fetchMock = vi.fn(async (url: string) => {
      urls.push(url);
      const body = url.includes("/metrics") ? metrics : { ordens: [{ trackingCode: "OP7", status: "EM_PRODUCAO" }, { trackingCode: "OP6", status: "CONCLUIDA" }] };
      return new Response(JSON.stringify(body), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const bus = new EventTarget();
    const got: ConsoleEvent[] = [];
    const off = subscribe({ onEvent: (e) => got.push(e) }, bus);
    const stop = startApiMesPoller("https://api.exemplo/", { target: bus, intervalMs: 60_000 });
    await vi.waitFor(() => expect(got.length).toBe(2));
    stop();
    off();
    vi.unstubAllGlobals();
    expect(urls).toEqual(["https://api.exemplo/api/Events/metrics", "https://api.exemplo/api/Events/orders?limit=50"]);
    const orders = got.find((e) => e.type === "mes.orders")!;
    expect(orders.type === "mes.orders" && orders.data.orders.map((o) => [o.code, o.statusId])).toEqual([["OP7", 2], ["OP6", 3]]);
  });
});
