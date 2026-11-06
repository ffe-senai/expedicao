/**
 * Estado do console (reducer puro). Recebe eventos já validados e guarda só o necessário,
 * com limites de tamanho para não vazar memória na renderização contínua (DoD do Grupo 5).
 */
import type {
  CommandRequestedEvent,
  ConnectionState,
  EventSource,
  ExpeditionMetricsEvent,
  MachineStatus,
  MachineTelemetryEvent,
  RobotTelemetryEvent,
  TraceabilityScanEvent,
} from "../contracts/contrato-smart40-v0.1";
import { originOf, type ConsoleEvent } from "../contracts/events";
import type { DataOrigin, DataQuality, ExpeditionMetricsExtrasV02, MesMetricsEvent } from "../contracts/proposta-g5-v0.2";
import { EXPEDITION_COMPONENT_ID, type BlockColor, type ProductionOrderMock } from "../mocks/fixtures";
import { narrate, QUEUE_HIGH, type FeedItem } from "./narrator";
import { calcularOee, ppmJanela } from "./oee";
import { SHIFT_CONFIG_HIPOTETICO } from "../mocks/fixtures";

export const FEED_LIMIT = 200;
export const SEEN_LIMIT = 500;
export const STALE_AFTER_MS = 3_000;
export const ACK_TIMEOUT_MS = 3_000;
/** Sprint 2: de quanto em quanto tempo guardamos um ponto para os gráficos, e quantos pontos (10 min) */
export const SAMPLE_EVERY_MS = 5_000;
export const HISTORY_LIMIT = 120;
export const SCAN_TIMES_LIMIT = 300;
/** quantos ciclos da estação 4 guardamos para a mediana */
export const CYCLES_LIMIT = 50;

/**
 * Dados da expedição como o console guarda. Palete e ordens ativas são opcionais porque o
 * simulador do professor (Sprint 2) não manda esses campos — na tela aparecem como N/D.
 */
export type ExpeditionData = Omit<ExpeditionMetricsEvent["data"], "pallet" | "activeOrders"> & {
  pallet?: ExpeditionMetricsEvent["data"]["pallet"];
  activeOrders?: number;
} & ExpeditionMetricsExtrasV02;

/** Um ponto do histórico usado nos gráficos */
export interface Sample {
  at: number;
  ppm: number | null;
  oee: number | null;
}

export interface Stamped<T> {
  data: T;
  at: number; // quando chegou (relógio local)
  source: EventSource;
  /** proposta v0.2: medido | calculado | simulado (deduzido da fonte quando não vem) */
  origin: DataOrigin;
  /** proposta v0.2: qualidade da leitura (GOOD quando não vem) */
  quality: DataQuality;
}

export interface CommandEntry {
  commandId: string;
  action: string;
  sentAt: number;
  orderCode?: string;
  result?: "SIMULATED" | "ACCEPTED" | "REJECTED" | "TIMEOUT";
  message?: string;
}

export interface ConsoleState {
  sessionStart: number;
  connection: ConnectionState | "UNKNOWN";
  latencyMs?: number;
  machine?: Stamped<MachineTelemetryEvent["data"]>;
  robot?: Stamped<RobotTelemetryEvent["data"]>;
  lastScan?: Stamped<TraceabilityScanEvent["data"]>;
  expedition?: Stamped<ExpeditionData>;
  /** peças vistas nesta sessão (dedupe por pieceId) */
  seenPieces: string[];
  seenEvents: string[];
  session: { produced: number; approved: number; rejected: number };
  statusSince?: { status: MachineStatus; at: number };
  statusTimeMs: Partial<Record<MachineStatus, number>>;
  failures: number;
  feed: FeedItem[];
  commands: CommandEntry[];
  orders: ProductionOrderMock[];
  /** indicadores da API MES (Caminho A): totais de pedidos e ciclo por estação */
  mesMetrics?: Stamped<MesMetricsEvent["data"]>;
  /** de onde veio a lista de pedidos (medido = MES real, simulado = simulador) */
  ordersOrigin?: DataOrigin;
  invalidCount: number;
  /** horário (relógio local) de cada peça inspecionada — base do PPM em janela de 60 s */
  scanTimes: number[];
  /** pontos para os gráficos (PPM e OEE ao longo do tempo) */
  history: Sample[];
  lastSampleAt: number;
  /** eventos do MES: quando cada pedido começou na estação 4 (relógio do MES) */
  mesStarted: Record<string, number>;
  /** tempos de ciclo medidos na estação 4 (finished − started), em ms */
  stationCycles: number[];
}

export type Action =
  | { kind: "event"; event: ConsoleEvent; receivedAt: number }
  | { kind: "invalid"; reason: string; receivedAt: number }
  | { kind: "command-sent"; command: CommandRequestedEvent; orderCode?: string; sentAt: number }
  | { kind: "tick"; now: number }
  /** Sprint 2: zera os contadores da sessão. É só na tela — não manda nada para a máquina. */
  | { kind: "reset"; now: number };

export function initialState(now: number): ConsoleState {
  return {
    sessionStart: now,
    connection: "UNKNOWN",
    seenPieces: [],
    seenEvents: [],
    session: { produced: 0, approved: 0, rejected: 0 },
    statusTimeMs: {},
    failures: 0,
    feed: [],
    commands: [],
    // os pedidos chegam pelo barramento (mes.orders): do MES de verdade, ou do simulador
    orders: [],
    invalidCount: 0,
    scanTimes: [],
    history: [],
    lastSampleAt: now,
    mesStarted: {},
    stationCycles: [],
  };
}

const FAILURE: MachineStatus[] = ["ALARM", "EMERGENCY", "SAFETY_FAULT"];
const pushBounded = <T>(list: T[], item: T, limit: number) => [item, ...list].slice(0, limit);
const tailBounded = (list: string[], item: string, limit: number) => (list.length >= limit ? [...list.slice(1), item] : [...list, item]);

export function reducer(state: ConsoleState, action: Action): ConsoleState {
  switch (action.kind) {
    case "tick":
      return sample(expireCommands(state, action.now), action.now);
    case "reset":
      return {
        ...state,
        sessionStart: action.now,
        session: { produced: 0, approved: 0, rejected: 0 },
        statusTimeMs: {},
        // o tempo volta a contar a partir de agora, no estado em que a máquina está
        statusSince: state.statusSince ? { status: state.statusSince.status, at: action.now } : undefined,
        failures: 0,
        scanTimes: [],
        history: [],
        lastSampleAt: action.now,
        stationCycles: [],
        // seenPieces fica: a peça parada no leitor não pode contar de novo depois do reset
        feed: pushBounded(state.feed, { id: `reset-${action.now}`, at: new Date(action.now).toISOString(), station: "Sistema", severity: "info", text: "Contadores zerados pelo operador (só na tela, a máquina não foi afetada)" }, FEED_LIMIT),
      };
    case "invalid":
      return {
        ...state,
        invalidCount: state.invalidCount + 1,
        feed: pushBounded(state.feed, { id: `invalid-${action.receivedAt}-${state.invalidCount}`, at: new Date(action.receivedAt).toISOString(), station: "Sistema", severity: "alerta", text: `Dado inválido descartado (${action.reason})` }, FEED_LIMIT),
      };
    case "command-sent":
      return {
        ...state,
        commands: [{ commandId: action.command.data.commandId, action: action.command.data.action, sentAt: action.sentAt, orderCode: action.orderCode }, ...state.commands].slice(0, 50),
      };
    case "event":
      return applyEvent(state, action.event, action.receivedAt);
  }
}

function applyEvent(state: ConsoleState, ev: ConsoleEvent, now: number): ConsoleState {
  if (state.seenEvents.includes(ev.eventId)) return state; // idempotência por eventId

  const item = narrate(ev, {
    machineStatus: state.machine?.data.status,
    emergencyActive: state.machine?.data.emergencyActive,
    robotProgram: state.robot?.data.programStatus,
    palletFull: state.expedition?.data.pallet ? state.expedition.data.pallet.currentCount >= state.expedition.data.pallet.capacity : undefined,
    orders: state.orders,
    queueHigh: state.expedition ? state.expedition.data.outputQueue >= QUEUE_HIGH : undefined,
    connection: state.connection,
    seenPieces: new Set(state.seenPieces),
    ownCommands: new Map(state.commands.map((c) => [c.commandId, c.action])),
  });

  let next: ConsoleState = {
    ...state,
    seenEvents: tailBounded(state.seenEvents, ev.eventId, SEEN_LIMIT),
    feed: item ? pushBounded(state.feed, item, FEED_LIMIT) : state.feed,
  };

  // O módulo pode montar depois que o Shell publicou `connection.state`. Se ainda não sabemos o estado
  // e chegou telemetria, a fonte está viva: tratamos como CONNECTED até o Shell dizer o contrário.
  if (next.connection === "UNKNOWN" && (ev.type === "machine.telemetry" || ev.type === "expedition.metrics")) {
    next.connection = "CONNECTED";
  }

  const stamp = <T,>(data: T): Stamped<T> => ({ data, at: now, source: ev.source, origin: originOf(ev), quality: ev.quality ?? "GOOD" });

  switch (ev.type) {
    case "machine.telemetry": {
      // relógio local (now): o mesmo usado em statusTimes e no reset, para não misturar relógios
      const at = now;
      const prev = next.statusSince;
      if (!prev) next.statusSince = { status: ev.data.status, at };
      else if (prev.status !== ev.data.status) {
        next.statusTimeMs = { ...next.statusTimeMs, [prev.status]: (next.statusTimeMs[prev.status] ?? 0) + Math.max(0, at - prev.at) };
        next.statusSince = { status: ev.data.status, at };
        if (FAILURE.includes(ev.data.status) && !FAILURE.includes(prev.status)) next.failures += 1;
      }
      next.machine = stamp(ev.data);
      break;
    }
    case "robot.telemetry":
      next.robot = stamp(ev.data);
      break;
    case "traceability.piece-scanned": {
      if (next.seenPieces.includes(ev.data.pieceId)) break; // QR repetido não conta duas vezes
      next.seenPieces = tailBounded(next.seenPieces, ev.data.pieceId, SEEN_LIMIT);
      next.lastScan = stamp(ev.data);
      if (ev.data.result !== "PENDING") {
        next.scanTimes = [...next.scanTimes, now].slice(-SCAN_TIMES_LIMIT);
        next.session = {
          produced: next.session.produced + 1,
          approved: next.session.approved + (ev.data.result === "APPROVED" ? 1 : 0),
          rejected: next.session.rejected + (ev.data.result === "REJECTED" ? 1 : 0),
        };
      }
      break;
    }
    case "expedition.metrics":
      next.expedition = stamp(ev.data as ExpeditionData);
      next.orders = placeSlots(next.orders, (ev.data as ExpeditionData).slots);
      break;
    case "command.ack": {
      const cmd = next.commands.find((c) => c.commandId === ev.data.commandId);
      if (!cmd) break;
      next.commands = next.commands.map((c) => (c.commandId === ev.data.commandId ? { ...c, result: ev.data.result, message: ev.data.message } : c));
      if (cmd.action === "ORDER_RELEASE" && cmd.orderCode && ev.data.result !== "REJECTED") {
        next.orders = next.orders.map((o) => (o.code === cmd.orderCode && o.statusId === 1 ? { ...o, statusId: 2 } : o));
      }
      break;
    }
    case "connection.state":
      next.connection = ev.data.state;
      next.latencyMs = ev.data.latencyMs;
      break;
    case "command.requested":
      break;
    case "mes.metrics":
      next.mesMetrics = stamp(ev.data);
      break;
    case "mes.orders": {
      // lista nova do MES: mantém a posição que já sabíamos se a lista não trouxer
      const known = new Map(next.orders.map((o) => [o.code, o]));
      next.orders = ev.data.orders.map((o) => ({ ...o, color: o.color ?? o.colors?.[0], position: o.position ?? known.get(o.code)?.position }));
      next.ordersOrigin = originOf(ev);
      break;
    }
    case "mes.order-event": {
      const d = ev.data;
      const at = Date.parse(d.at);
      const code = d.trackingCode;
      // pedido que não estava na lista (o MES tem mais pedidos que o nosso mock): entra na lista
      if (!next.orders.some((o) => o.code === code)) {
        next.orders = [...next.orders, { code, productName: "Bloco Simples", statusId: 1 }];
      }
      if (d.step === "moved-in" || d.step === "started") next.orders = next.orders.map((o) => (o.code === code && o.statusId === 1 ? { ...o, statusId: 2 } : o));
      if (d.step === "completed") next.orders = next.orders.map((o) => (o.code === code ? { ...o, statusId: 3 } : o));
      if (d.componentId === EXPEDITION_COMPONENT_ID) {
        if (d.step === "started") next.mesStarted = { ...pruneStarts(next.mesStarted), [code]: at };
        if (d.step === "finished" && next.mesStarted[code] !== undefined) {
          const cycle = at - next.mesStarted[code];
          const { [code]: _done, ...rest } = next.mesStarted;
          next.mesStarted = rest;
          if (cycle > 0) next.stationCycles = [...next.stationCycles, cycle].slice(-CYCLES_LIMIT);
        }
      }
      break;
    }
  }
  return next;
}

/** guarda no máximo 50 pedidos "em andamento" (protege contra finished que nunca chega) */
function pruneStarts(starts: Record<string, number>): Record<string, number> {
  const keys = Object.keys(starts);
  if (keys.length < CYCLES_LIMIT) return starts;
  return Object.fromEntries(keys.slice(-(CYCLES_LIMIT - 1)).map((k) => [k, starts[k]]));
}

/** Atualiza a posição de cada pedido no magazine a partir da ocupação que chegou */
function placeSlots(orders: ProductionOrderMock[], slots: ExpeditionData["slots"]): ProductionOrderMock[] {
  if (!slots) return orders;
  const byCode = new Map(slots.filter((s) => s.orderCode).map((s) => [s.orderCode!, s]));
  let changed = false;
  const out = orders.map((o) => {
    const sl = byCode.get(o.code);
    const position = sl?.position;
    const color = (sl?.color as BlockColor | undefined) ?? o.color;
    if (position === o.position && color === o.color) return o;
    changed = true;
    return { ...o, position, color };
  });
  return changed ? out : orders;
}

function expireCommands(state: ConsoleState, now: number): ConsoleState {
  const expired = state.commands.filter((c) => !c.result && now - c.sentAt > ACK_TIMEOUT_MS);
  if (expired.length === 0) return state;
  const ids = new Set(expired.map((c) => c.commandId));
  let feed = state.feed;
  for (const c of expired) {
    feed = pushBounded(feed, { id: `timeout-${c.commandId}`, at: new Date(now).toISOString(), station: "Expedição", severity: "alerta", text: `Sem resposta do simulador para ${c.action} após ${ACK_TIMEOUT_MS / 1000} s` }, FEED_LIMIT);
  }
  return { ...state, feed, commands: state.commands.map((c) => (ids.has(c.commandId) ? { ...c, result: "TIMEOUT" } : c)) };
}

/** Guarda um ponto do gráfico a cada SAMPLE_EVERY_MS (só quando já há dados da máquina). */
function sample(state: ConsoleState, now: number): ConsoleState {
  if (!state.machine || now - state.lastSampleAt < SAMPLE_EVERY_MS) return state;
  const times = statusTimes(state, now);
  const elapsedMs = Object.values(times).reduce((s, v) => s + (v ?? 0), 0);
  const oee = calcularOee({
    runningMs: times.RUNNING ?? 0,
    elapsedMs,
    produced: state.session.produced,
    approved: state.session.approved,
    idealCycleTimeMs: SHIFT_CONFIG_HIPOTETICO.idealCycleTimeMs,
  }).oee;
  const point: Sample = { at: now, ppm: ppmJanela(state.scanTimes, now, state.sessionStart), oee };
  return { ...state, lastSampleAt: now, history: [...state.history, point].slice(-HISTORY_LIMIT) };
}

// ---------- seletores (leituras derivadas para a tela) ----------

/** Mediana dos ciclos medidos na estação 4 pelo MES (null se ainda não há ciclo).
 *  Usa os eventos que chegaram; se não houver, usa o que a API MES calculou (/api/Events/metrics). */
export function medianCycleMs(state: ConsoleState): number | null {
  const c = [...state.stationCycles].sort((a, b) => a - b);
  if (c.length === 0) return state.mesMetrics?.data.cicloMedianoMs["4"] ?? null;
  const m = Math.floor(c.length / 2);
  return c.length % 2 ? c[m] : (c[m - 1] + c[m]) / 2;
}

/** tempo acumulado em cada estado, incluindo o trecho atual até `now` */
export function statusTimes(state: ConsoleState, now: number): Partial<Record<MachineStatus, number>> {
  const t = { ...state.statusTimeMs };
  if (state.statusSince) t[state.statusSince.status] = (t[state.statusSince.status] ?? 0) + Math.max(0, now - state.statusSince.at);
  return t;
}

/** Dado vencido: sem telemetria da máquina há mais de STALE_AFTER_MS, ou o Shell avisou STALE */
export function isStale(state: ConsoleState, now: number): boolean {
  if (state.connection === "STALE") return true;
  if (!state.machine) return false;
  return now - state.machine.at > STALE_AFTER_MS;
}

export function effectiveConnection(state: ConsoleState, now: number): ConsoleState["connection"] {
  if (state.connection === "DISCONNECTED") return "DISCONNECTED";
  if (isStale(state, now)) return "STALE";
  return state.connection;
}
