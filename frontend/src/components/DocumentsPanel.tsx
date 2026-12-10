"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type DocumentItem } from "@/lib/api";

// Left side of the app: upload PDFs and see / delete your documents.
export function DocumentsPanel({ onDeleted }: { onDeleted: () => void }) {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openSummary, setOpenSummary] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setDocs(await api.listDocuments());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load documents");
    } finally {
      setLoading(false);
    }
  }, []);

  // First load
  useEffect(() => {
    api
      .listDocuments()
      .then(setDocs)
      .catch(() => setError("Could not load documents"))
      .finally(() => setLoading(false));
  }, []);

  // While anything is processing, check again every 2 seconds.
  // The summary is written a few seconds after a document becomes ready,
  // so also keep checking for a short while after an upload finishes.
  const processing = docs.some((d) => d.status === "processing");
  const missingSummary = docs.some((d) => d.status === "ready" && !d.summary);
  useEffect(() => {
    if (!processing && !missingSummary) return;
    const timer = setInterval(refresh, 2000);
    // Summaries are optional (no API key = none): stop waiting for them after a minute
    const stop = processing ? undefined : setTimeout(() => clearInterval(timer), 60_000);
    return () => {
      clearInterval(timer);
      clearTimeout(stop);
    };
  }, [processing, missingSummary, refresh]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const existing = docs.find((d) => d.name === file.name && d.status === "ready");
        if (
          existing &&
          !confirm(`"${file.name}" already exists. Upload as version ${existing.version + 1}? ` +
            "The old version will no longer be used for answers.")
        ) {
          continue;
        }
        await api.uploadDocument(file);
      }
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function remove(doc: DocumentItem) {
    const what =
      doc.status === "ready"
        ? `Delete "${doc.name}" for good?\n\nThis removes every version, the file, its search index, and every chat answer that used it. This cannot be undone.`
        : `Remove this ${doc.status} upload of "${doc.name}"?`;
    if (!confirm(what)) return;
    setError(null);
    try {
      await api.deleteDocument(doc.id);
      await refresh();
      onDeleted(); // chat answers that cited it are gone too
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <section className="flex h-full flex-col">
      <div className="border-b border-slate-200 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your documents</h2>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          disabled={uploading}
          className="mt-3 w-full rounded-lg border-2 border-dashed border-slate-300 px-3 py-4 text-sm text-slate-600 hover:border-indigo-400 hover:text-indigo-600 disabled:opacity-60"
        >
          {uploading ? "Uploading…" : "+ Upload PDF"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => upload(e.target.files)}
        />
        <p className="mt-2 text-xs text-slate-400">PDF only, up to 20 MB. Same file name = new version.</p>
        {error && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      </div>

      <ul className="flex-1 space-y-2 overflow-y-auto p-4">
        {loading && <li className="text-sm text-slate-400">Loading…</li>}
        {!loading && docs.length === 0 && (
          <li className="text-sm text-slate-400">No documents yet. Upload a PDF to start asking questions.</li>
        )}
        {docs.map((doc) => (
          <li key={doc.id} className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={doc.name}>
                  {doc.name}
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <StatusBadge status={doc.status} />
                  <span>v{doc.version}</span>
                  {doc.pageCount !== null && <span>{doc.pageCount} pages</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(doc)}
                className="shrink-0 rounded px-2 py-1 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600"
                aria-label={`Delete ${doc.name}`}
              >
                Delete
              </button>
            </div>
            {doc.status === "failed" && doc.error && <p className="mt-2 text-xs text-red-600">{doc.error}</p>}
            {doc.summary && (
              <button
                type="button"
                onClick={() => setOpenSummary(openSummary === doc.id ? null : doc.id)}
                className="mt-2 text-left text-xs text-slate-600"
              >
                <span className={openSummary === doc.id ? "" : "line-clamp-2"}>{doc.summary}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatusBadge({ status }: { status: DocumentItem["status"] }) {
  const styles = {
    processing: "bg-amber-100 text-amber-800",
    ready: "bg-emerald-100 text-emerald-800",
    failed: "bg-red-100 text-red-800",
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}>
      {status === "processing" ? "processing…" : status}
    </span>
  );
}
