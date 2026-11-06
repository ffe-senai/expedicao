# API MES · Grupo 5 (Caminho A, substitui o Elipse)

Recebe os eventos de pedido do agente local (Grupo 1), grava no PostgreSQL e responde as consultas do console.
Feita a partir do "Código completo API-Broker" do professor, com estas correções:

| Problema no material | Correção |
|---|---|
| `/order/current` registrada depois de `/order/:trackingCode`, por isso nunca era alcançada | a rota `/current` vem antes |
| o 1º evento de um pedido novo falhava por causa da chave estrangeira | a ordem é criada antes do evento, dentro de uma transação |
| `db.js` era uma cópia do `schema.sql` | conexão de verdade, com SSL no Render |
| erro assíncrono derrubava a requisição sem resposta | 400 para JSON inválido e 500 para o resto, sempre com uma mensagem |
| pedido concluído voltava a "em produção" quando chegava um evento atrasado | o status só avança (CRIADA → EM_PRODUCAO → CONCLUIDA) |
| um evento repetido era gravado duas vezes | responde 200 `{duplicado:true}` e não grava de novo |
| o status CRIADA nunca era usado | novo `POST /api/Events/order` |

## Endpoints

Gravação (o agente chama; exige o token quando `API_TOKEN` está definido, no cabeçalho `Authorization: Bearer <token>` ou `x-api-token`):

- `POST /api/Events/order/movedin` · `{componentId, trackingCode, timeStamp}`
- `POST /api/Events/process/started` · `{componentId, trackingCode, timeStamp, processCode}`
- `POST /api/Events/process/finished` · igual ao anterior
- `POST /api/Events/order/movedout` · `{componentId, trackingCode, timeStamp}`
- `POST /api/Events/order/completed` · somente `componentId` 4 (Expedição)
- `POST /api/Events/order` · `{trackingCode}`, cria o pedido como CRIADA

Consulta (livre; o CORS só libera as origens de `CORS_ORIGINS`):

- `GET /api/Events/order/current` · pedido em produção mais recente
- `GET /api/Events/order/:trackingCode` · pedido e todos os eventos dele
- `GET /api/Events/orders?limit=50` · últimos pedidos
- `GET /api/Events/metrics` · contagens, ciclo mediano por estação (o "4" alimenta o OEE do console) e lead time
- `GET /saude` · `{ok, banco}`

## Rodar no computador

```bash
cd api-mes
npm ci
cp .env.example .env      # coloque o DATABASE_URL de um PostgreSQL
npm run dev               # porta 4321
./testar.sh http://localhost:4321            # Linux/Mac
.\testar.ps1 http://localhost:4321           # Windows (PowerShell)
```

## Testes

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/mes_teste npm test
```

Sem `TEST_DATABASE_URL`, apenas os testes de lógica rodam. O GitHub Actions (`.github/workflows/api-mes.yml`) sobe um PostgreSQL e roda todos os testes.

## Deploy no Render

O `render.yaml` na raiz do repositório cria o serviço `smart40-api-mes` e o banco `smart40-mes-db`. Para usar: New → Blueprint → escolher o repositório. No deploy, preencha `CORS_ORIGINS` com a URL da Vercel. O `API_TOKEN` é gerado automaticamente; copie o valor em Environment e passe ao Grupo 1.

Plano gratuito: o serviço hiberna depois de cerca de 15 min sem uso, e a primeira requisição depois disso demora uns 30 s. O banco gratuito expira depois de um tempo; confira a data no painel.
