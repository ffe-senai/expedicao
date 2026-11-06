/**
 * Fonte Gestor de Estoque: blocos guardados (storageId 2 = expedição). SOMENTE LEITURA (GET).
 */
import { basicAuth, httpGet } from "../http.js";

export function startGestor(cfg, { onBlocks, onStatus }) {
  let timer = null;
  let stopped = false;
  const tick = async () => {
    try {
      onBlocks(await httpGet(cfg.url + "/api/blocks", { headers: basicAuth(cfg.user, cfg.password) }));
      onStatus("ok");
    } catch (err) {
      onStatus("erro: " + err.message);
    }
    if (!stopped) timer = setTimeout(tick, cfg.pollMs);
  };
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
