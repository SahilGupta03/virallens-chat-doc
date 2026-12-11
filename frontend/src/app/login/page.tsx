"use client";

import { useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/api";
import { Spinner } from "@/components/Spinner";

export default function LoginPage() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "login") await api.login(email, password);
      else await api.signup(email, password);
      // Full page load (not a client-side navigation): no state from a previous
      // session is kept in memory. With cacheComponents, Next.js keeps visited
      // pages mounted in the background, so a soft navigation would keep it.
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-full overflow-hidden bg-slate-50">
      {/* Left half (large screens only): what the app does, with a small animated example */}
      <section className="relative hidden w-1/2 animate-gradient flex-col justify-between overflow-hidden bg-linear-to-br from-indigo-600 via-violet-600 to-sky-500 bg-size-[200%_200%] p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -top-24 -left-16 size-80 animate-blob rounded-full bg-white/10 blur-3xl" />
        <div
          className="pointer-events-none absolute -right-20 bottom-0 size-96 animate-blob rounded-full bg-sky-300/20 blur-3xl"
          style={{ animationDelay: "-7s" }}
        />

        <div className="relative animate-fade-in-up">
          <p className="flex items-center gap-2 text-sm font-medium text-indigo-100">
            <span className="flex size-8 items-center justify-center rounded-lg bg-white/15 text-base">📄</span>
            Chat With Your Documents
          </p>
          <h2 className="mt-10 max-w-md text-4xl leading-tight font-semibold">
            Ask your PDFs. See exactly where every answer came from.
          </h2>
          <ul className="mt-8 space-y-3 text-indigo-50">
            {FEATURES.map((text, i) => (
              <li
                key={text}
                className="flex animate-fade-in-up items-center gap-3"
                style={{ animationDelay: `${300 + i * 150}ms` }}
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-white/20 text-xs">✓</span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <DemoChat />
      </section>

      {/* Right half: the form. Soft drifting colours behind it. */}
      <div className="relative flex flex-1 items-center justify-center p-6">
        <div className="pointer-events-none absolute top-10 right-10 size-72 animate-blob rounded-full bg-indigo-200/50 blur-3xl" />
        <div
          className="pointer-events-none absolute bottom-10 left-10 size-72 animate-blob rounded-full bg-sky-200/50 blur-3xl"
          style={{ animationDelay: "-5s" }}
        />

        <div className="relative w-full max-w-sm animate-fade-in-up rounded-2xl border border-white/60 bg-white/80 p-8 shadow-xl shadow-indigo-100 backdrop-blur">
          {/* On small screens the left panel is hidden, so show the app name here */}
          <p className="mb-4 text-sm font-medium text-indigo-600 lg:hidden">Chat With Your Documents</p>
          <h1 className="text-2xl font-semibold">{mode === "login" ? "Welcome back" : "Create your account"}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {mode === "login"
              ? "Log in to chat with your documents."
              : "Upload PDFs, ask questions, and see exactly where each answer came from."}
          </p>

          <div className="relative mt-6 grid grid-cols-2 rounded-lg bg-slate-100 p-1 text-sm">
            {/* White pill that slides under the selected tab */}
            <span
              aria-hidden="true"
              className={`absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-md bg-white shadow-sm transition-transform duration-300 ease-out ${
                mode === "signup" ? "translate-x-full" : ""
              }`}
            />
            {(["login", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  // Switching between "Log in" and "Sign up" starts with an empty form
                  setMode(m);
                  setEmail("");
                  setPassword("");
                  setError(null);
                }}
                className={`relative rounded-md py-1.5 font-medium transition-colors ${
                  mode === m ? "text-slate-900" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {m === "login" ? "Log in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block text-sm">
              <span className="font-medium">Email</span>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium">Password</span>
              <input
                type="password"
                required
                minLength={8}
                maxLength={72}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              {mode === "signup" && (
                <span className="mt-1 block animate-fade-in text-xs text-slate-500">At least 8 characters.</span>
              )}
            </label>

            {error && <p className="animate-fade-in rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-linear-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-medium text-white shadow-md shadow-indigo-200 transition hover:shadow-lg hover:shadow-indigo-300 hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
            >
              {busy && <Spinner />}
              {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}

const FEATURES = [
  "Every answer cites the page it came from",
  "“Not found” instead of a guess",
  "Your documents stay private to you",
];

// A made-up example conversation that appears piece by piece (animation delays only, no real data)
function DemoChat() {
  return (
    <div className="relative w-full max-w-md space-y-3 rounded-2xl bg-white/10 p-5 text-sm backdrop-blur" aria-hidden="true">
      <p
        className="ml-auto w-fit animate-fade-in-up rounded-2xl rounded-br-sm bg-white px-4 py-2 text-indigo-700"
        style={{ animationDelay: "700ms" }}
      >
        How many days of leave do I get?
      </p>
      <div
        className="w-fit max-w-[90%] animate-fade-in-up rounded-2xl rounded-bl-sm bg-white/90 px-4 py-2 text-slate-700"
        style={{ animationDelay: "1400ms" }}
      >
        You get 18 days of paid leave per year
        <span
          className="ml-1 inline-block animate-pop rounded bg-indigo-600 px-1 align-super text-[10px] font-semibold text-white"
          style={{ animationDelay: "2000ms" }}
        >
          S1
        </span>
      </div>
      <p
        className="w-fit animate-fade-in-up rounded-lg border-l-4 border-white/70 bg-white/15 px-3 py-2 text-xs text-indigo-50"
        style={{ animationDelay: "2500ms" }}
      >
        handbook.pdf, page 1: &ldquo;Every full-time employee gets 18 days of paid annual leave&hellip;&rdquo;
      </p>
    </div>
  );
}
