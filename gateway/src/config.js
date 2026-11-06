/**
 * Configuração do gateway. Tudo vem de variáveis de ambiente (.env), nada de endereço,
 * usuário ou senha no código. Uma fonte sem URL/host fica DESLIGADA.
 */
const num = (v, d) => (v !== undefined && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : d);
/** Valor entre parênteses, como "(o professor passa)", é lembrete: conta como NÃO preenchido */
export const isPlaceholder = (v) => typeof v === "string" && /^\(.*\)$/.test(v.trim());
const str = (v) => (v && v.trim() && !isPlaceholder(v) ? v.trim() : undefined);

/** "1:preto,2:vermelho,3:azul" -> { 1: "preto", ... } (só aceita as três cores do contrato) */
export function parseCores(text = "1:preto,2:vermelho,3:azul") {
  const ok = new Set(["preto", "vermelho", "azul"]);
  const map = {};
  for (const par of text.split(",")) {
    const [code, nome] = par.split(":").map((s) => s?.trim());
    if (code && ok.has(nome)) map[Number(code)] = nome;
  }
  return map;
}

export function loadConfig(env = process.env) {
  const cfg = {
    port: num(env.GATEWAY_PORT, 8095),
    token: str(env.GATEWAY_TOKEN),
    origins: (env.GATEWAY_ORIGINS ?? "http://localhost:8084,http://localhost:9000").split(",").map((s) => s.trim()).filter(Boolean),
    plc: str(env.PLC_HOST) ? { host: str(env.PLC_HOST), port: num(env.PLC_PORT, 102), rack: num(env.PLC_RACK, 0), slot: num(env.PLC_SLOT, 1), pollMs: num(env.PLC_POLL_MS, 500) } : null,
    mes: str(env.MES_URL) ? { url: str(env.MES_URL).replace(/\/$/, ""), user: str(env.MES_USER), password: str(env.MES_PASSWORD) ?? "", pollMs: num(env.MES_POLL_MS, 3000) } : null,
    gestor: str(env.GESTOR_URL) ? { url: str(env.GESTOR_URL).replace(/\/$/, ""), user: str(env.GESTOR_USER), password: str(env.GESTOR_PASSWORD) ?? "", pollMs: num(env.GESTOR_POLL_MS, 3000) } : null,
    cores: parseCores(env.CORES),
  };
  if (!cfg.token) throw new Error("GATEWAY_TOKEN vazio: defina um token no .env (o navegador conecta com ?token=...)");
  // avisa o que ainda está como lembrete entre parênteses
  cfg.pendentes = Object.entries(env)
    .filter(([k, v]) => /^(GATEWAY|PLC|MES|GESTOR)_/.test(k) && isPlaceholder(v))
    .map(([k]) => k);
  if (cfg.mes && !cfg.mes.user) cfg.pendentes.push("MES_USER (o MES vai recusar sem login)");
  if (cfg.gestor && !cfg.gestor.user) cfg.pendentes.push("GESTOR_USER (o Gestor vai recusar sem login)");
  return cfg;
}
