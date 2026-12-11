"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, type User } from "@/lib/api";
import { DocumentsPanel } from "@/components/DocumentsPanel";
import { ChatPanel } from "@/components/ChatPanel";
import { Spinner } from "@/components/Spinner";

// Main screen: documents on the left, chat on the right.
// Not logged in -> go to /login.
export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [chatReloadKey, setChatReloadKey] = useState(0);

  useEffect(() => {
    api
      .me()
      .then(setUser)
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api.logout();
    // Full page load, so this user's documents and chats are not kept in memory
    // (cacheComponents would otherwise keep this page mounted in the background)
    window.location.replace("/login");
  }

  if (!user) {
    return (
      <main className="flex h-full items-center justify-center gap-2 text-sm text-slate-400">
        <Spinner /> Loading…
      </main>
    );
  }

  return (
    <div className="flex h-full animate-fade-in flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <h1 className="font-semibold">Chat With Your Documents</h1>
        <div className="flex items-center gap-4 text-sm">
          <span className="text-slate-500">{user.email}</span>
          <button
            type="button"
            onClick={logout}
            className="rounded-md px-2 py-1 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            Log out
          </button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="w-80 shrink-0 border-r border-slate-200 bg-slate-50">
          <DocumentsPanel onDeleted={() => setChatReloadKey((k) => k + 1)} />
        </aside>
        <main className="min-w-0 flex-1 bg-white">
          <ChatPanel reloadKey={chatReloadKey} />
        </main>
      </div>
    </div>
  );
}
