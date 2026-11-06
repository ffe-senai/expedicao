import { useEffect, useState } from "react";
import type { MachineStatus } from "../contracts/contrato-smart40-v0.1";
import { mtbfMs, taxaRefugo, type OeeResult } from "../domain/oee";
import type { ConsoleState } from "../domain/store";
import { Button, fmtDec, fmtDur, fmtInt, fmtPct, fmtSec, OriginTag, Section, Stat, Field } from "./ui";

export const STATE_COLOR: Record<MachineStatus, string> = {
  RUNNING: "var(--smart-status-ok)",
  IDLE: "var(--smart-status-off)",
  MAINTENANCE: "var(--smart-accent-primary)",
  ALARM: "var(--smart-status-warning)",
  EMERGENCY: "var(--smart-status-danger)",
  SAFETY_FAULT: "var(--smart-status-danger)",
  UNKNOWN: "#8f8b9b",
};
export const STATE_PT: Record<MachineStatus, string> = {
  RUNNING: "Produzindo",
  IDLE: "Parada",
  MAINTENANCE: "Manutenção",
  ALARM: "Alarme",
  EMERGENCY: "Emergência",
  SAFETY_FAULT: "Falha de segurança",
  UNKNOWN: "Desconhecido",
};

/** Distribuição do tempo por estado: uma barra única, mais fácil de ler que uma pizza pequena. */
export function TimeBar({ times }: { times: Partial<Record<MachineStatus, number>> }) {
  const entries = (Object.entries(times) as [MachineStatus, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  return (
    <div>
      <div className="exp:flex exp:items-baseline exp:justify-between exp:text-sm exp:font-bold">
        <span className="exp:text-ihm-text2">Tempo da sessão por estado da máquina</span>
        <span className="exp:text-white">{fmtDur(total)}</span>
      </div>
      <div className="exp:mt-2 exp:flex exp:h-3 exp:w-full exp:gap-[2px] exp:overflow-hidden exp:rounded-full exp:bg-black/30" role="img" aria-label="Distribuição do tempo por estado da máquina">
        {entries.map(([st, v]) => (
          <div key={st} style={{ width: `${(v / total) * 100}%`, background: STATE_COLOR[st] }} />
        ))}
      </div>
      <ul className="exp:m-0 exp:mt-2 exp:flex exp:list-none exp:flex-wrap exp:gap-x-4 exp:gap-y-1 exp:p-0 exp:text-sm">
        {entries.map(([st, v]) => (
          <li key={st} className="exp:flex exp:items-center exp:gap-1.5">
            <span aria-hidden="true" className="exp:inline-block exp:h-2.5 exp:w-2.5 exp:rounded-sm" style={{ background: STATE_COLOR[st] }} />
            <span className="exp:text-ihm-text2">{STATE_PT[st]}</span>
            <span className="exp:font-bold exp:text-white">{fmtPct(v / total, 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "Zerar contadores": dois toques (sem janela do navegador, que trava o Shell).
 * O primeiro pede confirmação por 4 s, o segundo zera. Só zera a tela; nada vai para a máquina.
 */
function ResetButton({ onReset }: { onReset: () => void }) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(false), 4_000);
    return () => clearTimeout(t);
  }, [confirm]);
  return (
    <Button
      variant={confirm ? "warn" : "quiet"}
      onClick={() => {
        if (confirm) {
          onReset();
          setConfirm(false);
        } else setConfirm(true);
      }}
      title="Zera peças, tempos, falhas e gráficos desta tela. Não envia nada para a máquina."
    >
      {confirm ? "Confirmar: zerar?" : "Zerar contadores"}
    </Button>
  );
}

/**
 * Desempenho: o OEE em destaque, os três fatores ao lado e os números da sessão embaixo.
 * O OEE é PROTÓTIPO: o ciclo ideal ainda é hipotético. O ciclo MEDIDO vem dos eventos do MES (estação 4).
 */
export function PerformancePanel({
  state,
  oee,
  runningMs,
  idealCycleTimeMs,
  ppm,
  cycleMs,
  onReset,
}: {
  state: ConsoleState;
  oee: OeeResult;
  runningMs: number;
  idealCycleTimeMs: number;
  ppm: number | null;
  /** mediana do ciclo medido na estação 4 pelo MES */
  cycleMs: number | null;
  onReset: () => void;
}) {
  const refugo = taxaRefugo(state.session.rejected, state.session.produced);
  const mtbf = mtbfMs(runningMs, state.failures);
  const base = state.machine?.origin;

  return (
    <Section
      title="Desempenho da sessão"
      className="exp:min-h-0 exp:overflow-y-auto"
      aside={
        <div className="exp:flex exp:items-center exp:gap-2">
          <OriginTag origin="calculado" extra={base === "simulado" ? "dados simulados" : undefined} />
          <ResetButton onReset={onReset} />
        </div>
      }
    >
      <div title="OEE = Disponibilidade × Performance × Qualidade" className="exp:flex exp:items-center exp:gap-4">
        <span className="exp:rounded-lg exp:border-2 exp:border-ihm-btn-edge/70 exp:bg-ihm-btn exp:px-4 exp:py-3 exp:text-2xl exp:font-bold exp:text-white">OEE</span>
        <div className="exp:min-w-0 exp:flex-1">
          <Field value={fmtPct(oee.oee)} size="xl" />
        </div>
      </div>
      <div className="exp:mt-3 exp:grid exp:grid-cols-3 exp:gap-3">
        <Stat label="Disponibilidade" value={fmtPct(oee.availability)} origin="tempo produzindo ÷ tempo decorrido" />
        <Stat label="Performance" value={fmtPct(oee.performance)} origin={`peças × ciclo ideal (${idealCycleTimeMs / 1000} s) ÷ tempo produzindo`} />
        <Stat label="Qualidade" value={fmtPct(oee.quality)} origin="peças aprovadas ÷ peças inspecionadas" />
      </div>
      {oee.performanceCapped ? <p className="exp:mt-2 exp:text-sm exp:font-bold exp:text-smart-warn">A performance passou de 100%: revise o ciclo ideal.</p> : null}

      <div className="exp:mt-3 exp:grid exp:grid-cols-3 exp:gap-3 exp:border-t exp:border-ihm-edge exp:pt-3">
        <Stat label="Produzidas" value={fmtInt(state.session.produced)} unit="peças" origin="peças inspecionadas nesta sessão (traceability.piece-scanned, sem repetir a mesma peça)" />
        <Stat label="Ritmo (PPM)" value={fmtDec(ppm)} unit="/min" origin="calculado pelo console: peças inspecionadas nos últimos 60 s" />
        <Stat label="Refugo" value={fmtPct(refugo)} origin="peças rejeitadas ÷ peças inspecionadas nesta sessão" tone={refugo !== null && refugo > 0.1 ? "atencao" : "normal"} />
        <Stat label="Falhas" value={fmtInt(state.failures)} unit={state.failures > 0 && runningMs > 0 ? `MTBF ${fmtDur(mtbf)}` : undefined} origin="entradas em alarme/emergência (MTBF = tempo produzindo ÷ falhas)" tone={state.failures > 0 ? "atencao" : "normal"} />
        <Stat label="Ciclo medido" value={fmtSec(cycleMs)} origin={`mediana de finished − started da estação 4 nos eventos do MES (${state.stationCycles.length} ciclo(s))`} />
        <Stat label="Ciclo ideal" value={fmtSec(idealCycleTimeMs)} origin="hipotético, aguardando aprovação (expedition.shift-config)" />
      </div>

      <p className="exp:mt-3 exp:text-xs exp:leading-relaxed exp:text-ihm-muted">
        {state.session.produced} peças nesta sessão. Ciclo ideal hipotético de {idealCycleTimeMs / 1000} s; o ciclo medido vem do MES. Não é medição oficial da Planta N2.
      </p>
    </Section>
  );
}
