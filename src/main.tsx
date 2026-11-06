/**
 * Modo ISOLADO (npm run dev → http://localhost:8084).
 * Faz o papel do App Shell para o grupo trabalhar sem depender dos outros. Duas fontes de dados:
 *   - http://localhost:8084                    → simulador interno do Grupo 5 (padrão, funciona offline)
 *   - http://localhost:8084/?fonte=professor   → WebSocket do simulador do professor (Sprint 2),
 *                                                rodando antes `npm run simulador` em outro terminal
 *   - http://localhost:8084/?fonte=mesa        → dados REAIS da mesa, pelo gateway somente-leitura do G5
 *                                                (pasta gateway/; URL e token em VITE_SMART40_GATEWAY_URL no .env)
 *   - http://localhost:8084/?fonte=nuvem       → Caminho A: broker WebSocket (VITE_SMART40_BROKER_URL, token unidade1-grupo5)
 *                                                + API MES (VITE_SMART40_API_MES_URL), como no App Shell final
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App, type StandaloneInfo } from "./App";
import { DEFAULT_WS_URL, WsBridge } from "./dev/wsBridge";
import { MockProducer } from "./mocks/mockProducer";
import "./styles/theme.css"; // no Shell quem importa é o Grupo 1; aqui importamos para rodar sozinho
import "./styles/g5.css";

const pedido = new URLSearchParams(location.search).get("fonte");
const fonte: StandaloneInfo["fonte"] = pedido === "professor" || pedido === "mesa" || pedido === "nuvem" ? pedido : "interno";
const wsUrl = import.meta.env.VITE_SMART40_WS_URL || DEFAULT_WS_URL;
// o token do gateway fica no .env (não vai para o GitHub); sem ele, o modo mesa avisa e não conecta
const gatewayUrl = import.meta.env.VITE_SMART40_GATEWAY_URL;
// sem a URL do broker: no computador usa o broker local de teste; publicado (Vercel), não inventa endereço —
// a tela mostra "aguardando o broker do Grupo 1" em vez de ficar acusando conexão perdida
const brokerLocal = location.hostname === "localhost" || location.hostname === "127.0.0.1";
const brokerUrl = import.meta.env.VITE_SMART40_BROKER_URL || (brokerLocal ? "ws://localhost:8090?token=unidade1-grupo5" : undefined);

const mock = fonte === "interno" ? new MockProducer() : undefined;
const bridge =
  fonte === "professor"
    ? new WsBridge(wsUrl)
    : fonte === "mesa" && gatewayUrl
      ? new WsBridge(gatewayUrl, window, "contrato")
      : fonte === "nuvem" && brokerUrl
        ? new WsBridge(brokerUrl) // o broker manda o pacote do contrato-global.ts: o tradutor de telemetria entende
        : undefined;
const standalone: StandaloneInfo = { fonte, mock, wsUrl: bridge?.url };

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App standalone={standalone} />
  </StrictMode>,
);

// a fonte começa depois que o React montou e assinou o barramento
setTimeout(() => (mock ? mock.start() : bridge?.start()), 0);
