import type { Smart40Event } from "../contracts/contrato-smart40-v0.1";
import { buildCommand } from "../bus/eventBus";
import { ACK_TIMEOUT_MS, FEED_LIMIT, HISTORY_LIMIT, initialState, isStale, medianCycleMs, reducer, SAMPLE_EVERY_MS, statusTimes, type ConsoleState } from "./store";

const T0 = Date.parse("2026-10-09T21:00:00.000Z");
const iso = (ms: number) => new Date(ms).toISOString();
let n = 0;
const env = <T extends Smart40Event["type"]>(type: T, data: unknown, at = T0): Smart40Event =>
  ({ schemaVersion: "0.1.0", eventId: `e-${++n}`, type, timestamp: iso(at), source: "mock", data }) as Smart40Event;

const machine = (status: string, at: number, emergencyActive = false) =>
  env("machine.telemetry", { status, mode: "AUTOMATIC", emergencyActive, safetyInterlockOk: !emergencyActive, alarmCodes: [] }, at);
const scan = (pieceId: string, result: string, at = T0) => env("traceability.piece-scanned", { pieceId, code: `QR-${pieceId}`, scannedAt: iso(at), result }, at);

const apply = (s: ConsoleState, ev: Smart40Event, at = T0) => reducer(s, { kind: "event", event: ev, receivedAt: at });

describe("reducer do console", () => {
  it("não conta duas vezes a mesma peça (QR repetido) nem o mesmo eventId", () => {
    let s = initialState(T0);
    const ev = scan("PECA-1", "APPROVED");
    s = apply(s, ev);
    s = apply(s, ev); // mesmo eventId
    s = apply(s, scan("PECA-1", "APPROVED")); // mesma peça, outro eventId
    s = apply(s, scan("PECA-2", "REJECTED"));
    expect(s.session).toEqual({ produced: 2, approved: 1, rejected: 1 });
    expect(s.feed.filter((f) => f.station === "QR Code")).toHaveLength(2);
  });

  it("acumula tempo por estado e conta falhas pelas entradas em EMERGENCY/ALARM", () => {
    let s = initialState(T0);
    s = apply(s, machine("RUNNING", T0), T0);
    s = apply(s, machine("RUNNING", T0 + 500), T0 + 500); // telemetria repetida: sem frase nova
    s = apply(s, machine("EMERGENCY", T0 + 10_000, true), T0 + 10_000);
    s = apply(s, machine("IDLE", T0 + 12_000), T0 + 12_000);
    const t = statusTimes(s, T0 + 15_000);
    expect(t.RUNNING).toBe(10_000);
    expect(t.EMERGENCY).toBe(2_000);
    expect(t.IDLE).toBe(3_000);
    expect(s.failures).toBe(1);
    expect(s.feed.some((f) => f.severity === "critico" && f.text.includes("emergência"))).toBe(true);
  });

  it("marca dado vencido quando a telemetria para de chegar", () => {
    let s = initialState(T0);
    expect(s.connection).toBe("UNKNOWN");
    s = apply(s, machine("RUNNING", T0), T0);
    expect(s.connection).toBe("CONNECTED"); // montou depois do connection.state: telemetria prova que a fonte está viva
    expect(isStale(s, T0 + 1_000)).toBe(false);
    expect(isStale(s, T0 + 5_000)).toBe(true);
  });

  it("libera a ordem só quando o ACK simulado chega, e registra timeout sem ACK", () => {
    let s = initialState(T0);
    s = apply(s, env("mes.orders" as never, { orders: [{ code: "OP143", productName: "Bloco Simples", statusId: 1 }] }));
    const cmd = buildCommand("ORDER_RELEASE", { orderCode: "OP143" });
    s = reducer(s, { kind: "command-sent", command: cmd, orderCode: "OP143", sentAt: T0 });
    expect(s.orders.find((o) => o.code === "OP143")?.statusId).toBe(1);
    s = apply(s, env("command.ack", { commandId: cmd.data.commandId, result: "SIMULATED", message: "ok" }));
    expect(s.orders.find((o) => o.code === "OP143")?.statusId).toBe(2);

    const cmd2 = buildCommand("PALLETIZE");
    s = reducer(s, { kind: "command-sent", command: cmd2, sentAt: T0 });
    s = reducer(s, { kind: "tick", now: T0 + ACK_TIMEOUT_MS + 1 });
    expect(s.commands.find((c) => c.commandId === cmd2.data.commandId)?.result).toBe("TIMEOUT");
  });

  it("limita o feed para não vazar memória", () => {
    let s = initialState(T0);
    for (let i = 0; i < FEED_LIMIT + 50; i++) s = reducer(s, { kind: "invalid", reason: "x", receivedAt: T0 + i });
    expect(s.feed).toHaveLength(FEED_LIMIT);
    expect(s.invalidCount).toBe(FEED_LIMIT + 50);
  });

  it("zera os contadores sem recontar a peça que continua no leitor", () => {
    let s = initialState(T0);
    s = apply(s, machine("RUNNING", T0), T0);
    s = apply(s, scan("PECA-1", "APPROVED", T0 + 1_000), T0 + 1_000);
    s = apply(s, machine("EMERGENCY", T0 + 2_000, true), T0 + 2_000);
    s = reducer(s, { kind: "reset", now: T0 + 3_000 });
    expect(s.session).toEqual({ produced: 0, approved: 0, rejected: 0 });
    expect(s.failures).toBe(0);
    expect(s.scanTimes).toEqual([]);
    expect(statusTimes(s, T0 + 4_000)).toEqual({ EMERGENCY: 1_000 }); // conta a partir do reset
    s = apply(s, scan("PECA-1", "APPROVED", T0 + 3_500), T0 + 3_500); // a mesma peça repetida pelo simulador
    expect(s.session.produced).toBe(0);
    expect(s.feed[0].text).toContain("Contadores zerados");
  });

  it("guarda um ponto de gráfico a cada 5 s e limita o histórico", () => {
    let s = initialState(T0);
    s = apply(s, machine("RUNNING", T0), T0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) s = reducer(s, { kind: "tick", now: T0 + i * SAMPLE_EVERY_MS });
    expect(s.history).toHaveLength(HISTORY_LIMIT);
    expect(s.history.at(-1)!.at).toBe(T0 + (HISTORY_LIMIT + 20) * SAMPLE_EVERY_MS);
  });

  it("mede o ciclo da estação 4 pelos eventos do MES e finaliza o pedido", () => {
    let s = initialState(T0);
    const mes = (step: string, code: string, at: number, componentId = 4) =>
      ({ schemaVersion: "0.1.0", eventId: `e-${++n}`, type: "mes.order-event", timestamp: iso(at), source: "mock", data: { componentId, step, trackingCode: code, at: iso(at) } }) as never;
    s = apply(s, mes("started", "OP141", T0));
    s = apply(s, mes("finished", "OP141", T0 + 3_000));
    s = apply(s, mes("started", "OP142", T0 + 4_000));
    s = apply(s, mes("finished", "OP142", T0 + 9_000));
    s = apply(s, mes("started", "OP143", T0 + 10_000, 2)); // outra estação: não conta
    s = apply(s, mes("finished", "OP143", T0 + 20_000, 2));
    s = apply(s, mes("completed", "OP141", T0 + 3_500));
    expect(s.stationCycles).toEqual([3_000, 5_000]);
    expect(medianCycleMs(s)).toBe(4_000);
    expect(s.orders.find((o) => o.code === "OP141")?.statusId).toBe(3);
    s = apply(s, mes("moved-in", "OP900", T0 + 30_000)); // pedido que o mock não conhecia entra na lista
    expect(s.orders.find((o) => o.code === "OP900")).toMatchObject({ statusId: 2, productName: "Bloco Simples" });
  });

  it("guarda origem e qualidade e liga cada pedido à sua posição no magazine", () => {
    let s = initialState(T0);
    s = apply(s, env("mes.orders" as never, { orders: [{ code: "OP142", productName: "Bloco Simples", statusId: 2 }] }));
    const ev = { ...env("expedition.metrics", { producedTotal: 2, piecesPerMinute: 1, outputQueue: 0, activeOrders: 1, pallet: { currentCount: 1, capacity: 12 }, slots: [{ position: 1, color: "azul", orderCode: "OP142" }] }), source: "gateway", quality: "UNCERTAIN" } as never;
    s = apply(s, ev);
    expect(s.expedition).toMatchObject({ origin: "medido", quality: "UNCERTAIN" });
    expect(s.orders.find((o) => o.code === "OP142")).toMatchObject({ position: 1, color: "azul" });
  });
});

