---
name: pull-and-start
description: Pull the latest Mars Bank from GitHub and start the dev server on its pinned port 3021. Use when a human types /pull-and-start or asks to pull the latest and start the app.
disable-model-invocation: true
---

# Pull and start Mars Bank

Run outside sandbox from repo root:
1. **Pull & start:** Run `bash scripts/pull-and-start.sh` (or `--latest-pr` / `--pr <number>` when asked to check out a PR; `--latest-pr` skips `demo-example` PRs and falls back to `main` if none are open; add `--no-restart` only when asked to keep the running server). The script enforces a clean working tree, aborts if a non-Node process holds port `3021` (ask the user before stopping it), pulls `origin` (`bkarciauskas/marsbank`) fast-forward only, runs `npm ci` only when dependencies change, starts `scripts/start.sh` detached on `3021`, and waits for `http://localhost:3021/login` to return HTTP `200`.
2. **Open:** Navigate Cursor Browser (`cursor-ide-browser`) to `http://localhost:3021` (`position: "active"`, reuse existing Mars Bank tab if open; never use the `Network:` LAN URL).
3. **Report:** `Branch`, `HEAD`, `Install`, and `Local` + `Network` URLs from the script output.
