# Gateway da Expedição (Grupo 5): dados reais da mesa, só leitura

O console no navegador **nunca** fala direto com o CLP, o MES ou o Gestor de Estoque. Quem fala é este gateway, que roda no **notebook da mesa** e só **lê**:

```
CLP do Estoque (S7, DB103 = sinais da Expedição) ─┐
MES Elipse F4 (API, porta 5678)                   ├─> gateway (traduz para o contrato) ─> WebSocket com token ─> console / App Shell
Gestor de Estoque (API, porta 8080)               ─┘
```

## De onde vem cada informação

| Na tela | Fonte real | Como o gateway lê |
| --- | --- | --- |
| Estado da estação (produzindo, parada, emergência) | CLP: `segurancaOK`, `chaveAutomatico` (DB103) e `emergenciaAtivada` (DB9) | S7 (o mesmo protocolo e os mesmos endereços do Node-RED da mesa) |
| Pedido atual na expedição | CLP: `numeroPedido` (DB103,W10) | S7 |
| Magazine (12 posições, cor e pedido) | Gestor: `GET /api/blocks`, blocos com `storageId 2` | HTTP com Basic auth |
| Lista de pedidos, cores dos andares, posição na expedição | MES: `GET /api/productionOrders` (parâmetros `corAndar1..3`, `andares`, `posicaoExpedicao`) | HTTP com login JWT |
| Ciclo medido da estação 4 | MES: `GET /api/productionOrders/{código}/orderstate` (quando a estação 4 começa e termina o pedido) | HTTP, a cada leitura |
| Peças aprovadas (qualidade do OEE) | MES: pedido que passa para finalizado (status 3) | HTTP |

Tudo sai com `source: "gateway"` e `origin: "medido"`. Na tela, os painéis mostram **MEDIDO**.

## Regras de segurança

- **Só leitura.** No CLP, só `readAllItems` (nunca escreve). No MES e no Gestor, só `GET`. A única exceção é o login do MES, que não muda nada na produção.
- **Nada de endereço, usuário ou senha no código.** Tudo fica no `.env`, que não vai para o GitHub.
- **WebSocket com token** (`?token=...`) e lista de origens permitidas, no mesmo modelo do simulador do professor.
- Mensagem que chegar do navegador é ignorada. Os botões do console ficam bloqueados quando os dados são reais.

## Como rodar na mesa

Precisa de Node.js 20 ou mais novo no notebook da mesa.

```bash
cd gateway
npm install
copy .env.example .env        # no Windows (no Linux/Mac: cp .env.example .env)
```

Preencha o `.env` com o endereço do CLP do Estoque, do MES e do Gestor (lista de IPs do manual, capítulo Instalação), os usuários de leitura e um `GATEWAY_TOKEN` inventado por vocês. Depois:

```bash
npm run descobrir   # 1ª vez: mostra o formato real do MES e do Gestor, para conferir cores e parâmetros
npm start           # liga o gateway (porta 8095)
```

Para ver se cada fonte está respondendo, abra `http://localhost:8095/saude`.

No console (pasta de cima), crie um `.env` com:

```
VITE_SMART40_GATEWAY_URL=ws://localhost:8095?token=O_MESMO_GATEWAY_TOKEN
```

Rode `npm run dev` e abra `http://localhost:8084/?fonte=mesa`. No App Shell, quem conecta no gateway é o Grupo 1, e o módulo recebe os mesmos eventos.

## Testar longe da mesa (mesa falsa)

```bash
node fakes/mesa-falsa.js            # MES falso (5678) e Gestor falso (8088), usuário teste / senha teste
python fakes/clp_falso.py 1102      # CLP falso (precisa de: pip install python-snap7)
```

No `.env` do gateway use `MES_URL=http://localhost:5678`, `GESTOR_URL=http://localhost:8088`, `PLC_HOST=127.0.0.1` e `PLC_PORT=1102`, com usuário e senha `teste`. Testes automáticos: `npm test`.

## O que ainda é hipótese (conferir na mesa)

| Hipótese | Onde está | Como confirmar |
| --- | --- | --- |
| Código de cor 1 = preto, 2 = vermelho, 3 = azul | `CORES` no `.env` | `npm run descobrir` mostra as cores do Gestor; comparar com os blocos de verdade |
| "Produzindo" = chave em automático e segurança OK; "parada" = chave em manual | `clpToMachine` em `src/translate.js` | Ver com o professor se essa é a definição de disponível para o OEE |
| Os parâmetros do pedido têm nome (`corAndar1`...) | `orderFromMes` | `npm run descobrir`. Se vierem sem nome, o gateway usa a posição, igual ao Node-RED |
| Horário de início e fim na estação 4 = horário da leitura (precisão de cerca de 3 s) | `stationSteps` | Diminuir `MES_POLL_MS`, ou usar o `entityEventLog` do MES quando soubermos o formato |
| O CLP do Estoque aceita mais uma conexão S7 (o Node-RED já usa uma) | `src/sources/clp.js` | O S7-1200 aceita várias. Se recusar, pedir ao professor para o Node-RED repassar os sinais |
