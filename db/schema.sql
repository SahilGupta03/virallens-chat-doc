-- Extensions
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 2. Documents (one row per uploaded version)
CREATE TABLE IF NOT EXISTS documents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  version     INT  NOT NULL DEFAULT 1,
  is_latest   BOOLEAN NOT NULL DEFAULT true,
  file_path   TEXT,
  page_count  INT,
  status      TEXT NOT NULL DEFAULT 'processing'
              CHECK (status IN ('processing', 'ready', 'failed')),
  summary     TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name, version)
);

-- Only ONE latest version per (user, document name)
CREATE UNIQUE INDEX IF NOT EXISTS documents_one_latest
  ON documents (user_id, name) WHERE is_latest;

  -- Lets chunks reference (document id + owner) together
CREATE UNIQUE INDEX IF NOT EXISTS documents_id_user
  ON documents (id, user_id);

-- 3. Chunks (pieces of a document + their embeddings)
CREATE TABLE IF NOT EXISTS chunks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  UUID NOT NULL,
  user_id      UUID NOT NULL,
  chunk_index  INT  NOT NULL,
  page_number  INT  NOT NULL,
  content      TEXT NOT NULL,
  embedding    vector(384) NOT NULL,
  FOREIGN KEY (document_id, user_id)
    REFERENCES documents (id, user_id) ON DELETE CASCADE
);

-- Fast "nearest meaning" search
CREATE INDEX IF NOT EXISTS chunks_embedding_idx
  ON chunks USING hnsw (embedding vector_cosine_ops);

-- Fast filter by owner
CREATE INDEX IF NOT EXISTS chunks_user_idx ON chunks (user_id);

-- 4. Chat history: one row = one question + its answer
CREATE TABLE IF NOT EXISTS chat_turns (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question    TEXT NOT NULL,
  answer      TEXT NOT NULL,
  found       BOOLEAN NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chat_turns_user_idx
  ON chat_turns (user_id, created_at);

-- 5. Sources used by each answer
CREATE TABLE IF NOT EXISTS citations (
  turn_id      UUID NOT NULL REFERENCES chat_turns(id) ON DELETE CASCADE,
  document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  label        TEXT NOT NULL,
  page_number  INT  NOT NULL,
  snippet      TEXT NOT NULL,
  PRIMARY KEY (turn_id, label)
);

CREATE INDEX IF NOT EXISTS citations_document_idx
  ON citations (document_id);

-- 6. Later additions (written so this file can be re-run safely)

-- Why processing failed (e.g. a scanned PDF with no text), shown to the user
ALTER TABLE documents ADD COLUMN IF NOT EXISTS error_message TEXT;

-- Deleting a document cascades to its chunks: this keeps that delete fast
CREATE INDEX IF NOT EXISTS chunks_document_idx ON chunks (document_id);