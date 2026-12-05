# SMART 4.0 · Grupo 5 · Console de Produção (Expedição & OEE)

Micro-frontend do **Grupo 5** da Planta N2: acompanha o processo inteiro, narra o que acontece em frases simples e mostra os resultados da expedição (OEE, ritmo, refugo, magazine, pedidos).
**Somente dados simulados.** Nenhum comando chega ao CLP, ao robô ou à esteira. Todo comando sai com `simulation: true`.

Stack: **React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts**, integrado ao App Shell por **Module Federation** (`@module-federation/vite` + `@module-federation/bridge-react/v19`).

## Sprint 2: o que entrou

O PDF da Sprint 2 pede ao Grupo 5: cartões de KPI, biblioteca de gráficos, cálculo dinâmico do OEE %, função de reset dos contadores e deploy na Vercel (porta 8084). Também pede para testar com o simulador WebSocket do professor, usando o token do grupo.

| Pedido do professor | Onde está |
| --- | --- |
| Cartões de KPI | painel **Desempenho**: OEE, produzidas, ritmo (PPM), refugo e falhas |
| Biblioteca de gráficos (Chart.js ou Recharts) | **Recharts**, em `components/ChartsPanel.tsx`: pizza de aprovadas × rejeitadas, PPM e OEE nos últimos 10 min |
| Cálculo dinâmico do OEE % e do PPM | `domain/oee.ts` (`calcularOee` e `ppmJanela`), recalculados a cada atualização |
| Função de reset dos contadores | botão **Zerar contadores** (pede confirmação). Zera só a tela, nada vai para a máquina |
| WebSocket com token (`?token=aluno-token-grupo5`) | `dev/wsBridge.ts`, só no modo isolado. No Shell, quem conecta é o Grupo 1 |
| Formato do simulador do professor | `bus/telemetriaAdapter.ts` traduz `smart40:telemetria` para os eventos do contrato |
| Codespaces e deploy automático | `.devcontainer/devcontainer.json`, `.github/workflows/deploy-vercel.yml`, `vercel.json` |

Sobre a fórmula: o exemplo do PDF calcula `aprovadas ÷ (aprovadas + rejeitadas)`. Isso é o fator **Qualidade** do OEE. O console mostra esse fator e o OEE completo (Disponibilidade × Performance × Qualidade).

O que o simulador do professor **não** manda aparece como `N/D`, nunca como zero: magazine, ordens ativas e velocidade do robô. O `oeePercentual` e o `ritmoProducaoPecasPorMinuto` dele são valores fixos, então o console calcula os seus a partir das peças que passam.

### Testar com o simulador do professor

Em dois terminais:

```bash
npm run simulador   # simulador do professor em ws://localhost:8080
npm run dev         # console em http://localhost:8084
```

Abra **http://localhost:8084/?fonte=professor** (ou use o botão "Simulador" → "WebSocket"). Sem o `?fonte=professor`, a tela usa o simulador interno do Grupo 5, que funciona sem internet.

No Codespaces ou com o simulador no Render, crie um arquivo `.env` com a URL pública (veja `.env.example`).

### Deploy na Vercel (GitHub Actions)

Cada `git push` na `main` roda os testes, gera o build e publica. Antes do primeiro push, cadastre em **Settings → Secrets and variables → Actions** do repositório: `VERCEL_TOKEN`, `VERCEL_ORG_ID` e `VERCEL_PROJECT_ID`.

O build publica duas coisas: a tela isolada (`/`) e o módulo para o App Shell (`/remoteEntry.js`, com CORS liberado no `vercel.json`).

## Como rodar

Use Node 20.19 ou mais novo (https://nodejs.org).

```bash
npm install
npm run dev        # modo isolado em http://localhost:8084, com o simulador local
npm test           # testes unitários (Vitest)
npm run lint       # checagem de tipos (tsc)
npm run simulador  # simulador WebSocket do professor (porta 8080)
npm run build      # tela isolada + módulo do Shell, tudo na pasta dist/
npm run check      # tipagem (o CI do estacao-smart roda check e build a cada PR)
```

## Dados reais da mesa (gateway somente leitura)

A pasta `gateway/` tem o caminho para ler a mesa de verdade, sem o navegador falar com a máquina:

- **CLP** (S7, os mesmos endereços que o Node-RED da mesa usa): estado da estação, emergência, pedido atual;
- **MES** (Elipse F4, conforme o Swagger): lista de pedidos, cores de cada andar, posição na expedição e ciclo da estação 4;
- **Gestor de Estoque**: blocos guardados no magazine da expedição.

O gateway só lê e entrega os eventos do contrato com origem `medido`. No console, abra `?fonte=mesa`. Com dados reais, os botões de comando ficam bloqueados. Como rodar, a mesa falsa para testar em casa e as hipóteses que ainda precisam ser conferidas estão em [`gateway/README.md`](gateway/README.md).

## Nuvem (Caminho A da migração)

Neste caminho o Elipse sai e entram três peças na nuvem: o agente local (Grupo 1) lê os CLPs e publica no broker WebSocket; a API MES (Grupo 5, pasta [`api-mes/`](api-mes/README.md)) recebe os eventos de pedido; o console lê os dois.

- Abra o console com `?fonte=nuvem`. Ele se conecta ao broker em `VITE_SMART40_BROKER_URL` (formato `contrato-global.ts`) e consulta a API MES a cada 5 s em `VITE_SMART40_API_MES_URL`.
- Da API vêm os pedidos, o total de concluídos e o ciclo mediano da estação 4, que alimenta o OEE.
- Se o agente cair, a tela mantém os últimos valores e mostra o aviso de máquina sem atualização (teste da Fase 6).

Para testar sem a bancada:

```bash
node tools/broker-local.mjs                               # broker na porta 8090
cd api-mes && npm run dev                                 # API MES na porta 4321 (precisa de PostgreSQL)
node tools/agente-falso.mjs                               # telemetria "simulado" + eventos da estação 4
npm run dev   # com VITE_SMART40_BROKER_URL e VITE_SMART40_API_MES_URL no .env; abrir ?fonte=nuvem
```

## Padrão de tela da mesa (revisão de 30/10)

A tela segue o molde das IHMs da própria mesa (KTP700, manual da Planta N2), para parecer mais uma tela da mesma família:

- cabeçalho "ESTAÇÃO DE EXPEDIÇÃO", selo Smart4.0 no centro sobre a linha branca, hora e data à direita (`components/IhmFrame.tsx`);
- seta dupla verde « "Volta para Menu" e botões de tela à esquerda: **Produção**, **Gráficos**, **Pedidos** (o selecionado fica verde);
- botões cinza-arroxeados com borda clara, valores em campos lilás, aviso verde-limão no canto inferior esquerdo, fundo grafite com circuito verde;
- fonte Tahoma (a padrão das telas WinCC). Cores em `styles/g5.css`, variáveis `--color-ihm-*`. Elas foram medidas em fotos do manual e são aproximadas;
- feita para a tela da mesa: cabe sem rolagem em 1366×768 e em 1920×1080; em tela pequena vira uma coluna só.

O que mudou nos dados, conforme o manual:

| Antes | Agora | Fonte no manual |
| --- | --- | --- |
| Palete de 28 posições | **Magazine de 12 posições: 3 andares × 4** (andar 3 em cima, posições 1 a 4) | p. 18 e foto da Imagem 90 |
| "Caixa montada A/B/C" | **Bloco Simples** nas cores preto, vermelho e azul | Gestor de Estoque (Imagem 50) e MES (Imagem 52) |
| Ordens "OP-2026-0141" | Pedidos **"OP141"**, situação 1 na fila / 2 em produção / 3 finalizado | p. 197 e 204 a 207 |
| Etiqueta fixa "simulado" | Etiqueta de **origem** em cada painel: medido, calculado ou simulado | `telemetry-envelope-v2.json` do professor |
| Ciclo só hipotético | Ciclo **medido** pela mediana de started → finished da estação 4 (eventos do MES), ao lado do hipotético | p. 206 a 211 |

A proposta de contrato v0.2 (`src/contracts/proposta-g5-v0.2.ts`) foi atualizada: origem em português e qualidade GOOD, UNCERTAIN ou BAD (como o envelope v1), magazine com 12 posições e ocupação posição a posição (`slots`), e o evento `mes.order-event`. Tudo é opcional: sem esses campos a tela mostra N/D.

## Regras de integração seguidas

- **Não abre conexão própria.** O módulo só escuta o barramento `smart40:<tipo>`, publicado pelo App Shell como `CustomEvent` no `window`, com o envelope do contrato em `detail`. Se o Grupo 1 escolher outro mecanismo, só `src/bus/eventBus.ts` muda.
- **Contrato v0.1 sem alterações** (`src/contracts/contrato-smart40-v0.1.ts`). Os extras da proposta v0.2 são opcionais. Sem eles a tela mostra `N/D`, nunca zero.
- **Payload inválido é descartado e registrado no feed**, sem travar a tela (`src/bus/validate.ts`).
- **Leitura de QR repetida não conta duas vezes.** A deduplicação usa `eventId` e `pieceId`.
- **Sem telemetria por mais de 5 s, a tela marca "DADO VENCIDO".** Desconectado, o módulo mostra um aviso e mantém os últimos valores.
- **Comandos ficam bloqueados** com o módulo desconectado, com dado vencido ou em emergência. Comando sem resposta vira `TIMEOUT` depois de 3 s.
- **Tailwind sem preflight e com prefixo `exp:`.** O CSS do grupo não altera a página dos outros módulos, e as cores vêm do `theme.css` (`exp:bg-smart-surface` etc.).
- **Ao desmontar**, o módulo remove listeners, relógio e o `<style>` que injetou.
- **OEE com faixa de cor e texto** (Sprint 3): verde Excelente a partir de 85%, amarelo Atenção de 70% a 84%, vermelho Crítico abaixo de 70%.
- **Chave de modo simulado só em desenvolvimento** (Sprint 3): o botão Simulador não existe na versão publicada.

## Integração com o App Shell (Module Federation)

Segue o README do repositório `ffe-senai/estacao-smart` (v1.0.0):

| Regra | Como está aqui |
| --- | --- |
| `name: "smart40"`, `filename: "remoteEntry.js"` | `vite.config.ts` |
| `exposes: { ".": "./src/ModuleBridge.tsx" }` | `src/ModuleBridge.tsx` usa `createBridgeComponent` de `@module-federation/bridge-react/v19` |
| Sem `shared` | O módulo roda com o próprio React 19, isolado pelo bridge |
| `base: "./"` | Imagens e assets carregam do domínio do módulo |
| Scripts `check` e `build`, lockfile na raiz | `npm run check` (tipagem) e `npm run build` geram `dist/remoteEntry.js` |
| CORS no deploy de desenvolvimento | `vercel.json` libera `Access-Control-Allow-Origin: *` e `no-cache` no `remoteEntry.js` |

No repositório `ffe-senai/estacao-smart`, este repositório entra como submódulo na pasta `expedicao/` (passo 1 do README de lá, feito numa branch `feat/*`, nunca direto na `dev` ou `prod`):

```bash
git submodule add https://github.com/ffe-senai/expedicao.git expedicao
```

Variável do grupo no App Shell: `G5_ENTRY`.
- Local: `G5_ENTRY="http://localhost:8084/remoteEntry.js"` em `app-shell/.env` (rodar `npm run build && npm run preview`).
- Desenvolvimento: `G5_ENTRY="https://expedicao-nu.vercel.app/remoteEntry.js"`.
- Produção: automático, `https://g5.ffe-senai.com.br/remoteEntry.js`.

Dentro do Shell o módulo não tem simulador: ele escuta o barramento `smart40:<tipo>` e também o pacote `smart40:telemetria` (formato `contrato-global.ts`). O `<style>` do grupo é injetado ao montar e removido ao desmontar.

## Roteiro de testes com o simulador local (seção 7 do runbook)

O botão "Simulador", no canto inferior direito, aparece só no modo isolado.

| Cenário | Como testar | Resultado esperado |
| --- | --- | --- |
| Telemetria | abrir a página | estações, cards e feed atualizam sozinhos |
| Comando simulado | "Esvaziar magazine" ou "Liberar" um pedido | feed mostra a solicitação e o ACK; o pedido passa para "Em produção" |
| Emergência | "Acionar emergência" | aviso vermelho, comandos bloqueados, mensagem crítica, 1 falha contada |
| Queda de conexão | "Derrubar conexão" | aviso de conexão perdida, estações "DADO VENCIDO"; volta com "Reconectar" |
| Payload inválido | "Enviar dado inválido" | descartado e registrado no feed; tela segue funcionando |
| QR repetido | "Repetir a última leitura de QR" | nenhuma frase ou contagem duplicada |

## Estrutura

```
src/
  contracts/   contrato v0.1 (oficial) + proposta v0.2 do G5
  bus/         barramento smart40:*, validação e tradutor da telemetria do professor
  dev/         ponte WebSocket (só no modo isolado)
  mocks/       simulador determinístico e fixtures (ordens, ciclo ideal HIPOTÉTICO)
  domain/      OEE, narrador (evento → frase), estado (reducer) e hook
  components/  telas (inclui ChartsPanel, com os gráficos)
  App.tsx            console
  main.tsx           entrada do modo isolado
  ModuleBridge.tsx   entrada do Module Federation (expose "."): bridge React 19, CSS do grupo e proteção contra falhas
tools/         simulador do professor (mock_server_smart40.cjs)
```

## Pendências para validar com o responsável técnico

- Ciclo ideal e tempo planejado do turno. O protótipo usa um ciclo **hipotético** de 3,5 s.
- Aprovação da proposta v0.2: aprovadas/rejeitadas, `shift-config`, `piece-dispatched` e `pieceId` no robô.
- Se uma parada por STOP conta como parada não planejada no OEE.
- A esteira não tem evento próprio no v0.1. O estado dela é **inferido** do estado da máquina e aparece marcado como tal.
