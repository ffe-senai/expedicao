import type { ReactNode } from "react";
import type { DataOrigin } from "../contracts/proposta-g5-v0.2";

export const fmtInt = (n: number | null | undefined) => (n === null || n === undefined ? "N/D" : n.toLocaleString("pt-BR"));
export const fmtDec = (n: number | null | undefined, digits = 1) =>
  n === null || n === undefined ? "N/D" : n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const fmtPct = (n: number | null | undefined, digits = 1) => (n === null || n === undefined ? "N/D" : `${fmtDec(n * 100, digits)}%`);
export const fmtDur = (ms: number | null | undefined) => {
  if (ms === null || ms === undefined) return "N/D";
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`;
};
export const fmtSec = (ms: number | null | undefined) => (ms === null || ms === undefined ? "N/D" : `${fmtDec(ms / 1000)} s`);
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour12: false });

/**
 * Princípio visual (ISA-101, norma de IHM de alto desempenho): o normal é neutro;
 * cor forte só aparece quando algo sai do normal. O verde da IHM marca o que está SELECIONADO.
 */
export type Tone = "normal" | "atencao" | "alarme" | "inativo";

export const TONE_TEXT: Record<Tone, string> = {
  normal: "exp:text-white",
  atencao: "exp:text-smart-warn",
  alarme: "exp:text-smart-danger",
  inativo: "exp:text-ihm-muted",
};
export const TONE_DOT: Record<Tone, string> = {
  normal: "exp:bg-smart-ok",
  atencao: "exp:bg-smart-warn",
  alarme: "exp:bg-smart-danger",
  inativo: "exp:bg-smart-off",
};

export function Dot({ tone }: { tone: Tone }) {
  return <span aria-hidden="true" className={`exp:inline-block exp:h-2.5 exp:w-2.5 exp:shrink-0 exp:rounded-full exp:ring-2 exp:ring-black/30 ${TONE_DOT[tone]}`} />;
}

/** Bloco de conteúdo no estilo da IHM: título branco em negrito, área levemente mais escura que o fundo. */
export function Section({ title, aside, children, className = "" }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`exp:min-w-0 exp:rounded-xl exp:border exp:border-ihm-edge exp:bg-ihm-panel exp:p-4 ${className}`}>
      <header className="exp:mb-3 exp:flex exp:flex-wrap exp:items-center exp:justify-between exp:gap-2">
        <h2 className="exp:text-[17px] exp:font-bold exp:text-white">{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

const ORIGIN_STYLE: Record<DataOrigin, string> = {
  medido: "exp:border-ihm-sel-edge exp:text-ihm-sel-edge",
  calculado: "exp:border-ihm-field-edge exp:text-ihm-field-edge",
  simulado: "exp:border-smart-warn exp:text-smart-warn",
};
const ORIGIN_HINT: Record<DataOrigin, string> = {
  medido: "Valor lido da máquina",
  calculado: "Valor calculado pelo console a partir de outros dados",
  simulado: "Valor gerado por simulador — não é medição da Planta N2",
};

/** Origem do dado (proposta v0.2): medido, calculado ou simulado. O visualizador deve sempre mostrar. */
export function OriginTag({ origin, extra }: { origin: DataOrigin; extra?: string }) {
  return (
    <span title={ORIGIN_HINT[origin]} className={`exp:rounded-full exp:border exp:px-2 exp:py-0.5 exp:text-[11px] exp:font-bold exp:uppercase exp:tracking-wide ${ORIGIN_STYLE[origin]}`}>
      {origin}
      {extra ? ` · ${extra}` : ""}
    </span>
  );
}

/** Campo de valor lilás, como "16.39 mm" na IHM da expedição. */
export function Field({ value, unit, size = "md", tone = "normal", dim = false }: { value: string; unit?: string; size?: "sm" | "md" | "lg" | "xl"; tone?: Tone; dim?: boolean }) {
  const sz = { sm: "exp:px-2 exp:py-1 exp:text-sm", md: "exp:px-3 exp:py-1.5 exp:text-lg exp:[@media(min-height:950px)]:py-3 exp:[@media(min-height:950px)]:text-2xl", lg: "exp:px-4 exp:py-2 exp:text-3xl", xl: "exp:px-4 exp:py-3 exp:text-5xl exp:sm:text-6xl exp:[@media(min-height:950px)]:py-6 exp:[@media(min-height:950px)]:text-7xl" }[size];
  const toneCls = tone === "alarme" ? "exp:ring-2 exp:ring-smart-danger" : tone === "atencao" ? "exp:ring-2 exp:ring-smart-warn" : "";
  return (
    <div
      className={`ihm-field-text exp:flex exp:w-full exp:min-w-0 exp:items-baseline exp:justify-center exp:gap-1 exp:rounded-lg exp:border exp:border-ihm-field-edge/60 exp:font-bold exp:leading-none exp:text-white ${
        dim ? "exp:bg-ihm-field-dim" : "exp:bg-ihm-field"
      } ${sz} ${toneCls}`}
    >
      <span className="exp:truncate">{value}</span>
      {unit && value !== "N/D" ? <span className="exp:text-[0.6em] exp:font-bold exp:opacity-90">{unit}</span> : null}
    </div>
  );
}

/** Rótulo + campo, um embaixo do outro. A origem do número fica no tooltip. */
export function Stat({ label, value, unit, origin, tone = "normal" }: { label: string; value: string; unit?: string; origin: string; tone?: Tone }) {
  return (
    <div title={`Origem: ${origin}`} className="exp:flex exp:min-w-0 exp:flex-col exp:gap-1.5">
      <span className="exp:truncate exp:text-sm exp:font-bold exp:text-ihm-text2">{label}</span>
      <Field value={value} unit={unit} tone={tone} />
    </div>
  );
}

/** Rótulo cinza + campo lilás na mesma linha, como "Andar 3 [16.39 mm]" na IHM. */
export function LabelField({ label, value, unit, title, tone = "normal" }: { label: string; value: string; unit?: string; title?: string; tone?: Tone }) {
  return (
    <div title={title} className="exp:grid exp:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] exp:items-center exp:gap-2">
      <span className="exp:rounded-lg exp:border exp:border-ihm-btn-edge/70 exp:bg-ihm-btn exp:px-3 exp:py-1.5 exp:text-center exp:text-sm exp:font-bold exp:text-white">{label}</span>
      <Field value={value} unit={unit} tone={tone} />
    </div>
  );
}

/**
 * Botão da IHM: cinza-arroxeado com borda clara e texto branco em negrito.
 * `selected` deixa verde, como "Atuador Vertical" quando escolhido.
 */
export function Button({
  children,
  onClick,
  disabled,
  title,
  selected = false,
  variant = "primary",
  className = "",
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  selected?: boolean;
  variant?: "primary" | "quiet" | "warn";
  className?: string;
}) {
  const size = variant === "quiet" ? "exp:px-3 exp:py-1.5 exp:text-sm" : "exp:px-4 exp:py-2.5 exp:text-[15px]";
  const look = selected
    ? "exp:border-ihm-sel-edge exp:bg-ihm-sel"
    : variant === "warn"
      ? "exp:border-smart-warn exp:bg-ihm-btn exp:text-smart-warn"
      : "exp:border-ihm-btn-edge/70 exp:bg-ihm-btn exp:hover:enabled:bg-ihm-btn-hover";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={selected || undefined}
      className={`exp:inline-flex exp:cursor-pointer exp:items-center exp:justify-center exp:gap-2 exp:rounded-lg exp:border-2 exp:font-bold exp:text-white exp:shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_2px_4px_rgb(0_0_0/0.35)] exp:transition-colors exp:disabled:cursor-not-allowed exp:disabled:opacity-40 ${size} ${look} ${className}`}
    >
      {children}
    </button>
  );
}
