import fs from "node:fs/promises";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { pool } from "../db";
import { config } from "../config";
import { requireAuth } from "../auth";
import { enqueueDocument } from "../ingest";

export const documentsRouter = Router();
documentsRouter.use(requireAuth); // every route below needs a logged-in user

// Keep the upload in memory first: we check it really is a PDF before saving it
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
});

const PDF_MAGIC = Buffer.from("%PDF-");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface DocumentListRow {
  id: string;
  name: string;
  version: number;
  status: "processing" | "ready" | "failed";
  page_count: number | null;
  summary: string | null;
  error_message: string | null;
  created_at: Date;
}

// GET /documents -> the user's documents (latest versions + uploads in progress/failed)
documentsRouter.get("/", async (req, res) => {
  const { rows } = await pool.query<DocumentListRow>(
    `SELECT id, name, version, status, page_count, summary, error_message, created_at
     FROM documents
     WHERE user_id = $1 AND (is_latest OR status <> 'ready')
     ORDER BY created_at DESC`,
    [req.userId],
  );
  res.json(rows.map(toApiDocument));
});

// POST /documents (multipart/form-data, field "file") -> 202, processing starts in the background.
// Uploading a file with the same name as an existing one creates a new version.
documentsRouter.post("/", upload.single("file"), async (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Attach a PDF in the "file" field' });
    return;
  }
  // Check the file's first bytes, not just its name or browser-reported type
  if (!file.buffer.subarray(0, PDF_MAGIC.length).equals(PDF_MAGIC)) {
    res.status(415).json({ error: "Only PDF files are supported" });
    return;
  }
  const name = cleanFileName(file.originalname);

  let inserted;
  try {
    // New row is NOT latest yet: it only becomes latest once processing succeeds
    inserted = await pool.query<DocumentListRow>(
      `INSERT INTO documents (user_id, name, version, is_latest, status)
       SELECT $1, $2, COALESCE(MAX(version), 0) + 1, false, 'processing'
       FROM documents WHERE user_id = $1 AND name = $2
       RETURNING id, name, version, status, page_count, summary, error_message, created_at`,
      [req.userId, name],
    );
  } catch (err) {
    if ((err as { code?: string }).code === "23505") {
      res.status(409).json({ error: "This file is already being uploaded. Try again in a moment." });
      return;
    }
    throw err;
  }
  const doc = inserted.rows[0];

  // Files live in uploads/<userId>/<documentId>.pdf: the name never comes from the user
  const userDir = path.join(config.UPLOAD_DIR, req.userId!);
  const filePath = path.join(userDir, `${doc.id}.pdf`);
  await fs.mkdir(userDir, { recursive: true });
  await fs.writeFile(filePath, file.buffer);
  await pool.query("UPDATE documents SET file_path = $2 WHERE id = $1", [doc.id, filePath]);

  enqueueDocument(doc.id);
  res.status(202).json(toApiDocument(doc));
});

// DELETE /documents/:id -> hard delete.
// Deleting the latest version deletes the whole document: every version, file,
// chunk and embedding, and every chat answer that cited it.
// Deleting a failed/processing upload deletes just that upload.
documentsRouter.delete("/:id", async (req, res) => {
  const id = String(req.params.id);
  if (!UUID_RE.test(id)) {
    res.status(404).json({ error: "Document not found" });
    return;
  }

  const client = await pool.connect();
  let filePaths: string[] = [];
  try {
    await client.query("BEGIN");
    const target = await client.query<{ name: string; is_latest: boolean }>(
      "SELECT name, is_latest FROM documents WHERE id = $1 AND user_id = $2 FOR UPDATE",
      [id, req.userId],
    );
    if (!target.rows[0]) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Document not found" }); // also for other users' documents
      return;
    }
    const { name, is_latest } = target.rows[0];

    const victims = is_latest
      ? await client.query<{ id: string; file_path: string | null }>(
          "SELECT id, file_path FROM documents WHERE user_id = $1 AND name = $2 FOR UPDATE",
          [req.userId, name],
        )
      : await client.query<{ id: string; file_path: string | null }>(
          "SELECT id, file_path FROM documents WHERE id = $1",
          [id],
        );
    const ids = victims.rows.map((r) => r.id);
    filePaths = victims.rows.flatMap((r) => (r.file_path ? [r.file_path] : []));

    // Chat answers built from this document are derived data: delete them too
    await client.query(
      `DELETE FROM chat_turns
       WHERE user_id = $1 AND id IN (SELECT turn_id FROM citations WHERE document_id = ANY($2::uuid[]))`,
      [req.userId, ids],
    );
    // Cascades to chunks (+ embeddings) and remaining citations
    await client.query("DELETE FROM documents WHERE user_id = $1 AND id = ANY($2::uuid[])", [
      req.userId,
      ids,
    ]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  // Files are removed after the database commit succeeds
  await Promise.all(filePaths.map((p) => fs.rm(p, { force: true })));
  res.status(204).end();
});

function toApiDocument(row: DocumentListRow) {
  return {
    id: row.id,
    name: row.name,
    version: row.version,
    status: row.status,
    pageCount: row.page_count,
    summary: row.summary,
    error: row.error_message,
    createdAt: row.created_at,
  };
}

// Display name only (never used as a file path). Multer decodes names as latin1.
function cleanFileName(original: string): string {
  const utf8 = Buffer.from(original, "latin1").toString("utf8");
  const base = utf8.split(/[\\/]/).pop() ?? "document.pdf";
  const cleaned = base.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 200);
  return cleaned || "document.pdf";
}
