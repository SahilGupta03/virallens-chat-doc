"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type DocumentItem } from "@/lib/api";
import { Spinner } from "@/components/Spinner";

// Left side of the app: upload PDFs and see / delete your documents.
export function DocumentsPanel({ onDeleted }: { onDeleted: () => void }) {
  const [docs, setDocs] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null); // short success message, e.g. after a delete
  const [openSummary, setOpenSummary] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false); // a file is being dragged over the upload box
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
    setNotice(null);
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
    setNotice(null);
    try {
      await api.deleteDocument(doc.id);
      await refresh();
      onDeleted(); // chat answers that cited it are gone too
      // Say what happened: otherwise answers disappearing from the chat looks like a bug.
      // "Not found" answers stay, because they were not built from any document.
      setNotice(
        doc.status === "ready"
          ? `Deleted "${doc.name}". Chat answers that used it were removed too.`
          : `Removed the ${doc.status} upload of "${doc.name}".`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  return (
    <section className="flex h-full flex-col">
      <div className="border-b border-slate-200 p-4">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Your documents</h2>
        {/* Click to choose a file, or drag PDFs onto the box */}
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => {
            e.preventDefault(); // needed, or the browser opens the dropped file itself
            setDragging(true);
          }}
          onDragLeave={(e) => {
            // Moving over the text inside the box also fires dragleave: ignore that
            if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!uploading) upload(e.dataTransfer.files);
          }}
          disabled={uploading}
          className={`mt-3 flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 py-4 text-sm transition-all duration-200 active:scale-[0.98] disabled:opacity-60 ${
            dragging
              ? "scale-[1.02] border-indigo-500 bg-indigo-50 text-indigo-700"
              : "border-slate-300 text-slate-600 hover:border-indigo-400 hover:bg-white hover:text-indigo-600"
          }`}
        >
          {uploading && <Spinner />}
          {uploading ? "Uploading…" : dragging ? "Drop to upload" : "+ Upload PDF"}
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          hidden
          onChange={(e) => upload(e.target.files)}
        />
        <p className="mt-2 text-xs text-slate-400">
          PDF only, up to 20 MB. Drag &amp; drop works too. Same file name = new version.
        </p>
        {error && <p className="mt-2 animate-fade-in rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        {notice && (
          <p className="mt-2 flex animate-fade-in items-start justify-between gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-emerald-600 hover:text-emerald-900"
              aria-label="Dismiss"
            >
              ×
            </button>
          </p>
        )}
      </div>

      <ul className="flex-1 space-y-2 overflow-y-auto p-4">
        {/* Grey placeholder cards while the list loads */}
        {loading &&
          [1, 2].map((i) => (
            <li key={i} className="animate-pulse rounded-lg border border-slate-200 bg-white p-3">
              <div className="h-3.5 w-2/3 rounded bg-slate-200" />
              <div className="mt-2 h-3 w-1/3 rounded bg-slate-100" />
            </li>
          ))}
        {!loading && docs.length === 0 && (
          <li className="animate-fade-in text-sm text-slate-400">
            No documents yet. Upload a PDF to start asking questions.
          </li>
        )}
        {docs.map((doc) => (
          <li
            key={doc.id}
            className="relative animate-fade-in-up overflow-hidden rounded-lg border border-slate-200 bg-white p-3 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium" title={doc.name}>
                  {doc.name}
                </p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  {/* key = status: a new badge (with its pop animation) each time the status changes */}
                  <StatusBadge key={doc.status} status={doc.status} />
                  <span>v{doc.version}</span>
                  {doc.pageCount !== null && <span>{doc.pageCount} pages</span>}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(doc)}
                className="shrink-0 rounded px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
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
                className="mt-2 animate-fade-in text-left text-xs text-slate-600 transition-colors hover:text-slate-900"
                title={openSummary === doc.id ? "Show less" : "Show the full summary"}
              >
                <span className={openSummary === doc.id ? "" : "line-clamp-2"}>{doc.summary}</span>
              </button>
            )}
            {/* Thin moving bar at the bottom of the card while the PDF is processed */}
            {doc.status === "processing" && (
              <div className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-amber-100">
                <div className="h-full w-1/3 animate-progress bg-amber-500" />
              </div>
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
    <span
      className={`inline-flex animate-pop items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[status]}`}
    >
      {status === "processing" && <span className="size-1.5 animate-pulse rounded-full bg-amber-500" />}
      {status === "processing" ? "processing…" : status}
    </span>
  );
}
