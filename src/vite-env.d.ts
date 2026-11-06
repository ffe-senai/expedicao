/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL do WebSocket do simulador (com ?token=...). Padrão: ws://localhost:8080?token=aluno-token-grupo5 */
  readonly VITE_SMART40_WS_URL?: string;
  /** URL do gateway do G5 na mesa, com o token: ws://<notebook-da-mesa>:8095?token=... */
  readonly VITE_SMART40_GATEWAY_URL?: string;
  /** Broker WebSocket do Grupo 1 (Caminho A), com o token do G5: wss://smart40-broker.onrender.com?token=unidade1-grupo5 */
  readonly VITE_SMART40_BROKER_URL?: string;
  /** URL da API MES do Grupo 5 no Render (só consulta): https://smart40-api-mes.onrender.com */
  readonly VITE_SMART40_API_MES_URL?: string;
}
