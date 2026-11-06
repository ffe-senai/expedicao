/**
 * Fonte CLP: lê, por S7 (PUT/GET), os sinais da expedição no CLP do Estoque.
 * SOMENTE LEITURA — este arquivo nunca chama writeItems.
 */
import nodes7 from "nodes7";
import { TAGS } from "../tags.js";

export function startClp(cfg, { onData, onStatus }) {
  let conn = null;
  let timer = null;
  let stopped = false;
  let retryMs = 2000;

  const connect = () => {
    if (stopped) return;
    onStatus("conectando");
    conn = new nodes7({ silent: true });
    conn.initiateConnection({ host: cfg.host, port: cfg.port, rack: cfg.rack, slot: cfg.slot, timeout: 3000 }, (err) => {
      if (err) {
        onStatus("erro: " + (err.message ?? err));
        try { conn.dropConnection(); } catch { /* já caiu */ }
        setTimeout(connect, (retryMs = Math.min(retryMs * 2, 30_000)));
        return;
      }
      retryMs = 2000;
      onStatus("ok");
      conn.setTranslationCB((name) => TAGS[name]);
      conn.addItems(Object.keys(TAGS));
      poll();
    });
  };

  const poll = () => {
    if (stopped) return;
    conn.readAllItems((anyBad, values) => {
      if (stopped) return;
      if (anyBad) {
        // valor ruim: entrega com qualidade BAD em vez de inventar
        onData(values, "BAD");
        onStatus("leitura com erro, reconectando");
        try { conn.dropConnection(); } catch { /* ignora */ }
        setTimeout(connect, retryMs);
        return;
      }
      onData(values, "GOOD");
      timer = setTimeout(poll, cfg.pollMs);
    });
  };

  connect();
  return () => {
    stopped = true;
    clearTimeout(timer);
    try { conn?.dropConnection(); } catch { /* ignora */ }
  };
}
