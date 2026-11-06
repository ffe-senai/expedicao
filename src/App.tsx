import { useEffect, useMemo, useState } from "react";
import { startApiMesPoller } from "./bus/apiMes";
import { ChartsPanel } from "./components/ChartsPanel";
import { ExpeditionPanel } from "./components/ExpeditionPanel";
import { Feed } from "./components/Feed";
import { BackChevron, CircuitBg, IhmHeader, IhmNote } from "./components/IhmFrame";
import { LineStrip } from "./components/LineStrip";
import { OrdersTable } from "./components/OrdersTable";
import { PerformancePanel, TimeBar } from "./components/PerformancePanel";
import { SimPanel } from "./components/SimPanel";
import { Button, Dot, fmtTime, Section, type Tone } from "./components/ui";
import { calcularOee, ppmJanela } from "./domain/oee";
import { effectiveConnection, medianCycleMs, statusTimes } from "./domain/store";
import { useConsole } from "./domain/useConsole";
import { SHIFT_CONFIG_HIPOTETICO } from "./mocks/fixtures";
import type { MockProducer } from "./mocks/mockProducer";

/** Só existe no modo isolado (npm run dev): qual fonte de dados está fazendo o papel do App Shell */
export interface StandaloneInfo {
  fonte: "interno" | "professor" | "mesa" | "nuvem";
  mock?: MockProducer;
  wsUrl?: string;
}

const CONN: Record<string, { tone: Tone; label: string }> = {
  CONNECTED: { tone: "normal", label: "Conectado" },
  CONNECTING: { tone: "atencao", label: "Conectando" },
  STALE: { tone: "atencao", label: "Sem atualização" },
  DISCONNECTED: { tone: "alarme", label: "Desconectado" },
  UNKNOWN: { tone: "inativo", label: "Aguardando o App Shell" },
};

/** As telas do console, como as telas da IHM (Menu → Manual → Configurações) */
type Screen = "producao" | "graficos" | "pedidos";
const SCREENS: { id: Screen; label: string }[] = [
  { id: "producao", label: "Produção" },
  { id: "graficos", label: "Gráficos" },
  { id: "pedidos", label: "Pedidos" },
];

export interface AppProps {
  /** onde o barramento `smart40:*` é publicado (padrão: window) */
  bus?: EventTarget;
  /** presente só no modo isolado: a fonte de dados e os controles de teste */
  standalone?: StandaloneInfo;
}

export function App({ bus, standalone }: AppProps) {
  const { state, now, sendCommand, resetCounters } = useConsole(bus);

  // API MES (Caminho A): se a URL estiver configurada no build, consulta a cada 5 s; para ao desmontar
  const apiMesUrl = import.meta.env.VITE_SMART40_API_MES_URL;
  useEffect(() => (apiMesUrl ? startApiMesPoller(apiMesUrl, { target: bus ?? window }) : undefined), [apiMesUrl, bus]);
  const [screen, setScreen] = useState<Screen>("producao");
  const conn = effectiveConnection(state, now);
  const stale = conn === "STALE" || conn === "DISCONNECTED";
  const emergency = !!state.machine?.data.emergencyActive;
  const badQuality = state.machine && state.machine.quality !== "GOOD" ? state.machine.quality : null;

  const times = statusTimes(state, now);
  const runningMs = times.RUNNING ?? 0;
  const elapsedMs = Object.values(times).reduce((s, v) => s + (v ?? 0), 0);
  const oee = useMemo(
    () => calcularOee({ runningMs, elapsedMs, produced: state.session.produced, approved: state.session.approved, idealCycleTimeMs: SHIFT_CONFIG_HIPOTETICO.idealCycleTimeMs }),
    [runningMs, elapsedMs, state.session.produced, state.session.approved],
  );
  const ppm = ppmJanela(state.scanTimes, now, state.sessionStart);
  const cycleMs = medianCycleMs(state);

  // Sem conexão, com dado vencido ou em emergência, os comandos simulados ficam bloqueados
  // Com dados reais da mesa o console é só leitura: nenhum botão finge mandar comando para a máquina
  const realData = state.machine?.origin === "medido" || state.expedition?.origin === "medido" || state.ordersOrigin === "medido";
  const blockReason = realData
    ? "somente leitura com dados reais da mesa"
    : conn === "DISCONNECTED" ? "sem conexão" : stale ? "dados desatualizados" : emergency ? "emergência ativa" : conn !== "CONNECTED" ? "aguardando conexão" : undefined;
  const canCommand = !blockReason;
  const lastAt = state.machine ? new Date(state.machine.at).toISOString() : null;
  const simulated = !state.machine || state.machine.origin === "simulado";
  // Caminho A publicado sem a URL do broker: ainda não há telemetria, mas a API MES funciona
  const semBroker = standalone?.fonte === "nuvem" && !standalone.wsUrl;
  const nota = !state.machine
    ? semBroker ? "Aguardando o broker do Grupo 1. Nenhum comando chega à máquina." : "Aguardando dados da máquina. Nenhum comando chega à máquina."
    : simulated ? "Dados simulados. Nenhum comando chega à máquina." : "Dados reais da mesa. Console somente leitura.";

  return (
    <div className="expedicao-oee-scope exp:relative exp:isolate exp:flex exp:min-h-full exp:flex-col exp:overflow-hidden exp:px-4 exp:pt-4 exp:pb-4 exp:lg:h-[100dvh] exp:lg:px-6">
      <CircuitBg />
      <IhmHeader title="Estação de Expedição" now={now} />

      {emergency ? (
        <div role="alert" className="exp:relative exp:mb-3 exp:flex exp:flex-wrap exp:items-baseline exp:gap-x-4 exp:rounded-xl exp:border-2 exp:border-white/60 exp:bg-smart-danger exp:px-5 exp:py-2 exp:text-white">
          <p className="exp:text-lg exp:font-bold">Parada de emergência acionada</p>
          <p className="exp:text-sm exp:font-bold exp:opacity-90">Comandos bloqueados até o reset na IHM. Este aviso não substitui o botão físico.</p>
        </div>
      ) : semBroker ? (
        <div role="status" className="exp:relative exp:mb-3 exp:flex exp:flex-wrap exp:items-baseline exp:gap-x-4 exp:rounded-xl exp:border-2 exp:border-ihm-field exp:bg-black/30 exp:px-5 exp:py-2">
          <p className="exp:font-bold exp:text-white">Aguardando o broker do Grupo 1</p>
          <p className="exp:text-sm exp:font-bold exp:text-ihm-text2">Máquina e robô aparecem quando o agente local estiver publicando. Pedidos e concluídos já vêm da API MES.</p>
        </div>
      ) : conn === "DISCONNECTED" ? (
        <div role="alert" className="exp:relative exp:mb-3 exp:flex exp:flex-wrap exp:items-baseline exp:gap-x-4 exp:rounded-xl exp:border-2 exp:border-smart-danger exp:bg-black/30 exp:px-5 exp:py-2">
          <p className="exp:font-bold exp:text-smart-danger">Conexão perdida</p>
          <p className="exp:text-sm exp:font-bold exp:text-ihm-text2">Tentando reconectar. Os números abaixo são os últimos recebidos.</p>
        </div>
      ) : conn === "STALE" || badQuality ? (
        <div role="status" className="exp:relative exp:mb-3 exp:rounded-xl exp:border-2 exp:border-smart-warn exp:bg-black/30 exp:px-5 exp:py-2 exp:text-sm exp:font-bold exp:text-smart-warn">
          {conn === "STALE" ? "Nenhuma atualização da máquina nos últimos segundos." : `Qualidade do dado da máquina: ${badQuality === "BAD" ? "RUIM" : "INCERTA"}. Confira antes de usar os números.`}
        </div>
      ) : null}

      <div className="exp:relative exp:grid exp:min-h-0 exp:flex-1 exp:grid-cols-1 exp:gap-4 exp:lg:grid-cols-[170px_minmax(0,1fr)]">
        {/* coluna da esquerda: voltar, telas, conexão e aviso — como a lateral das IHMs */}
        <aside className="exp:flex exp:flex-row exp:flex-wrap exp:items-center exp:gap-3 exp:lg:flex-col exp:lg:flex-nowrap exp:lg:items-stretch">
          <BackChevron />
          <nav aria-label="Telas do console" className="exp:flex exp:flex-1 exp:flex-row exp:gap-2 exp:lg:flex-none exp:lg:flex-col">
            {SCREENS.map((s) => (
              <Button key={s.id} selected={screen === s.id} onClick={() => setScreen(s.id)} className="exp:flex-1 exp:lg:flex-none exp:lg:py-3.5">
                {s.label}
              </Button>
            ))}
          </nav>
          <div className="exp:flex exp:items-center exp:gap-2 exp:text-sm exp:font-bold exp:lg:mt-2" title={state.latencyMs !== undefined ? `Latência ${state.latencyMs} ms` : undefined}>
            <Dot tone={semBroker ? "inativo" : CONN[conn].tone} />
            <span className="exp:text-white">{semBroker ? "Sem broker" : CONN[conn].label}</span>
          </div>
          {lastAt ? <p className="exp:text-xs exp:font-bold exp:text-ihm-text2">Atualizado às {fmtTime(lastAt)}</p> : null}
          <div className="exp:hidden exp:lg:mt-auto exp:lg:block">
            <IhmNote>{nota}</IhmNote>
          </div>
        </aside>

        {/* se algum aviso ocupar espaço, a área principal rola por dentro e o cabeçalho continua fixo */}
        <main className={`exp:flex exp:min-h-0 exp:min-w-0 exp:flex-col exp:gap-4 exp:lg:overflow-y-auto ${stale ? "exp:opacity-60" : ""}`}>
          {screen === "producao" ? (
            <>
              <LineStrip state={state} stale={stale} />
              <div className="exp:grid exp:min-h-0 exp:flex-1 exp:grid-cols-1 exp:gap-4 exp:xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.95fr)]">
                <PerformancePanel state={state} oee={oee} runningMs={runningMs} idealCycleTimeMs={SHIFT_CONFIG_HIPOTETICO.idealCycleTimeMs} ppm={ppm} cycleMs={cycleMs} onReset={resetCounters} />
                <ExpeditionPanel state={state} canCommand={canCommand} blockReason={blockReason} send={(a) => sendCommand(a)} />
                <Feed items={state.feed} className="exp:xl:h-full" />
              </div>
            </>
          ) : screen === "graficos" ? (
            <div className="exp:flex exp:min-h-0 exp:flex-1 exp:flex-col exp:gap-4 exp:overflow-auto">
              <ChartsPanel state={state} />
              <Section title="Tempo por estado">
                <TimeBar times={times} />
              </Section>
            </div>
          ) : (
            <OrdersTable state={state} canCommand={canCommand} blockReason={blockReason} send={sendCommand} className="exp:flex-1" />
          )}
          <p className="exp:text-xs exp:text-ihm-muted">
            Sprint 2 · contrato v0.1.0 + proposta v0.2 do Grupo 5 · nenhum comando físico configurado
            {state.invalidCount > 0 ? ` · ${state.invalidCount} dado(s) inválido(s) descartado(s)` : ""}
          </p>
        </main>
      </div>

      <div className="exp:relative exp:mt-3 exp:lg:hidden">
        <IhmNote>{nota}</IhmNote>
      </div>

      {standalone ? <SimPanel standalone={standalone} /> : null}
    </div>
  );
}
