import { useMemo, useState } from "react";
import type { FeedItem } from "../domain/narrator";
import { Button, fmtTime, Section } from "./ui";

type Filter = "tudo" | "alertas";

/** "A conversa" do processo: uma linha por acontecimento, o mais recente no topo. */
export function Feed({ items, className = "" }: { items: FeedItem[]; className?: string }) {
  const [filter, setFilter] = useState<Filter>("tudo");
  const alerts = useMemo(() => items.filter((i) => i.severity !== "info"), [items]);
  const shown = filter === "tudo" ? items : alerts;

  return (
    <Section
      title="Acontecimentos"
      className={`exp:flex exp:min-h-0 exp:flex-col ${className}`}
      aside={
        <div className="exp:flex exp:gap-2" role="group" aria-label="Filtrar mensagens">
          <Button variant="quiet" selected={filter === "tudo"} onClick={() => setFilter("tudo")}>
            Tudo
          </Button>
          <Button variant="quiet" selected={filter === "alertas"} onClick={() => setFilter("alertas")}>
            {`Alertas${alerts.length ? ` (${alerts.length})` : ""}`}
          </Button>
        </div>
      }
    >
      <ol className="exp:-mx-4 exp:m-0 exp:min-h-0 exp:flex-1 exp:list-none exp:overflow-y-auto exp:p-0 exp:max-lg:max-h-[420px]" aria-live="polite">
        {shown.length === 0 ? (
          <li className="exp:px-4 exp:py-8 exp:text-sm exp:text-ihm-text2">{filter === "alertas" ? "Nenhum alerta até agora." : "As mensagens aparecem aqui assim que a linha começar a mandar dados."}</li>
        ) : (
          shown.map((i) => (
            <li key={i.id} className="exp:grid exp:grid-cols-[4.6rem_1fr] exp:gap-3 exp:border-t exp:border-ihm-edge exp:px-4 exp:py-2.5 exp:first:border-t-0">
              <time className="exp:pt-0.5 exp:text-sm exp:font-bold exp:text-ihm-text2" dateTime={i.at}>
                {fmtTime(i.at)}
              </time>
              <div>
                <p className={`exp:text-[15px] exp:leading-snug exp:font-bold ${i.severity === "critico" ? "exp:text-smart-danger" : i.severity === "alerta" ? "exp:text-smart-warn" : "exp:text-white"}`}>{i.text}</p>
                <p className="exp:mt-0.5 exp:text-xs exp:text-ihm-muted">{i.station}</p>
              </div>
            </li>
          ))
        )}
      </ol>
    </Section>
  );
}
