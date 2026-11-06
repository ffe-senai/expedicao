/**
 * Junta as três fontes e decide o que mandar ao console. Separado do index.js para poder testar.
 */
import { blocksToSlots, clpToMachine, envelope, ESTACAO_EXPEDICAO, expeditionMetrics, orderForConsole, orderFromMes, stationSteps } from "./translate.js";

export function createHub({ cores, emit }) {
  let clp = null;
  let machine = null;
  let slots = null;
  let orders = null; // Map code -> pedido
  const orderStates = new Map();
  const completedTimes = [];
  let lastMetrics = null;
  let lastOrders = null;

  const sendMetrics = () => {
    if (!slots && !orders && !clp) return;
    lastMetrics = envelope("expedition.metrics", expeditionMetrics({ slots, orders: orders ? [...orders.values()] : [], clp, completedTimes }));
    emit(lastMetrics);
  };
  const mes = (step, code, at = new Date()) => emit(envelope("mes.order-event", { componentId: ESTACAO_EXPEDICAO, step, trackingCode: code, at: at.toISOString() }));

  return {
    clp(values, quality) {
      clp = values;
      machine = envelope("machine.telemetry", clpToMachine(values), { quality });
      emit(machine);
    },
    blocks(raw) {
      slots = blocksToSlots(raw, cores);
      sendMetrics();
    },
    orders(raw) {
      const next = new Map(raw.map((po) => orderFromMes(po, cores)).map((o) => [o.code, o]));
      if (orders) {
        // só gera evento do que MUDOU desde a última leitura (não repete o histórico)
        for (const [code, o] of next) {
          const prev = orders.get(code);
          if (prev && prev.statusId !== 3 && o.statusId === 3) {
            const at = o.finishedAt ? new Date(o.finishedAt) : new Date();
            // se o pedido ainda estava na expedição na última leitura, fecha o ciclo da estação 4 antes do "completed"
            const last = orderStates.get(code);
            for (const step of stationSteps(last, { componentDetails: [] })) mes(step, code, at);
            orderStates.delete(code);
            completedTimes.push(Date.now());
            mes("completed", code, at);
            emit(envelope("traceability.piece-scanned", { pieceId: code, code, scannedAt: at.toISOString(), result: "APPROVED" }));
          }
          if (prev && !(prev.rawStatusId > 3) && o.rawStatusId > 3) {
            emit(envelope("traceability.piece-scanned", { pieceId: code, code, scannedAt: new Date().toISOString(), result: "REJECTED", reason: `pedido com status ${o.rawStatusId} no MES` }));
          }
        }
      }
      orders = next;
      while (completedTimes.length > 200) completedTimes.shift();
      lastOrders = envelope("mes.orders", { orders: [...next.values()].map(orderForConsole) });
      emit(lastOrders);
      sendMetrics();
    },
    orderState(code, state) {
      const steps = stationSteps(orderStates.get(code), state);
      orderStates.set(code, state);
      for (const s of steps) mes(s, code);
    },
    snapshot: () => [machine, lastOrders, lastMetrics].filter(Boolean),
  };
}
