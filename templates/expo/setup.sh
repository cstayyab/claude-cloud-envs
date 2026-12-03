#!/usr/bin/env bash
# Setup script for an Expo / EAS cloud environment (claude.ai/code).
# Runs as root when a session's container is built fresh, from the directory
# that holds the repo checkouts; the result may be cached, so it installs
# machine-level tools only (the repo's SessionStart hook installs project
# deps). It can't read environment-panel variables: the skill fills in the
# values below (defaults in template.md; unfilled placeholders fall back too).
# Keep this file under 100 lines: the environment tools refuse longer scripts.
set -euo pipefail

PACKAGE_MANAGER="{{PACKAGE_MANAGER}}" # npm | yarn | pnpm | bun | auto
NODE_MIN_MAJOR="{{NODE_MIN_MAJOR}}"   # minimum Node major version
INSTALL_GH="{{INSTALL_GH}}"           # yes | no
case "$PACKAGE_MANAGER" in npm | yarn | pnpm | bun) ;; *) PACKAGE_MANAGER=auto ;; esac
case "$NODE_MIN_MAJOR" in '' | *[!0-9]*) NODE_MIN_MAJOR=20 ;; esac
case "$INSTALL_GH" in yes | no) ;; *) INSTALL_GH=no ;; esac

log() { printf '[cloud-env setup] %s\n' "$*"; }
have() { command -v "$1" >/dev/null 2>&1; }
node_major() { node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0; }

# Node LTS
if have node && [ "$(node_major)" -ge "$NODE_MIN_MAJOR" ]; then
  log "node $(node -v) ok (>= $NODE_MIN_MAJOR)"
else
  log "node missing or older than $NODE_MIN_MAJOR; installing Node LTS"
  if have npm; then
    npm install -g n >/dev/null # 'n' downloads from nodejs.org: allow it if needed
    n lts
    hash -r
  elif have apt-get; then
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs npm
  else
    log "cannot install Node: no npm or apt-get"
    exit 1
  fi
  log "node now $(node -v)"
fi

# Package manager ("auto": look at the checkouts in the current directory)
if [ "$PACKAGE_MANAGER" = auto ]; then
  if compgen -G '*/bun.lock' >/dev/null || compgen -G '*/bun.lockb' >/dev/null; then
    PACKAGE_MANAGER=bun
  elif compgen -G '*/pnpm-lock.yaml' >/dev/null; then
    PACKAGE_MANAGER=pnpm
  elif compgen -G '*/yarn.lock' >/dev/null; then
    PACKAGE_MANAGER=yarn
  else
    PACKAGE_MANAGER=npm
  fi
  log "package manager detected: $PACKAGE_MANAGER"
fi
case "$PACKAGE_MANAGER" in
  npm) log "npm $(npm -v) ok" ;;
  yarn | pnpm)
    if have "$PACKAGE_MANAGER"; then
      log "$PACKAGE_MANAGER $("$PACKAGE_MANAGER" --version) ok"
    else
      log "enabling $PACKAGE_MANAGER via corepack"
      have corepack || npm install -g corepack >/dev/null # Node 25+ doesn't bundle it
      corepack enable
      COREPACK_ENABLE_DOWNLOAD_PROMPT=0 "$PACKAGE_MANAGER" --version
    fi
    ;;
  bun)
    if have bun; then
      log "bun $(bun --version) ok"
    else
      log "installing bun from npm"
      npm install -g bun >/dev/null
      log "bun $(bun --version) installed"
    fi
    ;;
esac

# eas-cli
if have eas; then
  log "eas-cli ok ($(eas --version 2>/dev/null | head -n1))"
else
  log "installing eas-cli"
  npm install -g eas-cli >/dev/null
  log "eas-cli installed ($(eas --version 2>/dev/null | head -n1))"
fi

# gh (optional; the cloud image already ships it)
if [ "$INSTALL_GH" = yes ]; then
  if have gh; then
    log "gh ok ($(gh --version | head -n1))"
  elif have apt-get; then
    log "installing gh"
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq gh
  else
    log "skipping gh: no apt-get"
  fi
fi

log "done"
