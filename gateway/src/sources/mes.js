/**
 * Fonte MES (Elipse F4 API): pedidos e onde cada pedido está. SOMENTE LEITURA (GET), com login JWT.
 */
import { httpGet, mesLogin } from "../http.js";

export function startMes(cfg, { onOrders, onOrderState, onStatus }) {
  let token = null;
  let timer = null;
  let stopped = false;

  const auth = () => (token ? { Authorization: `Bearer ${token}` } : {});
  const get = async (path) => {
    try {
      return await httpGet(cfg.url + path, { headers: auth() });
    } catch (err) {
      if (/HTTP 40[13]/.test(String(err.message))) {
        token = await mesLogin(cfg.url, cfg.user, cfg.password); // token venceu: entra de novo
        return httpGet(cfg.url + path, { headers: auth() });
      }
      throw err;
    }
  };

  const tick = async () => {
    try {
      if (!token && cfg.user) token = await mesLogin(cfg.url, cfg.user, cfg.password);
      const list = await get("/api/productionOrders?limit=50&descending=true");
      const orders = list?.productionOrders ?? [];
      onOrders(orders);
      // só os pedidos em produção: onde eles estão em cada estação
      for (const po of orders.filter((o) => Number(o.productionOrderStatusId) === 2)) {
        const code = po.trackingCode ?? po.code;
        if (!code) continue;
        const state = await get(`/api/productionOrders/${encodeURIComponent(code)}/orderstate`);
        onOrderState(code, state);
      }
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
