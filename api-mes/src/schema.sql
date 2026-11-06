-- API MES da Smart 4.0 — roda sozinho quando a API liga (pode rodar de novo sem problema).

-- Um pedido (ordem de produção). Status: CRIADA -> EM_PRODUCAO -> CONCLUIDA
CREATE TABLE IF NOT EXISTS ordens (
  id            SERIAL PRIMARY KEY,
  tracking_code TEXT NOT NULL UNIQUE,
  status        TEXT NOT NULL DEFAULT 'CRIADA',
  criada_em     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  concluida_em  TIMESTAMPTZ
);

-- Cada acontecimento de um pedido numa estação (os 5 eventos do manual)
CREATE TABLE IF NOT EXISTS eventos (
  id            SERIAL PRIMARY KEY,
  tracking_code TEXT NOT NULL REFERENCES ordens(tracking_code),
  tipo          TEXT NOT NULL,
  component_id  INTEGER NOT NULL,
  process_code  TEXT,
  time_stamp    TIMESTAMPTZ NOT NULL,
  recebido_em   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_eventos_tracking ON eventos (tracking_code, time_stamp DESC);
-- o mesmo evento repetido (o Node-RED reenviando) não vira duas linhas
CREATE UNIQUE INDEX IF NOT EXISTS uq_eventos_repetidos ON eventos (tracking_code, tipo, component_id, time_stamp);
