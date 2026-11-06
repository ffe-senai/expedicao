import { useState } from "react";
import type { StandaloneInfo } from "../App";
import { Button } from "./ui";

/**
 * Controles do simulador — só no modo isolado (porta 8084), recolhidos num botão no canto
 * para não disputar espaço com a tela. Servem para rodar os cenários de teste do runbook.
 */
export function SimPanel({ standalone }: { standalone: StandaloneInfo }) {
  const { mock, fonte, wsUrl } = standalone;
  const [open, setOpen] = useState(false);
  const [running, setRunning] = useState(true);
  const [emergency, setEmergency] = useState(false);
  const [connected, setConnected] = useState(true);

  return (
    <div className="exp:fixed exp:right-4 exp:bottom-4 exp:z-50 exp:flex exp:flex-col exp:items-end exp:gap-2">
      {open ? (
        <div id="g5-sim" className="exp:w-72 exp:rounded-xl exp:border exp:border-ihm-edge exp:bg-[#1f1e23] exp:p-4 exp:shadow-2xl">
          <p className="exp:text-sm exp:font-bold exp:text-white">Simulador de testes</p>
          <p className="exp:mt-1 exp:text-xs exp:leading-relaxed exp:text-ihm-text2">Substitui o App Shell no modo isolado. Nada aqui chega à Planta N2.</p>
          <p className="exp:mt-3 exp:text-xs exp:font-medium exp:text-ihm-text2">Fonte dos dados</p>
          <div className="exp:mt-1 exp:flex exp:rounded-lg exp:bg-black/30 exp:p-0.5 exp:text-sm" role="group" aria-label="Fonte dos dados">
            <a href="?" className={`exp:flex-1 exp:rounded-md exp:px-2 exp:py-1 exp:text-center exp:no-underline ${fonte === "interno" ? "exp:bg-ihm-sel exp:text-white exp:font-bold" : "exp:text-ihm-text2"}`}>
              Interno
            </a>
            <a href="?fonte=professor" className={`exp:flex-1 exp:rounded-md exp:px-2 exp:py-1 exp:text-center exp:no-underline ${fonte === "professor" ? "exp:bg-ihm-sel exp:text-white exp:font-bold" : "exp:text-ihm-text2"}`}>
              Professor
            </a>
            <a href="?fonte=mesa" className={`exp:flex-1 exp:rounded-md exp:px-2 exp:py-1 exp:text-center exp:no-underline ${fonte === "mesa" ? "exp:bg-ihm-sel exp:text-white exp:font-bold" : "exp:text-ihm-text2"}`}>
              Mesa
            </a>
            <a href="?fonte=nuvem" className={`exp:flex-1 exp:rounded-md exp:px-2 exp:py-1 exp:text-center exp:no-underline ${fonte === "nuvem" ? "exp:bg-ihm-sel exp:text-white exp:font-bold" : "exp:text-ihm-text2"}`}>
              Nuvem
            </a>
          </div>
          {mock ? (
          <div className="exp:mt-3 exp:grid exp:grid-cols-1 exp:gap-2">
              <Button
                variant="quiet"
                disabled={emergency}
                onClick={() => {
                  mock.setRunning(!running);
                  setRunning(!running);
                }}
              >
                {running ? "Parar a máquina" : "Ligar a máquina"}
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  mock.setEmergency(!emergency);
                  setEmergency(!emergency);
                  setRunning(false);
                }}
              >
                {emergency ? "Liberar emergência" : "Acionar emergência"}
              </Button>
              <Button
                variant="quiet"
                onClick={() => {
                  mock.setConnected(!connected);
                  setConnected(!connected);
                }}
              >
                {connected ? "Derrubar conexão" : "Reconectar"}
              </Button>
              <Button variant="quiet" onClick={() => mock.sendInvalidPayload()}>
                Enviar dado inválido
              </Button>
              <Button variant="quiet" onClick={() => mock.repeatLastScan()}>
                Repetir a última leitura de QR
              </Button>
            </div>
          ) : fonte === "nuvem" ? (
            <div className="exp:mt-3 exp:text-xs exp:leading-relaxed exp:text-ihm-text2">
              <p>
                Caminho A: broker em <code className="exp:font-smart-mono exp:text-white">{wsUrl ? wsUrl.split("?")[0] : "N/D"}</code> e API MES em{" "}
                <code className="exp:font-smart-mono exp:text-white">{import.meta.env.VITE_SMART40_API_MES_URL || "(não configurada)"}</code>.
              </p>
              <p className="exp:mt-2">
                Para testar sem a bancada: <code className="exp:font-smart-mono exp:text-white">node tools/broker-local.mjs</code> e{" "}
                <code className="exp:font-smart-mono exp:text-white">node tools/agente-falso.mjs</code>, com a API MES ligada.
              </p>
            </div>
          ) : fonte === "mesa" ? (
            <div className="exp:mt-3 exp:text-xs exp:leading-relaxed exp:text-ihm-text2">
              {wsUrl ? (
                <p>
                  Dados reais pelo gateway do G5 em <code className="exp:font-smart-mono exp:text-white">{wsUrl.split("?")[0]}</code>. Somente leitura: nenhum comando chega à mesa.
                </p>
              ) : (
                <p className="exp:font-bold exp:text-smart-warn">Falta VITE_SMART40_GATEWAY_URL no arquivo .env (veja o .env.example).</p>
              )}
              <p className="exp:mt-2">
                Rode antes, no notebook da mesa: <code className="exp:font-smart-mono exp:text-white">cd gateway</code> e <code className="exp:font-smart-mono exp:text-white">npm start</code>.
              </p>
            </div>
          ) : (
            <div className="exp:mt-3 exp:text-xs exp:leading-relaxed exp:text-ihm-text2">
              <p>
                Conectando em <code className="exp:font-smart-mono exp:text-white">{wsUrl ? wsUrl.split("?")[0] : "N/D"}</code> com o token do Grupo 5.
              </p>
              <p className="exp:mt-2">
                Rode antes, em outro terminal: <code className="exp:font-smart-mono exp:text-white">npm run simulador</code>. Para parar a máquina ou acionar a emergência, use a IHM (Grupo 2) ligada no mesmo simulador.
              </p>
            </div>
          )}
        </div>
      ) : null}
      <Button variant="primary" onClick={() => setOpen(!open)} title="Controles do simulador local">
        {open ? "Fechar simulador" : "Simulador"}
      </Button>
    </div>
  );
}
