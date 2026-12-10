# AI notes

How I used AI while building this, and where it was wrong.
Tool: Claude Code (Claude Opus 5.5). I wrote the code myself; the AI explained each step and checked my work.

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

## Other lessons (not AI mistakes)
- A real secret was accidentally pasted into `.env.example` (which is committed). Caught by checking before the first commit and reverted. Only `.env` (git-ignored) holds real secrets.
- Docker failed to start: virtualization was off in BIOS and the WSL 2 kernel was missing. Fixed by enabling VT-x in BIOS and running `wsl --update`.

## Main prompts used
<!-- Fill in as we go -->