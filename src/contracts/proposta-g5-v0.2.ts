/**
 * PROPOSTA do Grupo 5 para o contrato v0.2 — AINDA NÃO APROVADA.
 *
 * Tudo aqui é OPCIONAL e só complementa o contrato v0.1 (que continua sendo a fonte oficial).
 * Sem estes campos o módulo funciona e mostra "N/D" em vez de inventar valores.
 *
 * Revisão de 30/10/2026, depois do material novo do professor:
 *  1. origem e qualidade do dado, como no envelope v1 (Estrutura/envelope.v1.schema.json):
 *     origem em português (medido | calculado | simulado) e qualidade GOOD | UNCERTAIN | BAD;
 *  2. magazine da expedição = 12 posições (manual p. 18), em 3 andares de 4. Corrige a v0.2 anterior (28 era o estoque);
 *  3. ocupação posição a posição, como o Gestor de Estoque guarda (StorageId 2 + productionOrder);
 *  4. eventos do MES (Elipse F4) que o Node-RED já envia: moved-in, started, finished, moved-out, completed.
 */
import type { EventEnvelope, ISODateTime } from "./contrato-smart40-v0.1";

/** Origem do dado — o visualizador DEVE mostrar (telemetry-envelope-v2.json) */
export type DataOrigin = "medido" | "calculado" | "simulado";
/** Qualidade OPC UA da leitura */
export type DataQuality = "GOOD" | "UNCERTAIN" | "BAD";

/** Campos opcionais que qualquer envelope pode trazer */
export interface EnvelopeExtrasV02 {
  origin?: DataOrigin;
  quality?: DataQuality;
}

export type BlockColorV02 = "preto" | "vermelho" | "azul";

/** Uma posição ocupada no magazine da expedição */
export interface MagazineSlotV02 {
  /** 1..12 — andar 3 (de cima) tem 1 a 4, andar 2 tem 5 a 8, andar 1 tem 9 a 12 */
  position: number;
  color?: BlockColorV02;
  /** trackingCode do pedido, ex.: "OP141" */
  orderCode?: string;
}

/** Campos extras propostos para `expedition.metrics.data` */
export interface ExpeditionMetricsExtrasV02 {
  approvedTotal?: number;
  rejectedTotal?: number;
  currentOrderCode?: string;
  /** posições ocupadas; pallet.capacity passa a ser 12 */
  slots?: MagazineSlotV02[];
}

/** Parâmetros do turno — sem eles não existe Disponibilidade nem Performance aprovadas */
export type ShiftConfigEvent = EventEnvelope<
  "expedition.shift-config",
  {
    shiftId: string;
    shiftStart: ISODateTime;
    /** tempo planejado de produção do turno, em ms */
    plannedProductionMs: number;
    /** tempo de ciclo ideal por peça, em ms */
    idealCycleTimeMs: number;
  }
>;

/** Pedido como o console mostra (vem do MES: ProductionOrderViewModel do Swagger da F4 API) */
export interface ConsoleOrderV02 {
  /** trackingCode: "OP" + número */
  code: string;
  productName: string;
  /** produto BLOCO1/2/3 = 1, 2 ou 3 andares */
  floors?: number;
  /** cor de cada andar, de baixo para cima */
  colors?: BlockColorV02[];
  /** cor principal (1º andar) */
  color?: BlockColorV02;
  dueDate?: ISODateTime;
  /** productionOrderStatusId: 1 na fila, 2 em produção, 3 finalizado */
  statusId: 1 | 2 | 3;
  /** posicaoExpedicao do pedido (1..12) */
  position?: number;
}

/** Lista atual de pedidos do MES (o gateway manda a cada leitura) */
export type MesOrdersEvent = EnvelopeExtrasV02 & EventEnvelope<"mes.orders", { orders: ConsoleOrderV02[] }>;

/**
 * Indicadores da API MES (Caminho A, substitui o Elipse): GET /api/Events/metrics.
 * cicloMedianoMs = mediana de finished − started por estação ("1".."4"), em ms; null = ainda sem ciclo.
 */
export type MesMetricsEvent = EnvelopeExtrasV02 &
  EventEnvelope<
    "mes.metrics",
    {
      criadas: number;
      emProducao: number;
      concluidas: number;
      concluidasUltimaHora?: number;
      cicloMedianoMs: Partial<Record<"1" | "2" | "3" | "4", number | null>>;
      leadTimeMedianoMs?: number | null;
    }
  >;

/** Eventos do MES, na forma que o Node-RED já manda (manual p. 206 a 211) */
export type MesOrderStep = "moved-in" | "started" | "finished" | "moved-out" | "completed";
export type MesOrderEvent = EventEnvelope<
  "mes.order-event",
  {
    /** estação: Estoque 1, Processo 2, Montagem 3, Expedição 4 */
    componentId: 1 | 2 | 3 | 4;
    step: MesOrderStep;
    /** "OP" + número do pedido */
    trackingCode: string;
    at: ISODateTime;
  }
>;
