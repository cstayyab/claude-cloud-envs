#!/usr/bin/env bash
# SessionStart hook for an Expo project in Claude Code cloud sessions.
#
# The cloud-env skill copies this into the project as
# .claude/hooks/session-start.sh and registers it in .claude/settings.json.
# It lives in the project because cloud sessions don't have the plugin.
#
# It installs the project's dependencies from the lockfile and runs
# `expo install --check`. It does nothing outside a remote session, and it is
# safe to run more than once: it skips the install when the lockfile hasn't
# changed since the last successful install.
set -euo pipefail

if [ "${CLAUDE_CODE_REMOTE:-}" != "true" ]; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-$(pwd)}"

log() { printf '[session-start] %s\n' "$*" >&2; }

if [ ! -f package.json ]; then
  log "no package.json; nothing to do"
  exit 0
fi

export CI=1 # non-interactive installs and Expo CLI
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

if [ -f bun.lock ] || [ -f bun.lockb ]; then
  pm=bun
  lock=$([ -f bun.lock ] && echo bun.lock || echo bun.lockb)
  install=(bun install --frozen-lockfile)
elif [ -f pnpm-lock.yaml ]; then
  pm=pnpm lock=pnpm-lock.yaml
  install=(pnpm install --frozen-lockfile)
elif [ -f yarn.lock ]; then
  pm=yarn lock=yarn.lock
  if [ -f .yarnrc.yml ]; then
    install=(yarn install --immutable) # Yarn Berry
  else
    install=(yarn install --frozen-lockfile) # Yarn classic
  fi
elif [ -f package-lock.json ]; then
  pm=npm lock=package-lock.json
  install=(npm ci --no-audit --no-fund)
else
  pm=npm lock=package.json
  install=(npm install --no-audit --no-fund)
fi

if ! command -v "$pm" >/dev/null 2>&1; then
  if [ "$pm" = yarn ] || [ "$pm" = pnpm ]; then
    corepack enable >/dev/null 2>&1 || true
  fi
fi

stamp=node_modules/.cloud-env-install-stamp
want=$(cksum "$lock" package.json | cksum | cut -d' ' -f1)

if [ -d node_modules ] && [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$want" ]; then
  log "dependencies up to date ($lock unchanged)"
else
  log "installing dependencies with: ${install[*]}"
  "${install[@]}" >&2
  printf '%s\n' "$want" >"$stamp"
fi

# Report SDK version mismatches without failing the session. The check calls
# api.expo.dev, so it fails if that host isn't allowed.
if [ -d node_modules/expo ]; then
  if ! check=$(npx --no-install expo install --check 2>&1); then
    if printf '%s' "$check" | grep -q 'Network Error\|ENOTFOUND\|ECONNREFUSED\|Forbidden'; then
      log "expo install --check couldn't reach Expo's API (is api.expo.dev allowed?)"
    else
      printf '%s\n' "$check" >&2
      log "expo install --check found mismatched packages (above); run 'npx expo install --fix'"
    fi
  fi
fi

exit 0
