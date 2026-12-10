// Small typed wrapper around fetch for the Express API (proxied at /api).

export interface User {
  id: string;
  email: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  version: number;
  status: "processing" | "ready" | "failed";
  pageCount: number | null;
  summary: string | null;
  error: string | null;
  createdAt: string;
}

export interface Citation {
  label: string; // "S1"
  documentId: string;
  documentName: string;
  version: number;
  replaced: boolean;
  pageNumber: number;
  snippet: string;
}

export interface ChatTurn {
  id: string;
  question: string;
  answer: string;
  found: boolean;
  createdAt: string;
  citations: Citation[];
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, { credentials: "same-origin", ...init });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (typeof body?.error === "string") message = body.error;
    } catch {
      // response had no JSON body
    }
    throw new ApiError(message, res.status);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const api = {
  me: () => request<User>("/auth/me"),
  login: (email: string, password: string) => postJson<User>("/auth/login", { email, password }),
  signup: (email: string, password: string) => postJson<User>("/auth/signup", { email, password }),
  logout: () => postJson<{ ok: true }>("/auth/logout", {}),

  listDocuments: () => request<DocumentItem[]>("/documents"),
  uploadDocument: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<DocumentItem>("/documents", { method: "POST", body: form });
  },
  deleteDocument: (id: string) => request<void>(`/documents/${id}`, { method: "DELETE" }),

  ask: (question: string) => postJson<ChatTurn>("/chat", { question }),
  history: () => request<ChatTurn[]>("/chat/history"),
  clearHistory: () => request<void>("/chat/history", { method: "DELETE" }),
};
