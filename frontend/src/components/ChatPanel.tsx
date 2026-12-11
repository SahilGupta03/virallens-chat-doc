"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, type ChatTurn, type Citation } from "@/lib/api";
import { Spinner } from "@/components/Spinner";

// Right side of the app: ask questions, see answers with their sources.
// `reloadKey` changes when a document is deleted, so history is fetched again.
export function ChatPanel({ reloadKey }: { reloadKey: number }) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState<string | null>(null); // question being answered
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .history()
      .then(setTurns)
      .catch(() => setError("Could not load chat history"));
  }, [reloadKey]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, pending]);

  async function ask(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || pending) return;
    setError(null);
    setPending(q);
    setQuestion("");
    try {
      const turn = await api.ask(q);
      setTurns((t) => [...t, turn]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
      setQuestion(q); // let the user retry without retyping
    } finally {
      setPending(null);
    }
  }

  async function clear() {
    if (!confirm("Delete your whole chat history? This cannot be undone.")) return;
    await api.clearHistory();
    setTurns([]);
  }

  return (
    <section className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">Ask your documents</h2>
        {turns.length > 0 && (
          <button
            type="button"
            onClick={clear}
            className="rounded px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
          >
            Clear history
          </button>
        )}
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
        {turns.length === 0 && !pending && (
          <div className="mx-auto max-w-md animate-fade-in-up pt-16 text-center text-sm text-slate-500">
            <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-indigo-50 text-xl text-indigo-600">
              ?
            </div>
            <p className="font-medium text-slate-700">Ask a question about your PDFs.</p>
            <p className="mt-2">
              Every answer links to the page it came from. If the answer is not in your documents, you will be told so
              instead of getting a guess.
            </p>
          </div>
        )}
        {turns.map((turn) => (
          <Turn key={turn.id} turn={turn} />
        ))}
        {pending && (
          <div className="animate-fade-in-up">
            <Question text={pending} />
            {/* "Typing" bubble while the answer is on its way */}
            <div className="mt-3 inline-flex items-center gap-3 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-4 py-3">
              <span className="flex gap-1" aria-hidden="true">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="size-2 animate-typing-dot rounded-full bg-indigo-400"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </span>
              <span className="text-sm text-slate-400">Searching your documents…</span>
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      <form onSubmit={ask} className="border-t border-slate-200 bg-white p-4">
        {error && <p className="mb-2 animate-fade-in rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={2000}
            placeholder="e.g. How many days of leave do I get?"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <button
            type="submit"
            disabled={!question.trim() || pending !== null}
            className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-700 active:scale-95 disabled:opacity-50"
          >
            {pending && <Spinner />}
            Ask
          </button>
        </div>
      </form>
    </section>
  );
}

function Question({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-indigo-600 px-4 py-2 text-sm text-white">{text}</p>
    </div>
  );
}

function Turn({ turn }: { turn: ChatTurn }) {
  const [selected, setSelected] = useState<Citation | null>(null);
  const byLabel = new Map(turn.citations.map((c) => [c.label, c]));

  return (
    <div className="animate-fade-in-up">
      <Question text={turn.question} />
      <div
        className={`mt-3 max-w-[85%] rounded-2xl rounded-bl-sm border px-4 py-3 text-sm leading-relaxed shadow-sm ${
          turn.found ? "border-slate-200 bg-white" : "border-amber-200 bg-amber-50 text-amber-900"
        }`}
      >
        {turn.found ? (
          <AnswerText text={turn.answer} byLabel={byLabel} onSelect={setSelected} selected={selected} />
        ) : (
          <p>{turn.answer}</p>
        )}

        {turn.citations.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
            {turn.citations.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => setSelected(selected?.label === c.label ? null : c)}
                className={`rounded-md border px-2 py-1 text-xs transition-all duration-150 hover:-translate-y-px ${
                  selected?.label === c.label
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700 shadow-sm"
                    : "border-slate-200 text-slate-600 hover:border-indigo-300 hover:shadow-sm"
                }`}
              >
                <span className="font-semibold">{c.label}</span> {c.documentName}, p. {c.pageNumber}
                {c.replaced && <span className="ml-1 text-amber-600">(v{c.version}, replaced)</span>}
              </button>
            ))}
          </div>
        )}

        {/* key = label: switching to another source replays the slide-in */}
        {selected && (
          <blockquote
            key={selected.label}
            className="mt-3 animate-fade-in-up rounded-lg border-l-4 border-indigo-300 bg-slate-50 p-3 text-xs text-slate-600"
          >
            <p className="mb-1 font-medium text-slate-700">
              {selected.documentName} (v{selected.version}), page {selected.pageNumber}
            </p>
            <p className="whitespace-pre-wrap">{selected.snippet}</p>
          </blockquote>
        )}
      </div>
    </div>
  );
}

// Renders "Leave is 24 days [S1]." with [S1] as a clickable chip
function AnswerText({
  text,
  byLabel,
  onSelect,
  selected,
}: {
  text: string;
  byLabel: Map<string, Citation>;
  onSelect: (c: Citation | null) => void;
  selected: Citation | null;
}) {
  const parts = text.split(/(\[S\d+\])/g);
  return (
    <p className="whitespace-pre-wrap">
      {parts.map((part, i) => {
        const citation = byLabel.get(part.slice(1, -1));
        if (!citation) return <span key={i}>{part}</span>;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onSelect(selected?.label === citation.label ? null : citation)}
            className={`mx-0.5 rounded px-1 text-[11px] font-semibold align-super transition-colors ${
              selected?.label === citation.label
                ? "bg-indigo-600 text-white"
                : "bg-indigo-100 text-indigo-700 hover:bg-indigo-200"
            }`}
            title={`${citation.documentName}, page ${citation.pageNumber}`}
          >
            {citation.label}
          </button>
        );
      })}
    </p>
  );
}
