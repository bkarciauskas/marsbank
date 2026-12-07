#!/usr/bin/env bash
# Deterministically check out and pull Mars Bank (newest open non-demo-example
# PR by default, falling back to main), install deps only if needed, restart
# the dev server detached on its pinned port (3021), and wait until /login
# returns HTTP 200.
#
# Usage:
#   bash scripts/pull-and-start.sh
#   bash scripts/pull-and-start.sh --main
#   bash scripts/pull-and-start.sh --current
#   bash scripts/pull-and-start.sh --pr 78
#   bash scripts/pull-and-start.sh --no-restart
set -euo pipefail

main() {
  local ROOT PORT LOG_FILE MODE PR_NUM NO_RESTART
  ROOT="$(git rev-parse --show-toplevel)"
  cd "$ROOT"

  PORT="${PORT:-3021}"
  LOG_FILE="${TMPDIR:-/tmp}/marsbank-${PORT}.log"
  MODE="latest-pr"
  PR_NUM=""
  NO_RESTART="false"

  usage() {
    cat <<'EOF'
Usage: bash scripts/pull-and-start.sh [options]

Options:
  --latest-pr    Check out the newest open non-demo-example PR via gh, or fall back to main (default)
  --pr <number>  Check out a specific PR number via gh before starting
  --main         Switch to main and pull origin/main fast-forward only
  --current      Pull the current branch fast-forward only without switching branches
  --no-restart   Keep an already-healthy server running if lockfile and next.config.ts are unchanged
  -h, --help     Show this help
EOF
  }

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --latest-pr)
        MODE="latest-pr"
        shift
        ;;
      --pr)
        [[ $# -ge 2 ]] || { echo "Missing PR number after --pr" >&2; exit 2; }
        MODE="pr"
        PR_NUM="$2"
        shift 2
        ;;
      --main)
        MODE="main"
        shift
        ;;
      --current|pull)
        MODE="current"
        shift
        ;;
      --no-restart)
        NO_RESTART="true"
        shift
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        echo "Unknown argument: $1" >&2
        usage >&2
        exit 2
        ;;
    esac
  done

  if [[ -n "$(git status --porcelain)" ]]; then
    echo "Working tree has uncommitted changes; aborting without modifying local files." >&2
    git status --short >&2
    exit 1
  fi

  check_port_owner() {
    local non_node
    non_node="$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | awk 'NR>1 && $1 != "node" {print $1 " (pid " $2 ")"}' || true)"
    if [[ -n "$non_node" ]]; then
      echo "Non-Node process is listening on port ${PORT}: ${non_node}" >&2
      exit 1
    fi
  }

  stop_node_listener() {
    local pids leftover
    pids="$(lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"
    if [[ -z "$pids" ]]; then
      return 0
    fi

    # shellcheck disable=SC2086
    kill ${pids} 2>/dev/null || true
    for _ in $(seq 1 20); do
      if ! lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
        return 0
      fi
      sleep 0.1
    done

    leftover="$(lsof -nP -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)"
    if [[ -n "$leftover" ]]; then
      # shellcheck disable=SC2086
      kill -9 ${leftover} 2>/dev/null || true
      sleep 0.2
    fi
  }

  deps_changed() {
    local before="$1"
    local after="$2"
    if [[ ! -x "node_modules/.bin/next" ]]; then
      return 0
    fi
    if [[ "$before" == "$after" ]]; then
      return 1
    fi
    if ! git diff --quiet "$before" "$after" -- package-lock.json; then
      return 0
    fi
    if ! git diff --quiet "$before" "$after" -- package.json; then
      if ! node -e '
        const { execFileSync } = require("node:child_process");
        const pick = (ref) => {
          const pkg = JSON.parse(execFileSync("git", ["show", `${ref}:package.json`], { encoding: "utf8" }));
          return JSON.stringify({
            dependencies: pkg.dependencies ?? {},
            devDependencies: pkg.devDependencies ?? {},
            optionalDependencies: pkg.optionalDependencies ?? {},
          });
        };
        process.exit(pick(process.argv[1]) === pick(process.argv[2]) ? 0 : 1);
      ' "$before" "$after"; then
        return 0
      fi
    fi
    return 1
  }

  check_port_owner

  local BEFORE AFTER BRANCH RAN_INSTALL RESTARTED SERVER_PID READY LAN_IP NETWORK_URL
  BEFORE="$(git rev-parse HEAD)"

  case "$MODE" in
    latest-pr)
      PR_NUM="$(gh pr list --state open --limit 50 --json number,labels -q '[.[] | select((.labels | map(.name) | index("demo-example")) == null)][0].number // empty')"
      if [[ -z "$PR_NUM" ]]; then
        echo "No non-demo-example open PRs found; falling back to main."
        git checkout main
        git pull --ff-only origin main
      else
        gh pr checkout "$PR_NUM"
      fi
      ;;
    pr)
      gh pr checkout "$PR_NUM"
      ;;
    main)
      git checkout main
      git pull --ff-only origin main
      ;;
    current)
      BRANCH="$(git branch --show-current)"
      if [[ -z "$BRANCH" ]]; then
        echo "Detached HEAD; switch to a branch or pass --main / --pr / --latest-pr." >&2
        exit 1
      fi
      git pull --ff-only origin "$BRANCH"
      ;;
  esac

  AFTER="$(git rev-parse HEAD)"

  RAN_INSTALL="no"
  if deps_changed "$BEFORE" "$AFTER"; then
    npm ci --no-audit --no-fund
    RAN_INSTALL="yes"
  fi

  RESTARTED="yes"
  SERVER_PID=""
  if [[ "$NO_RESTART" == "true" ]] && [[ "$RAN_INSTALL" == "no" ]]; then
    if git diff --quiet "$BEFORE" "$AFTER" -- next.config.ts 2>/dev/null; then
      if [[ "$(curl -s -o /dev/null --max-time 2 -w '%{http_code}' "http://localhost:${PORT}/login" || true)" == "200" ]]; then
        RESTARTED="no"
      fi
    fi
  fi

  if [[ "$RESTARTED" == "yes" ]]; then
    check_port_owner
    stop_node_listener

    : >"$LOG_FILE"
    SERVER_PID="$(node -e '
      const { openSync } = require("node:fs");
      const { spawn } = require("node:child_process");
      const out = openSync(process.argv[1], "a");
      const child = spawn("bash", ["scripts/start.sh"], {
        detached: true,
        stdio: ["ignore", out, out],
        env: { ...process.env, PORT: process.argv[2] },
      });
      child.unref();
      process.stdout.write(String(child.pid));
    ' "$LOG_FILE" "$PORT")"

    READY="false"
    for _ in $(seq 1 120); do
      if [[ "$(curl -s -o /dev/null --max-time 2 -w '%{http_code}' "http://localhost:${PORT}/login" || true)" == "200" ]]; then
        READY="true"
        break
      fi
      if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        echo "Mars Bank failed to start. Log (${LOG_FILE}):" >&2
        cat "$LOG_FILE" >&2
        exit 1
      fi
      sleep 0.25
    done

    if [[ "$READY" != "true" ]]; then
      echo "Timed out waiting for http://localhost:${PORT}/login to return 200. Log (${LOG_FILE}):" >&2
      cat "$LOG_FILE" >&2
      exit 1
    fi
  fi

  LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  NETWORK_URL="$(awk '/- Network:/ {print $3; exit}' "$LOG_FILE" 2>/dev/null || true)"
  if [[ -z "$NETWORK_URL" && -n "$LAN_IP" ]]; then
    NETWORK_URL="http://${LAN_IP}:${PORT}"
  fi

  echo "Branch:   $(git branch --show-current)"
  echo "HEAD:     $(git log -1 --oneline)"
  echo "Install:  ${RAN_INSTALL}"
  echo "Restart:  ${RESTARTED}"
  echo "Local:    http://localhost:${PORT}"
  if [[ -n "$NETWORK_URL" ]]; then
    echo "Network:  ${NETWORK_URL}"
  fi
  if [[ -n "$SERVER_PID" ]]; then
    echo "Log:      ${LOG_FILE} (pid ${SERVER_PID})"
  fi
}

main "$@"
