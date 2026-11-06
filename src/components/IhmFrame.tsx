/**
 * Moldura das IHMs da mesa SMART 4.0 (manual da Planta N2, telas KTP700):
 *  - título "ESTAÇÃO DE ..." em maiúsculas com serifa, no canto superior esquerdo;
 *  - selo branco "Smart4.0" com o cubo dos dois lados, centralizado sobre a linha branca do topo;
 *  - hora "HH : MM : SS" e data "DD / MM / AAAA" à direita;
 *  - seta dupla verde « para voltar ao menu;
 *  - fundo grafite com traços de circuito verdes.
 * Recriado em SVG/CSS (nenhuma imagem copiada).
 */
import type { ReactNode } from "react";

const dois = (n: number) => String(n).padStart(2, "0");

/** Cubo do selo: topo cinza, faces coloridas (como na plaquinha do painel da mesa) */
function Cube({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <polygon points="16,2 29,9 16,16 3,9" fill="#9aa0a8" />
      <polygon points="3,9 16,16 16,23 3,16" fill="#f0bf2c" />
      <polygon points="3,16 16,23 16,30 3,23" fill="#2f63d0" />
      <polygon points="29,9 16,16 16,23 29,16" fill="#d8392c" />
      <polygon points="29,16 16,23 16,30 29,23" fill="#e9e9ee" />
      <polygon points="16,2 29,9 29,23 16,30 3,23 3,9" fill="none" stroke="#3b3b44" strokeWidth="1.2" />
    </svg>
  );
}

export function Smart40Seal() {
  return (
    <div className="exp:flex exp:items-center exp:gap-3 exp:rounded-full exp:border-2 exp:border-white exp:bg-white exp:px-4 exp:py-1.5 exp:shadow-[0_2px_8px_rgb(0_0_0/0.45)]" aria-label="Smart 4.0">
      <Cube />
      <span className="exp:text-[26px] exp:leading-none exp:text-[#5d5b66]" style={{ fontFamily: '"Segoe UI", Tahoma, sans-serif', letterSpacing: "0.01em" }}>
        Smart4.0
      </span>
      <Cube />
    </div>
  );
}

export function IhmHeader({ title, now }: { title: string; now: number }) {
  const d = new Date(now);
  const hora = `${dois(d.getHours())} : ${dois(d.getMinutes())} : ${dois(d.getSeconds())}`;
  const data = `${dois(d.getDate())} / ${dois(d.getMonth() + 1)} / ${d.getFullYear()}`;
  return (
    <header className="exp:relative exp:grid exp:grid-cols-1 exp:items-center exp:gap-2 exp:pb-3 exp:md:grid-cols-[1fr_auto_1fr]">
      {/* linha branca do topo, que o selo "corta" */}
      <span aria-hidden="true" className="exp:absolute exp:right-0 exp:left-0 exp:top-[46px] exp:hidden exp:h-[3px] exp:rounded-full exp:bg-white/90 exp:md:block" />
      <h1 className="exp:relative exp:text-[26px] exp:font-bold exp:uppercase exp:leading-none exp:tracking-wide exp:text-white exp:md:pb-6 exp:lg:text-[30px]" style={{ fontFamily: "var(--font-ihm-title)" }}>
        {title}
      </h1>
      <div className="exp:relative exp:flex exp:justify-center exp:md:pt-3">
        <Smart40Seal />
      </div>
      <p className="exp:relative exp:flex exp:justify-end exp:gap-6 exp:text-xl exp:font-bold exp:text-white exp:md:pb-6 exp:lg:text-2xl" aria-label="Hora e data">
        <time dateTime={d.toISOString()}>{hora}</time>
        <span>{data}</span>
      </p>
    </header>
  );
}

/** Seta dupla verde da IHM ("Volta para Menu") */
export function BackChevron({ href = "/", label = "Volta para Menu" }: { href?: string; label?: string }) {
  return (
    <a href={href} className="exp:group exp:flex exp:flex-col exp:items-center exp:gap-1 exp:rounded-xl exp:p-2 exp:no-underline exp:focus-visible:outline-2" title="Voltar ao menu do App Shell">
      <svg width="104" height="84" viewBox="0 0 104 84" aria-hidden="true" className="exp:drop-shadow-[0_0_10px_rgb(95_211_90/0.55)] exp:transition-transform exp:group-hover:-translate-x-1">
        <defs>
          <linearGradient id="g5-chev" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8ef07a" />
            <stop offset="1" stopColor="#3fbf48" />
          </linearGradient>
        </defs>
        <polyline points="50,8 16,42 50,76" fill="none" stroke="url(#g5-chev)" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
        <polyline points="88,8 54,42 88,76" fill="none" stroke="url(#g5-chev)" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="exp:text-[15px] exp:font-bold exp:text-white">{label}</span>
    </a>
  );
}

/** Traços de circuito verdes no fundo (decorativo, não recebe clique) */
export function CircuitBg() {
  const trace = "exp:fill-none exp:stroke-[#3fdc4a]";
  return (
    <svg aria-hidden="true" className="exp:pointer-events-none exp:absolute exp:right-0 exp:bottom-0 exp:h-[420px] exp:w-[560px] exp:opacity-35" viewBox="0 0 560 420">
      <defs>
        <filter id="g5-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter="url(#g5-glow)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path className={trace} d="M560 120 H470 L420 170 V300 L380 340 H250" />
        <path className={trace} d="M560 170 H500 L460 210 V330 L420 370 H300 L270 400 V420" />
        <path className={trace} d="M560 230 H520 L490 260 V420" />
        <path className={trace} d="M560 300 H540 L530 310 V420" />
        <path className={trace} d="M380 420 V380 L350 350 H180 L140 310 H60" />
        <path className={trace} d="M120 420 L170 370 H240" />
        <circle cx="250" cy="340" r="5" className="exp:fill-[#8ef07a]" />
        <circle cx="60" cy="310" r="5" className="exp:fill-[#8ef07a]" />
        <circle cx="470" cy="120" r="5" className="exp:fill-[#8ef07a]" />
        <circle cx="240" cy="370" r="4" className="exp:fill-[#8ef07a]" />
      </g>
    </svg>
  );
}

/** Aviso verde-limão do canto inferior esquerdo, como "Funções permitidas se Comutador estiver na Posição Manual!" */
export function IhmNote({ children }: { children: ReactNode }) {
  return <p className="exp:text-[15px] exp:font-bold exp:leading-snug exp:text-ihm-note">{children}</p>;
}
