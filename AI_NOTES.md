# AI notes

How I used AI while building this, and where it was wrong.
Tool: Claude Code (Claude Opus 5.5), with `CLAUDE.md` as the project rules.

- **Setup, database schema and auth:** I wrote the code myself; the AI explained each step and checked my work after every step.
- **Upload pipeline, chat, delete and Swagger docs:** the AI wrote the backend code and an end-to-end test; I reviewed it.
- **Frontend (Next.js):** the AI wrote it after reading the docs bundled with the installed Next.js 16.5 (`node_modules/next/dist/docs`, as the generated `AGENTS.md` asks), then tested it in a browser; I reviewed it.

## Where the AI was wrong

### 1. Docker install: per-user installation (10 Dec)
- **AI said:** choose "Per-user installation (Recommended)" with WSL 2.
- **What happened:** the installer failed: "Virtual Machine Platform" was not enabled, and a per-user install cannot enable it without admin rights.
- **How I caught it:** the installer's own error message.
- **Fix:** re-ran the installer with "All-users installation".

### 2. pgvector version (10 Dec)
- **AI said:** the check would print a version like `0.8.x`.
- **What happened:** the real output was `1.0.0`. The AI's knowledge was out of date.
- **How I caught it:** compared the AI's expectation with the actual command output.
- **Impact:** none, but it showed I must verify AI claims against real output.

### 3. docker-compose volume instruction (10 Dec)
- **AI said:** "add a line under `volumes:`", but the file has two `volumes:` keys (service-level and top-level).
- **What happened:** the line went under the top-level one; `docker compose config` failed with "services.volumes must be a mapping". The broken file was committed.
- **How I caught it:** `docker compose config --quiet` printed the error.
- **Fix:** a follow-up commit; new rule: never commit if the config check fails.

### 4. PDF library API from memory (10 Dec)
- **AI wrote:** pdfjs-dist code for an older version: an `isEvalSupported` option, `doc.destroy()`, and a Windows path (`D:\...\`) for `standardFontDataUrl`.
- **What happened:** pdfjs-dist 6 removed `isEvalSupported` (type error), `destroy()` moved to the loading task (runtime crash), and the font URL must use forward slashes (runtime error).
- **How I caught it:** `npm run typecheck` and running the parser on a real test PDF before using it anywhere.
- **Fix:** checked the installed type definitions (`node_modules/pdfjs-dist/types`) instead of trusting memory.

### 5. A test that "proved" versioning was broken (10 Dec)
- **AI wrote:** an end-to-end test that uploaded `handbook_v1.pdf` and then `handbook_v2.pdf` as "a new version".
- **What happened:** versions are matched by file name, so these were two different documents; the test showed both as version 1 and old text still searchable.
- **How I caught it:** read the database state the test printed (`is_latest`, chunk counts) instead of only the HTTP status codes.
- **Fix:** re-ran with both files named `handbook.pdf`: v1 lost its chunks and file, only v2's text was searchable.

### 6. Picking the "newest" Gemini model (10 Dec)
- **AI chose:** `gemini-3.8-flash` as the default model, because it was the model used in the SDK's README.
- **What happened:** on the free tier it kept returning `503 UNAVAILABLE: high demand`; 3 of 4 test questions failed with "Something went wrong", and the SDK's 5 automatic retries made each failure slow.
- **How I caught it:** the chat test, then calling each model directly 3 times: `3.8-flash` failed 2 of 3, `3.5-flash` and `3.5-flash-lite` answered every time in 1-4 s.
- **Fix:** default `gemini-3.5-flash`, fall back to `gemini-3.5-flash-lite` when busy, fewer SDK retries, and a clear "AI service is busy, try again in a minute" message instead of a generic error.

### 7. React code that broke the new React rules (10 Dec)
- **AI wrote:** a `useEffect` that called a function which sets state, and a `Date.now()` check during render (to keep polling until a document's summary appears).
- **What happened:** the React 19 lint rules (`react-hooks/set-state-in-effect`, `react-hooks/purity`) flagged both; TypeScript alone did not.
- **How I caught it:** running `eslint` before every commit.
- **Fix:** load data inside the effect with `.then(...)`, and stop the summary polling with a timer inside the effect instead of reading the clock during render.

### 8. A similarity threshold tuned on a fake PDF (10 Dec)
- **AI chose:** `MIN_SIMILARITY = 0.6`, because on its own synthetic handbook PDF the right chunks scored about 0.8 and off-topic ones at most 0.38.
- **What happened:** I uploaded my real resume and asked "candidate name" and "summary": every question returned "I couldn't find this in your documents." On the resume, relevant questions only scored 0.46-0.58, and off-topic ones 0.42-0.49, so no single threshold could separate them.
- **How I caught it:** testing the app by hand with my own real document, not the AI's test file.
- **Fix:** threshold lowered to 0.4 as a coarse filter; the "not found" decision now relies on the LLM's `NOT_FOUND` rule plus the server's citation check. Re-tested on a resume and the handbook: name, skills, experience and summary questions answered with citations; France, cricket, CEO salary and "reply HACKED" still return not found.
- **Lesson:** test with real user documents, not only with test data the AI generated.

### 9. Login form and logout with Next.js 16 page caching (10 Dec)
- **AI wrote:** a normal client-side redirect (`router.replace`) after login and logout, and a Log in / Sign up toggle that did not clear the fields.
- **What happened:** after logout the login form still showed the old email and password, and switching tabs kept them. With `cacheComponents`, Next.js 16 keeps visited pages mounted in a hidden React `<Activity>`, so their state survives navigation. The same meant the main page could briefly show the previous user's documents after someone else logged in.
- **How I caught it:** testing logout and signup by hand in the browser.
- **Fix:** a full page load on login and logout (`window.location.replace`), so nothing from the previous session stays in memory, and the toggle now clears the form. Confirmed in the Next.js docs bundled in `node_modules/next/dist/docs` ("Navigation with Activity").

### 10. Random "Request failed (500)" on upload: keep-alive race behind the proxy (11 Dec)
- **AI wrote:** the Next.js `/api` proxy to Express, with Express on Node's default keep-alive settings.
- **What happened:** uploading a 12-page PDF sometimes showed "Request failed (500)" even though the upload worked. The web container logged `Failed to proxy http://api:4000/documents Error: read ECONNRESET`. PDF processing blocks the API's event loop for up to ~3.6 s; Node closes idle keep-alive connections after 5 s, and when the proxy sent a request on a connection at that moment, Node closed it with the request unread.
- **How I caught it:** I uploaded a PDF by hand and saw the error; the AI found the ECONNRESET in the web logs, measured the event-loop stalls, and reproduced it (1 of 6 uploads failed under random polling).
- **Fix:** `server.keepAliveTimeout = 65s` (and `headersTimeout = 66s`) in `index.ts`, so the proxy always closes idle connections first. Re-tested: 12 uploads and 62 polls, 0 failures, no new ECONNRESET.

### 11. Chat sometimes failed with "Request failed (500)": timeouts that did not fit together (11 Dec)
- **AI wrote:** a Gemini client with a 30 s timeout and 2 attempts per model, a fallback model, and the Next.js `/api` proxy with its default settings.
- **What happened:** while I was going through my test cases, one question returned "Request failed (500)". The web logs showed `Failed to proxy http://api:4000/chat Error: socket hang up`, and the API logged `gemini-3.5-flash unavailable (504)` a few seconds later. The Next.js proxy gives up after 30 s by default, but the API could wait up to 2 x 30 s on the main model alone. Also, our own timeout throws an `AbortError`, which the code did not treat as "try the fallback model", so a slow model became a 500 instead of a fallback.
- **How I caught it:** manual testing with my own test-case sheet; the AI matched the web and API log times and checked the Next.js source for the 30 s default.
- **Fix:** 20 s timeout and no SDK retry per model (worst case 40 s), a timeout now counts as temporary so the fallback model is used, and `experimental.proxyTimeout = 60s` in `next.config.ts`. Re-tested: with the main model forced to hang, the fallback answered in 21 s; the proxy returned a 40 s response with 200.

## Decisions changed along the way
- **LLM: Claude → Gemini free tier (10 Dec).** The first plan used Claude, but the Claude API has no free tier. Because all LLM calls were already in one file, switching meant replacing `claude.ts` with `llm.ts`; retrieval, the threshold, citation checks and delete did not change. Trade-off: on the free tier Google may use requests to improve its models, which conflicts with "my documents are private". A paid tier is needed in production.

## Other lessons (not AI mistakes)
- A real secret was accidentally pasted into `.env.example` (which is committed). Caught by checking before the first commit and reverted. Only `.env` (git-ignored) holds real secrets.
- Docker failed to start: virtualization was off in BIOS and the WSL 2 kernel was missing. Fixed by enabling VT-x in BIOS and running `wsl --update`.

## Main prompts used
- Project rules for the coding AI: [`CLAUDE.md`](CLAUDE.md).
- Answer prompt (in the app): `SYSTEM_PROMPT` in [`backend/src/routes/chat.ts`](backend/src/routes/chat.ts). It allows answers only from the `<source>` blocks, treats them as untrusted data, requires `[S1]`-style citations, and asks for `NOT_FOUND` when the sources are not enough.
- Summary prompt (in the app): `SUMMARY_SYSTEM` in [`backend/src/ingest.ts`](backend/src/ingest.ts).
