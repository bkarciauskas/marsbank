---
name: pull-and-start
description: Pull the latest Mars Bank from GitHub and start the dev server on its pinned port 3021. Use when a human types /pull-and-start or asks to pull the latest and start the app.
disable-model-invocation: true
---

# Pull and start Mars Bank

Run outside sandbox from repo root:
1. **Pull:** `git branch --show-current && git pull`. Only remote is `origin` (`bkarciauskas/marsbank`). Never stash/reset/discard local changes or switch branches unasked. Run `npm install` if `git diff ORIG_HEAD HEAD -- package-lock.json package.json` changed dependencies.
2. **Start:** Pinned demo port is `3021` (do not fall back to `3000`). If `lsof -nP -iTCP:3021 -sTCP:LISTEN` shows a non-Node process, ask before running `PORT=3021 sh scripts/start.sh` in the background. Confirm `http://localhost:3021/login` returns HTTP `200`.
3. **Open:** Navigate Cursor Browser (`cursor-ide-browser`) to `http://localhost:3021` (`position: "active"`, reuse existing Mars Bank tab if open; never use the `Network:` LAN URL).
4. **Report:** Current `HEAD` (`git log -1 --oneline`), whether `npm install` ran, and the `localhost:3021` + `Network:` URLs.
