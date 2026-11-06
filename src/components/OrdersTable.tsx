import type { CommandAction } from "../contracts/contrato-smart40-v0.1";
import { nomeArquivoCsv, ordensParaCsv } from "../domain/csv";
import type { ConsoleState } from "../domain/store";
import { BLOCK_COLOR_HEX, BLOCK_COLOR_PT, ORDER_STATUS_PT, type OrderStatusId } from "../mocks/fixtures";
import { Button, OriginTag, Section } from "./ui";

const STATUS_CLASS: Record<OrderStatusId, string> = {
  1: "exp:text-ihm-text2",
  2: "exp:text-white",
  3: "exp:text-ihm-sel-edge",
};

/**
 * Pedidos de produção, como o MES (Elipse F4) organiza: código "OP" + número,
 * situação 1 na fila / 2 em produção / 3 finalizado. Liberar é só simulação.
 */
export function OrdersTable({
  state,
  canCommand,
  blockReason,
  send,
  className = "",
}: {
  state: ConsoleState;
  canCommand: boolean;
  blockReason?: string;
  send: (action: CommandAction, params?: Record<string, string>, orderCode?: string) => void;
  className?: string;
}) {
  const pendingFor = new Set(state.commands.filter((c) => c.action === "ORDER_RELEASE" && !c.result).map((c) => c.orderCode));
  // em produção primeiro, depois na fila, depois finalizados; dentro de cada grupo, pela ordem do pedido
  const rank: Record<OrderStatusId, number> = { 2: 0, 1: 1, 3: 2 };
  const orders = [...state.orders].sort((a, b) => rank[a.statusId] - rank[b.statusId] || a.code.localeCompare(b.code, "pt-BR", { numeric: true }));

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([ordensParaCsv(state.orders)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nomeArquivoCsv(new Date());
    a.click();
    URL.revokeObjectURL(url);
  };

  const th = "exp:px-3 exp:py-2 exp:text-left exp:text-sm exp:font-bold exp:text-white exp:bg-ihm-btn exp:first:rounded-l-lg exp:last:rounded-r-lg";
  const td = "exp:px-3 exp:py-2.5 exp:text-[15px] exp:font-bold exp:border-t exp:border-ihm-edge";

  return (
    <Section
      title="Pedidos de produção"
      className={`exp:flex exp:min-h-0 exp:flex-col ${className}`}
      aside={
        <div className="exp:flex exp:items-center exp:gap-2">
          <OriginTag origin={state.ordersOrigin ?? "simulado"} extra="MES" />
          <Button variant="quiet" onClick={exportCsv}>
            Baixar CSV
          </Button>
        </div>
      }
    >
      <div className="exp:min-h-0 exp:flex-1 exp:overflow-auto">
        <table className="exp:w-full exp:border-separate exp:border-spacing-0">
          <thead className="exp:sticky exp:top-0">
            <tr>
              <th className={th}>Pedido</th>
              <th className={th}>Produto</th>
              <th className={th}>Cor</th>
              <th className={th}>Entrega</th>
              <th className={th}>Situação</th>
              <th className={th}>Posição</th>
              <th className={th}>
                <span className="exp:sr-only">Ação</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={7} className={`${td} exp:text-ihm-text2`}>
                  Nenhum pedido recebido. A lista vem do MES (evento mes.orders).
                </td>
              </tr>
            ) : null}
            {orders.map((o) => (
              <tr key={o.code}>
                <td className={`${td} exp:whitespace-nowrap exp:text-white`}>{o.code}</td>
                <td className={`${td} exp:text-white`}>{o.productName}</td>
                <td className={`${td} exp:whitespace-nowrap exp:text-ihm-text2`}>
                  {o.colors?.length || o.color ? (
                    <span className="exp:inline-flex exp:items-center exp:gap-2" title={o.floors ? `${o.floors} andar(es), de baixo para cima` : undefined}>
                      <span aria-hidden="true" className="exp:inline-flex exp:flex-col-reverse exp:gap-[2px]">
                        {(o.colors ?? [o.color!]).map((c, i) => (
                          <span key={i} className="exp:block exp:h-2.5 exp:w-6 exp:rounded-[2px] exp:border exp:border-white/70" style={{ background: BLOCK_COLOR_HEX[c] }} />
                        ))}
                      </span>
                      {(o.colors ?? [o.color!]).map((c) => BLOCK_COLOR_PT[c]).join(" / ")}
                    </span>
                  ) : (
                    "N/D"
                  )}
                </td>
                <td className={`${td} exp:whitespace-nowrap exp:text-ihm-text2`}>{o.dueDate ? new Date(o.dueDate).toLocaleDateString("pt-BR") : "N/D"}</td>
                <td className={`${td} exp:whitespace-nowrap ${STATUS_CLASS[o.statusId]}`}>{ORDER_STATUS_PT[o.statusId]}</td>
                <td className={`${td} exp:text-ihm-text2`}>{o.position ?? "—"}</td>
                <td className={`${td} exp:py-1.5 exp:text-right`}>
                  {o.statusId === 1 ? (
                    <Button
                      variant="quiet"
                      disabled={!canCommand || pendingFor.has(o.code)}
                      title={canCommand ? "Envia ORDER_RELEASE com simulation: true" : `Indisponível: ${blockReason}`}
                      onClick={() => send("ORDER_RELEASE", { orderCode: o.code }, o.code)}
                    >
                      {pendingFor.has(o.code) ? "Liberando…" : "Liberar"}
                    </Button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}
