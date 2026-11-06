/**
 * Consulta à API MES (Caminho A: a API do Grupo 5 que substitui o Elipse F4).
 * A SPA só CONSULTA (GET): /api/Events/metrics e /api/Events/orders. Quem grava eventos é o agente local.
 * Cada resposta vira um evento do barramento (mes.metrics / mes.orders) e passa pelo validate.ts como qualquer outro.
 * Se a API cair, nada quebra: a tela mantém o último valor e o restante continua.
 * Pedido que passa a CONCLUIDA depois da 1ª leitura vira peça aprovada (traceability.piece-scanned),
 * para Produzidas, Qualidade e Performance funcionarem também no Caminho A (o histórico antigo não conta).
 */
import { BUS_PREFIX, newId } from "./eventBus";

const STATUS: Record<string, 1 | 2 | 3> = { CRIADA: 1, EM_PRODUCAO: 2, CONCLUIDA: 3 };

export function startApiMesPoller(baseUrl: string, { target = window as EventTarget, intervalMs = 5_000 } = {}) {
  const base = baseUrl.replace(/\/$/, "");
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const ctrl = new AbortController();
  let anterior: Map<string, string> | null = null;

  const emit = (type: string, data: unknown) =>
    target.dispatchEvent(
      new CustomEvent(BUS_PREFIX + type, {
        detail: { schemaVersion: "0.1.0", eventId: newId("api-mes"), type, timestamp: new Date().toISOString(), source: "gateway", origin: "medido", data },
      }),
    );

  const tick = async () => {
    try {
      const [m, o] = await Promise.all([
        fetch(`${base}/api/Events/metrics`, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : null)),
        fetch(`${base}/api/Events/orders?limit=50`, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (m) {
        const { criadas, emProducao, concluidas, concluidasUltimaHora, cicloMedianoMs, leadTimeMedianoMs } = m;
        emit("mes.metrics", { criadas, emProducao, concluidas, concluidasUltimaHora, cicloMedianoMs, leadTimeMedianoMs });
      }
      if (o?.ordens) {
        const agora = new Map<string, string>(o.ordens.map((x: { trackingCode: string; status: string }) => [x.trackingCode, x.status]));
        if (anterior) {
          for (const [code, status] of agora) {
            if (status === "CONCLUIDA" && anterior.get(code) !== "CONCLUIDA") {
              emit("traceability.piece-scanned", { pieceId: code, code, scannedAt: new Date().toISOString(), result: "APPROVED" });
            }
          }
        }
        anterior = agora;
        emit("mes.orders", {
          orders: o.ordens
            .filter((x: { trackingCode?: unknown; status?: unknown }) => typeof x.trackingCode === "string" && STATUS[String(x.status)])
            .map((x: { trackingCode: string; status: string }) => ({ code: x.trackingCode, productName: "Pedido", statusId: STATUS[x.status] })),
        });
      }
    } catch {
      /* API fora do ar ou módulo desmontado: tenta de novo no próximo ciclo */
    }
    if (!stopped) timer = setTimeout(tick, intervalMs);
  };
  tick();

  return () => {
    stopped = true;
    clearTimeout(timer);
    ctrl.abort();
  };
}
