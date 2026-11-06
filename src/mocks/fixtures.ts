/**
 * Dados MOCK — sintéticos, mas com os nomes e códigos REAIS da planta (Manual de Operação N2):
 *  - pedidos do MES (Elipse F4): código "OP" + número; situação 1 = na fila, 2 = em produção, 3 = finalizado
 *    (campo productionOrderStatusId, manual p. 197);
 *  - produto "Bloco Simples", nas cores do Gestor de Estoque: preto, vermelho, azul (Imagem 50);
 *  - magazine da expedição com 12 posições (p. 18), em 3 andares de 4 posições (foto da Imagem 90).
 */

export type BlockColor = "preto" | "vermelho" | "azul";
export const BLOCK_COLORS: BlockColor[] = ["preto", "vermelho", "azul"];
export const BLOCK_COLOR_PT: Record<BlockColor, string> = { preto: "Preto", vermelho: "Vermelho", azul: "Azul" };
/** cor de desenho de cada bloco na tela */
export const BLOCK_COLOR_HEX: Record<BlockColor, string> = { preto: "#1b1b1f", vermelho: "#d6312b", azul: "#2f56d6" };

/** productionOrderStatusId do MES */
export type OrderStatusId = 1 | 2 | 3;
export const ORDER_STATUS_PT: Record<OrderStatusId, string> = { 1: "Na fila", 2: "Em produção", 3: "Finalizado" };

export interface ProductionOrderMock {
  /** trackingCode do MES: "OP" + número do pedido */
  code: string;
  productName: string;
  /** cor do bloco (1º andar); pode faltar em pedido que o console só conheceu por um evento do MES */
  color?: BlockColor;
  /** cor de cada andar (produto de 1 a 3 andares) */
  colors?: BlockColor[];
  floors?: number;
  /** data de entrega (ISO 8601); falta em pedido conhecido só por evento do MES */
  dueDate?: string;
  statusId: OrderStatusId;
  /** posição do bloco no magazine da expedição (1..12), quando já foi guardado */
  position?: number;
}

const due = (day: number) => `2026-11-${String(day).padStart(2, "0")}T18:00:00Z`;

export const ORDERS_MOCK: ProductionOrderMock[] = [
  { code: "OP141", productName: "Bloco Simples", color: "vermelho", dueDate: due(3), statusId: 2 },
  { code: "OP142", productName: "Bloco Simples", color: "azul", dueDate: due(3), statusId: 1 },
  { code: "OP143", productName: "Bloco Simples", color: "preto", dueDate: due(4), statusId: 1 },
  { code: "OP144", productName: "Bloco Simples", color: "vermelho", dueDate: due(4), statusId: 1 },
  { code: "OP145", productName: "Bloco Simples", color: "azul", dueDate: due(5), statusId: 1 },
  { code: "OP146", productName: "Bloco Simples", color: "preto", dueDate: due(5), statusId: 1 },
];

/** Magazine da expedição: 3 andares × 4 posições. Andar 3 é o de cima (posições 1 a 4), como na foto do manual. */
export const MAGAZINE_FLOORS = 3;
export const MAGAZINE_PER_FLOOR = 4;
export const MAGAZINE_CAPACITY = MAGAZINE_FLOORS * MAGAZINE_PER_FLOOR;

/** Número da estação no MES (componentId): Estoque 1, Processo 2, Montagem 3, Expedição 4 */
export const EXPEDITION_COMPONENT_ID = 4;

/**
 * Parâmetros HIPOTÉTICOS do turno para o protótipo de OEE.
 * O ciclo ideal precisa ser aprovado pelo professor (proposta v0.2: expedition.shift-config).
 * O console mostra ao lado o ciclo MEDIDO pelos eventos do MES, para comparar.
 */
export const SHIFT_CONFIG_HIPOTETICO = {
  idealCycleTimeMs: 3_500,
};
