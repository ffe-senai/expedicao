/**
 * Tudo que o console aceita do barramento: os eventos do contrato v0.1 (oficial)
 * + o evento do MES e os campos de origem/qualidade da proposta v0.2 (opcionais).
 */
import type { EventSource, Smart40Event } from "./contrato-smart40-v0.1";
import type { DataOrigin, EnvelopeExtrasV02, MesMetricsEvent, MesOrderEvent, MesOrdersEvent } from "./proposta-g5-v0.2";

export type ConsoleEvent = (Smart40Event | MesOrderEvent | MesOrdersEvent | MesMetricsEvent) & EnvelopeExtrasV02;

/** Origem a mostrar na tela: a que veio no envelope, ou deduzida da fonte (mock → simulado, gateway → medido) */
export const originOf = (ev: { origin?: DataOrigin; source: EventSource }): DataOrigin => ev.origin ?? (ev.source === "gateway" ? "medido" : "simulado");
