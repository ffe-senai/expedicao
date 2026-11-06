import { buildCommand, publish, subscribe } from "../bus/eventBus";
import type { ConsoleEvent as Smart40Event } from "../contracts/events";
import { MockProducer } from "./mockProducer";

function collect(seed: number, steps: number) {
  const bus = new EventTarget();
  const events: Smart40Event[] = [];
  const invalid: string[] = [];
  const off = subscribe({ onEvent: (e) => events.push(e), onInvalid: (r) => invalid.push(r) }, bus);
  const mock = new MockProducer({ seed, target: bus, now: () => Date.parse("2026-10-09T21:00:00Z") });
  for (let i = 0; i < steps; i++) mock.step();
  off();
  return { events, invalid, mock, bus };
}

describe("MockProducer", () => {
  it("é determinístico: mesma semente, mesma sequência de peças", () => {
    const a = collect(7, 200).events.filter((e) => e.type === "traceability.piece-scanned").map((e) => e.data);
    const b = collect(7, 200).events.filter((e) => e.type === "traceability.piece-scanned").map((e) => e.data);
    expect(a.length).toBeGreaterThan(20);
    expect(a).toEqual(b);
  });

  it("só publica eventos válidos pelo contrato", () => {
    const { events, invalid } = collect(2026, 100);
    expect(invalid).toEqual([]);
    expect(new Set(events.map((e) => e.type))).toEqual(new Set(["machine.telemetry", "robot.telemetry", "traceability.piece-scanned", "expedition.metrics", "connection.state", "mes.order-event", "mes.orders"]));
    expect(events.every((e) => e.source === "mock")).toBe(true);
  });

  it("responde comando simulado com ACK e recusa durante emergência", async () => {
    vi.useFakeTimers();
    const bus = new EventTarget();
    const acks: Smart40Event[] = [];
    const off = subscribe({ onEvent: (e) => e.type === "command.ack" && acks.push(e) }, bus);
    const mock = new MockProducer({ target: bus });
    mock.start();
    publish(buildCommand("ORDER_RELEASE", { orderCode: "OP-1" }), bus);
    mock.setEmergency(true);
    publish(buildCommand("PALLETIZE"), bus);
    await vi.advanceTimersByTimeAsync(400);
    mock.stop();
    off();
    vi.useRealTimers();
    expect(acks.map((a) => (a.type === "command.ack" ? a.data.result : null))).toEqual(["SIMULATED", "REJECTED"]);
  });

  it("guarda os blocos nas 12 posições do magazine, na ordem, e manda os eventos do MES da estação 4", () => {
    const { events } = collect(2026, 400);
    const metrics = events.filter((e) => e.type === "expedition.metrics").at(-1)!;
    const data = metrics.data as unknown as { pallet: { currentCount: number; capacity: number }; slots: { position: number; orderCode: string }[] };
    expect(data.pallet.capacity).toBe(12);
    expect(data.slots.length).toBe(data.pallet.currentCount);
    expect(data.slots.length).toBeLessThanOrEqual(12);
    expect(data.slots.map((s) => s.position)).toEqual(data.slots.map((_, i) => i + 1));
    expect(data.slots[0].orderCode).toBe("OP141");
    const mes = events.filter((e) => e.type === "mes.order-event").map((e) => (e.type === "mes.order-event" ? `${e.data.trackingCode}:${e.data.step}` : ""));
    expect(mes.slice(0, 5)).toEqual(["OP141:moved-in", "OP141:started", "OP141:finished", "OP141:moved-out", "OP141:completed"]);
  });
});
