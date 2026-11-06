/**
 * Tradução dos dados REAIS da mesa para os eventos do contrato (v0.1 + proposta v0.2 do G5).
 * Tudo aqui é função pura: entra o que o CLP / MES / Gestor devolveram, sai o envelope.
 * As regras que são HIPÓTESE (ainda não confirmadas na mesa) estão marcadas assim.
 */

export const CAPACIDADE_EXPEDICAO = 12; // manual p. 18
export const ESTACAO_EXPEDICAO = 4; // componentId no MES
const STORAGE_EXPEDICAO = 2; // Gestor de Estoque: 1 = estoque, 2 = expedição (manual p. 202 a 204)

let seq = 0;
/** Monta o envelope do contrato. Origem "medido": veio da mesa. */
export function envelope(type, data, { quality = "GOOD", at = new Date() } = {}) {
  return {
    schemaVersion: "0.1.0",
    eventId: `gw-${type}-${Date.now().toString(36)}-${(++seq).toString(36)}`,
    type,
    timestamp: at.toISOString(),
    source: "gateway",
    origin: "medido",
    quality,
    data,
  };
}

/** "OP" + número, aceitando 141, "141" ou "OP141" */
export function opCode(v) {
  if (v === null || v === undefined || v === "" || v === 0 || v === "0") return undefined;
  const s = String(v).trim();
  return /^OP/i.test(s) ? `OP${s.replace(/^OP/i, "")}` : `OP${s}`;
}

/**
 * CLP (DB103 da expedição + emergência do DB9) -> machine.telemetry.
 * HIPÓTESE de estado, a confirmar com o professor:
 *  - EMERGENCY quando a cadeia de segurança caiu (segurancaOK = false) ou a emergência está ativada;
 *  - RUNNING quando está em AUTOMÁTICO com segurança OK (estação disponível para produzir);
 *  - IDLE quando a chave está em MANUAL.
 */
export function clpToMachine(s) {
  const emergency = s.emergenciaAtivada === true || s.segurancaOK === false;
  const auto = s.chaveAutomatico === true;
  return {
    status: emergency ? "EMERGENCY" : auto ? "RUNNING" : "IDLE",
    mode: auto ? "AUTOMATIC" : "MANUAL",
    emergencyActive: emergency,
    safetyInterlockOk: s.segurancaOK === true,
    alarmCodes: emergency ? ["SEGURANCA"] : [],
  };
}

/**
 * Blocos do Gestor de Estoque -> posições ocupadas do magazine da expedição.
 * Formato visto no Node-RED da mesa: [{ storageId, position, color, ... }]
 */
export function blocksToSlots(blocks, cores) {
  if (!Array.isArray(blocks)) return [];
  return blocks
    .filter((b) => Number(b?.storageId ?? b?.StorageId) === STORAGE_EXPEDICAO)
    .map((b) => ({
      position: Number(b.position),
      color: cores[Number(b.color)],
      orderCode: opCode(b.productionOrder ?? b.productionOrderCode ?? b.trackingCode),
    }))
    .filter((s) => Number.isInteger(s.position) && s.position >= 1 && s.position <= CAPACIDADE_EXPEDICAO)
    .map((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)))
    .sort((a, b) => a.position - b.position);
}

/** Lê um parâmetro do pedido pelo nome (key) */
function param(po, key) {
  const p = (po.parameters ?? []).find((x) => String(x?.key ?? "").toLowerCase() === key.toLowerCase());
  return p?.value;
}

/**
 * Pedido do MES (ProductionOrderViewModel do Swagger) -> pedido do console.
 * Produto BLOCO1/2/3 = bloco de 1, 2 ou 3 andares; cada andar tem uma cor (corAndar1..3)
 * e o pedido diz em que posição da expedição vai ficar (posicaoExpedicao) — igual ao Node-RED da mesa.
 * Se os parâmetros não tiverem nome (key), usa a posição deles, como o Node-RED faz.
 */
const INDEX_LAYOUT = {
  BLOCO1: { andares: 8, posicaoExpedicao: 9, cor: [1] },
  BLOCO2: { andares: 16, posicaoExpedicao: 17, cor: [2, 3] },
  BLOCO3: { andares: 24, posicaoExpedicao: 25, cor: [3, 4, 5] },
};
export function orderFromMes(po, cores) {
  const layout = INDEX_LAYOUT[String(po.productCode ?? "").toUpperCase()];
  const byIndex = (i) => (po.parameters ?? [])[i]?.value;
  const floors = Number(param(po, "andares") ?? (layout ? byIndex(layout.andares) : undefined)) || undefined;
  const colorCodes = [1, 2, 3].map((n, i) => param(po, `corAndar${n}`) ?? (layout && i < layout.cor.length ? byIndex(layout.cor[i]) : undefined));
  const colors = colorCodes.slice(0, floors ?? 3).map((c) => cores[Number(c)]).filter(Boolean);
  const position = Number(param(po, "posicaoExpedicao") ?? (layout ? byIndex(layout.posicaoExpedicao) : undefined)) || undefined;
  const statusId = [1, 2, 3].includes(Number(po.productionOrderStatusId)) ? Number(po.productionOrderStatusId) : undefined;
  const order = {
    code: opCode(po.trackingCode) ?? opCode(po.code) ?? String(po.id),
    productName: po.productName ?? po.productCode ?? "Bloco",
    floors,
    colors: colors.length ? colors : undefined,
    dueDate: po.dueDate ?? undefined,
    statusId: statusId ?? 1,
    // status do MES fora de 1/2/3 (ex.: falha, cancelado) — guardado para a qualidade
    rawStatusId: Number(po.productionOrderStatusId),
    position: position && position <= CAPACIDADE_EXPEDICAO ? position : undefined,
    startedAt: po.startTime ?? undefined,
    finishedAt: po.finishTime ?? undefined,
  };
  return Object.fromEntries(Object.entries(order).filter(([, v]) => v !== undefined && !(typeof v === "number" && Number.isNaN(v))));
}

/**
 * Compara o "orderstate" anterior e o novo de um pedido e gera os eventos do MES da estação 4.
 * orderstate.componentDetails = [{ componentId, currentProcessId }]: quando a expedição (4)
 * passa a ter processo, o pedido começou lá; quando volta a nulo, terminou.
 * HIPÓTESE: o horário é o da leitura (precisão = intervalo de consulta do MES).
 */
export function stationSteps(prev, next) {
  const cur = (st) => st?.componentDetails?.find((c) => Number(c.componentId) === ESTACAO_EXPEDICAO)?.currentProcessId ?? null;
  const a = cur(prev);
  const b = cur(next);
  if (a === null && b !== null) return ["moved-in", "started"];
  if (a !== null && b === null) return ["finished", "moved-out"];
  return [];
}

/** Monta expedition.metrics a partir do que se sabe agora */
export function expeditionMetrics({ slots, orders, clp, completedTimes, now = Date.now() }) {
  const ordersArr = orders ?? [];
  const completed = ordersArr.filter((o) => o.statusId === 3).length;
  const failed = ordersArr.filter((o) => o.rawStatusId > 3).length;
  const inProduction = ordersArr.filter((o) => o.statusId === 2);
  const current = opCode(clp?.numeroPedido) ?? inProduction[0]?.code;
  const ppm = (completedTimes ?? []).filter((t) => now - t <= 60_000).length;
  const data = {
    producedTotal: completed + failed,
    piecesPerMinute: ppm,
    // HIPÓTESE: "na fila" = pedidos em produção que ainda vão chegar à expedição
    outputQueue: inProduction.length,
    activeOrders: ordersArr.filter((o) => o.statusId !== 3 && !(o.rawStatusId > 3)).length,
    approvedTotal: completed,
    rejectedTotal: failed,
    currentOrderCode: current,
  };
  if (slots) {
    data.pallet = { currentCount: slots.length, capacity: CAPACIDADE_EXPEDICAO };
    data.slots = slots;
  }
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

/** Pedido -> forma enviada ao console (sem campos internos) */
export function orderForConsole(o) {
  const { rawStatusId: _r, startedAt: _s, finishedAt: _f, ...rest } = o;
  return { ...rest, color: o.colors?.[0] };
}
