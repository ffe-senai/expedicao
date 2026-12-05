/**
 * Entrada do Module Federation (expose ".") para o App Shell da Estação SMART 4.0.
 *
 * O App Shell (Grupo 1) carrega o remoteEntry.js do G5 (variável G5_ENTRY) e renderiza este
 * componente na janela do módulo, com o bridge do React 19 (cada módulo roda com o próprio React).
 *
 * Neste modo NÃO existe simulador: os eventos vêm do barramento `smart40:*` publicado pelo App Shell.
 */
import { Component, type ErrorInfo, type ReactNode } from "react";
import { createBridgeComponent } from "@module-federation/bridge-react/v19";
import { App } from "./App";
import themeCss from "./styles/theme.css?inline";
import g5Css from "./styles/g5.css?inline";

// as variáveis --smart-* ficam em :root; com :host elas também valem se o Shell isolar o módulo em shadow DOM
const CSS = themeCss.replace(/:root\s*\{/g, ":root, :host {") + "\n" + g5Css;

/** Uma falha na nossa tela não pode derrubar o Shell nem os outros módulos */
class ErrorBoundary extends Component<{ children: ReactNode }, { erro: boolean }> {
  state = { erro: false };

  static getDerivedStateFromError() {
    return { erro: true };
  }

  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error("[G5] erro no módulo de expedição:", err, info.componentStack);
  }

  render() {
    if (this.state.erro) {
      return (
        <div className="expedicao-oee-scope" style={{ padding: 16, color: "var(--smart-status-danger)" }}>
          Módulo Expedição & OEE indisponível. Os demais módulos continuam funcionando.
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * O CSS do grupo vai num <style> dentro da própria árvore do módulo: entra ao montar e sai ao desmontar,
 * e funciona tanto no DOM da página quanto num shadow DOM do App Shell.
 */
export function ModuleRoot() {
  return (
    <>
      <style data-smart40-modulo="g5-expedicao">{CSS}</style>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </>
  );
}

export default createBridgeComponent({ rootComponent: ModuleRoot });
