/** Liga a API MES. No Render: PORT e DATABASE_URL vêm sozinhos. No computador: use o .env */
import { createApp } from "./app.js";
import { createPool, migrate } from "./db.js";

const db = createPool();
await migrate(db);
const origins = (process.env.CORS_ORIGINS ?? "http://localhost:8084").split(",").map((s) => s.trim()).filter(Boolean);
const app = createApp({ db, origins, apiToken: process.env.API_TOKEN || undefined });
const porta = Number(process.env.PORT || 4321);
app.listen(porta, () => console.log(`API MES ouvindo na porta ${porta}${process.env.API_TOKEN ? " (gravação exige token)" : ""}`));
