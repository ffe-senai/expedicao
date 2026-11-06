import type { ConsoleState } from "../domain/store";
import { Dot, fmtInt, TONE_TEXT, type Tone } from "./ui";

interface Step {
  name: string;
  owner: string;
  href: string;
  tone: Tone;
  state: string;
  detail: string;
}

/**
 * A linha de produção em uma faixa só, na ordem em que a peça percorre a bancada (C1).
 * Cada etapa leva à tela do grupo responsável — o console só resume, não comanda.
 */
export function LineStrip({ state, stale }: { state: ConsoleState; stale: boolean }) {
  const m = state.machine?.data;
  const r = state.robot?.data;
  const s = state.lastScan?.data;
  const e = state.expedition?.data;
  const waiting = (name: string, owner: string, href: string): Step => ({ name, owner, href, tone: "inativo", state: "Sem dados", detail: "Aguardando o primeiro evento" });
  const machineAbnormal = !!m && (m.emergencyActive || ["ALARM", "EMERGENCY", "SAFETY_FAULT"].includes(m.status));
  const running = !!m && m.status === "RUNNING" && !m.emergencyActive;

  const steps: Step[] = [
    m
      ? {
          name: "IHM",
          owner: "Grupo 2",
          href: "/ihm",
          tone: machineAbnormal ? "alarme" : running ? "normal" : "atencao",
          state: m.emergencyActive ? "Emergência" : running ? "Produzindo" : m.status === "IDLE" ? "Parada" : m.status === "MAINTENANCE" ? "Manutenção" : m.status === "UNKNOWN" ? "Desconhecido" : "Alarme",
          detail: m.mode === "AUTOMATIC" ? "Modo automático" : m.mode === "MANUAL" ? "Modo manual" : m.mode === "MAINTENANCE" ? "Modo manutenção" : "Modo não informado",
        }
      : waiting("IHM", "Grupo 2", "/ihm"),
    r
      ? {
          name: "Robô",
          owner: "Grupo 3",
          href: "/robo",
          tone: r.programStatus === "FAULT" ? "alarme" : r.programStatus === "RUNNING" ? "normal" : "atencao",
          state: r.programStatus === "FAULT" ? "Falha" : r.programStatus === "RUNNING" ? "Executando" : r.programStatus === "PAUSED" ? "Pausado" : r.programStatus === "IDLE" ? "Parado" : "Desconhecido",
          detail: `Garra ${r.gripper === "CLOSED" ? "fechada" : r.gripper === "OPEN" ? "aberta" : "sem leitura"}`,
        }
      : waiting("Robô", "Grupo 3", "/robo"),
    s
      ? {
          name: "QR Code",
          owner: "Grupo 4",
          href: "/rastreabilidade",
          tone: s.result === "REJECTED" ? "atencao" : "normal",
          state: s.result === "APPROVED" ? "Aprovada" : s.result === "REJECTED" ? "Rejeitada" : "Em inspeção",
          detail: s.pieceId,
        }
      : waiting("QR Code", "Grupo 4", "/rastreabilidade"),
    m
      ? {
          name: "Esteira",
          owner: "estimado pela IHM",
          href: "/ihm",
          tone: running ? "normal" : "atencao",
          state: running ? "Em movimento" : "Parada",
          detail: "Estimado pelo estado da máquina",
        }
      : waiting("Esteira", "estimado pela IHM", "/ihm"),
    e
      ? {
          name: "Expedição",
          owner: "Grupo 5",
          href: "/expedicao",
          tone: e.pallet && e.pallet.currentCount >= e.pallet.capacity ? "atencao" : "normal",
          state: e.pallet && e.pallet.currentCount >= e.pallet.capacity ? "Magazine cheio" : "Recebendo",
          detail: e.pallet ? `${fmtInt(e.pallet.currentCount)} de ${fmtInt(e.pallet.capacity)} no magazine` : `${fmtInt(e.outputQueue)} na fila`,
        }
      : waiting("Expedição", "Grupo 5", "/expedicao"),
  ];

  return (
    <nav aria-label="Linha de produção">
      <ol className="exp:m-0 exp:grid exp:list-none exp:grid-cols-2 exp:gap-2 exp:p-0 exp:sm:grid-cols-3 exp:lg:grid-cols-5">
        {steps.map((st, i) => {
          const tone: Tone = stale ? "inativo" : st.tone;
          return (
            <li key={st.name} className="exp:relative exp:min-w-0">
              <a
                href={st.href}
                title={`Abrir a tela da ${st.name} (${st.owner})`}
                className={`exp:group exp:flex exp:h-full exp:items-center exp:gap-3 exp:rounded-lg exp:border-2 exp:bg-ihm-btn exp:px-3 exp:py-2 exp:no-underline exp:shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_2px_4px_rgb(0_0_0/0.35)] exp:hover:bg-ihm-btn-hover ${
                  tone === "alarme" ? "exp:border-smart-danger" : tone === "atencao" ? "exp:border-smart-warn" : "exp:border-ihm-btn-edge/70"
                }`}
              >
                <span className="exp:text-xs exp:font-bold exp:text-ihm-text2">{i + 1}</span>
                <Dot tone={tone} />
                <span className="exp:min-w-0">
                  <span className="exp:block exp:text-[13px] exp:font-bold exp:text-ihm-text2">{st.name}</span>
                  <span className={`exp:block exp:truncate exp:text-[15px] exp:font-bold ${tone === "normal" ? "exp:text-white" : TONE_TEXT[tone]}`}>{stale ? "Sem atualização" : st.state}</span>
                  <span className="exp:block exp:truncate exp:text-xs exp:text-ihm-text2">{st.detail}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

