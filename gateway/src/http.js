/**
 * Cliente HTTP do gateway. REGRA: só leitura.
 * O único POST permitido é o login do MES (que não muda nada na produção).
 */
const LOGIN_PATH = "/api/Users/login";

export async function httpGet(url, { headers = {}, timeoutMs = 4000 } = {}) {
  const res = await fetch(url, { method: "GET", headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`GET ${new URL(url).pathname} -> HTTP ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function mesLogin(baseUrl, username, password, { timeoutMs = 4000 } = {}) {
  const url = baseUrl + LOGIN_PATH;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ username, password }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`login no MES -> HTTP ${res.status}`);
  const text = (await res.text()).trim();
  // o F4 pode devolver o token puro ou um JSON { token } / { accessToken }
  try {
    const j = JSON.parse(text);
    return typeof j === "string" ? j : j.token ?? j.accessToken ?? j.access_token ?? j.jwt;
  } catch {
    return text.replace(/^"|"$/g, "");
  }
}

export const basicAuth = (user, password) => (user ? { Authorization: "Basic " + Buffer.from(`${user}:${password ?? ""}`).toString("base64") } : {});
