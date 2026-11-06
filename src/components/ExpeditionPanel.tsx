/**
 * Magazine da expedição — 12 posições em 3 andares de 4 (manual: p. 18 e foto da Imagem 90).
 * O andar 3 é o de cima (posições 1 a 4), como a IHM da expedição chama ("Andar 3, Coluna 1").
 * Cada posição mostra o bloco guardado (cor) e o pedido (OP). Esvaziar é só simulação.
 */
import type { CommandAction } from "../contracts/contrato-smart40-v0.1";
import type { ConsoleState } from "../domain/store";
import { BLOCK_COLOR_HEX, BLOCK_COLOR_PT, MAGAZINE_CAPACITY, MAGAZINE_FLOORS, MAGAZINE_PER_FLOOR, type BlockColor } from "../mocks/fixtures";
import { Button, fmtInt, LabelField, OriginTag, Section } from "./ui";

/** posições do andar (andar 3 = 1..4, andar 2 = 5..8, andar 1 = 9..12) */
const positionsOf = (floor: number) => Array.from({ length: MAGAZINE_PER_FLOOR }, (_, i) => (MAGAZINE_FLOORS - floor) * MAGAZINE_PER_FLOOR + i + 1);

function Slot({ position, color, orderCode, unknown = false }: { position: number; color?: string; orderCode?: string; unknown?: boolean }) {
  const filled = !!(color || orderCode);
  const hex = color ? BLOCK_COLOR_HEX[color as BlockColor] : undefined;
  return (
    <div
      title={unknown ? `Posição ${position}: sem informação` : filled ? `Posição ${position}: ${orderCode ?? "pedido N/D"}${color ? `, bloco ${BLOCK_COLOR_PT[color as BlockColor]?.toLowerCase()}` : ""}` : `Posição ${position}: livre`}
      className={`exp:relative exp:flex exp:min-h-[62px] exp:[@media(min-height:950px)]:min-h-[112px] exp:flex-col exp:items-center exp:justify-center exp:gap-1 exp:rounded-lg exp:border exp:px-1 exp:py-1.5 ${
        filled ? "exp:border-ihm-field-edge/70 exp:bg-ihm-field" : "exp:border-ihm-edge exp:bg-black/25"
      }`}
    >
      <span className={`exp:absolute exp:top-1 exp:left-1.5 exp:text-[11px] exp:font-bold ${filled ? "exp:text-white/85" : "exp:text-ihm-muted"}`}>{position}</span>
      {filled ? (
        <>
          <span aria-hidden="true" className="exp:mt-1 exp:h-5 exp:w-7 exp:rounded-[4px] exp:[@media(min-height:950px)]:h-9 exp:[@media(min-height:950px)]:w-12 exp:border exp:border-white/70 exp:shadow" style={{ background: hex ?? "transparent" }} />
          <span className="ihm-field-text exp:text-[13px] exp:font-bold exp:text-white">{orderCode ?? "N/D"}</span>
        </>
      ) : (
        <span className="exp:text-xs exp:text-ihm-muted">{unknown ? "N/D" : "livre"}</span>
      )}
    </div>
  );
}

export function ExpeditionPanel({
  state,
  canCommand,
  blockReason,
  send,
}: {
  state: ConsoleState;
  canCommand: boolean;
  blockReason?: string;
  send: (action: CommandAction) => void;
}) {
  const e = state.expedition?.data;
  const hasPallet = !!e?.pallet;
  const cap = e?.pallet?.capacity ?? MAGAZINE_CAPACITY;
  const count = e?.pallet?.currentCount ?? 0;
  const full = hasPallet && count >= cap;
  // ocupação posição a posição (proposta v0.2); sem ela, preenche na ordem só pela contagem
  const bySlot = new Map((e?.slots ?? []).map((s) => [s.position, s]));
  const hasSlots = !!e?.slots;
  const pending = state.commands.find((c) => c.action === "PALLETIZE" && !c.result);
  const last = state.commands.find((c) => c.action === "PALLETIZE" && c.result);
  const lastFailed = last && (last.result === "REJECTED" || last.result === "TIMEOUT");

  return (
    <Section title="Magazine da Expedição" className="exp:min-h-0 exp:overflow-y-auto" aside={state.expedition ? <OriginTag origin={state.expedition.origin} /> : null}>
      {!e || !hasPallet ? (
        <p className="exp:mb-3 exp:text-sm exp:text-ihm-text2">{e ? "A fonte atual não informa o magazine." : "Aguardando dados da expedição."}</p>
      ) : null}

      <div className="exp:grid exp:gap-2" role="grid" aria-label={`Magazine da expedição: ${count} de ${cap} posições ocupadas`}>
        {[3, 2, 1].map((floor) => (
          <div key={floor} role="row" className="exp:grid exp:grid-cols-[64px_repeat(4,minmax(0,1fr))] exp:items-stretch exp:gap-2">
            <span role="rowheader" className="exp:flex exp:items-center exp:justify-center exp:rounded-lg exp:border exp:border-ihm-btn-edge/70 exp:bg-ihm-btn exp:text-sm exp:font-bold exp:text-white">
              Andar {floor}
            </span>
            {positionsOf(floor).map((pos) => {
              const sl = bySlot.get(pos);
              const filledByCount = !hasSlots && hasPallet && pos <= count;
              return (
                <div role="gridcell" key={pos}>
                  <Slot position={pos} color={sl?.color} orderCode={sl?.orderCode ?? (filledByCount ? "ocupada" : undefined)} unknown={!hasPallet} />
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <div className="exp:mt-4 exp:grid exp:gap-2">
        <LabelField label="Ocupação" value={hasPallet ? `${fmtInt(count)} de ${fmtInt(cap)}` : "N/D"} tone={full ? "atencao" : "normal"} title="expedition.metrics.pallet" />
        <LabelField label="Na fila" value={fmtInt(e?.outputQueue)} unit="blocos" tone={e && e.outputQueue >= 5 ? "atencao" : "normal"} title="expedition.metrics.outputQueue" />
        <LabelField label="Pedido atual" value={e?.currentOrderCode ?? "N/D"} title="expedition.metrics.currentOrderCode (proposta v0.2)" />
        {state.mesMetrics ? (
          <LabelField
            label="Concluídos (MES)"
            value={`${fmtInt(state.mesMetrics.data.concluidas)}`}
            unit={`${fmtInt(state.mesMetrics.data.emProducao)} em produção`}
            title="API MES: /api/Events/metrics"
          />
        ) : null}
      </div>

      <div className="exp:mt-4 exp:flex exp:flex-wrap exp:items-center exp:gap-3">
        <Button onClick={() => send("PALLETIZE")} disabled={!canCommand || !!pending} title={canCommand ? "Envia o comando com simulation: true" : `Indisponível: ${blockReason}`}>
          {pending ? "Esvaziando…" : "Esvaziar magazine"}
        </Button>
        <p className={`exp:min-h-5 exp:text-sm exp:font-bold ${!canCommand || lastFailed ? "exp:text-smart-warn" : "exp:text-ihm-text2"}`}>
          {!canCommand
            ? `Indisponível: ${blockReason}.`
            : last
              ? lastFailed
                ? `Não executado: ${last.message ?? "sem resposta do simulador"}.`
                : `${last.message ?? "Comando confirmado"}.`
              : full
                ? "Magazine cheio: esvazie para liberar a fila."
                : "Comando apenas simulado."}
        </p>
      </div>
    </Section>
  );
}
