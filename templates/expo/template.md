---
name: expo
description: Expo / React Native app with EAS (build, update, submit) from a cloud session
env-name: {{APP_SLUG}}
defaults: PACKAGE_MANAGER=auto NODE_MIN_MAJOR=20 INSTALL_GH=no
---

# Expo template

A cloud environment for an Expo app that uses EAS. Claude can edit code, run
checks and start EAS jobs on Expo's servers. It can't run the app.

## Variables

| Variable | Used in | How the skill fills it |
|---|---|---|
| `APP_SLUG` | environment name | `expo.slug` in app.json / app config, else package.json `name` |
| `EAS_PROJECT_ID` | env.example | `expo.extra.eas.projectId`; if missing, the renderer drops that line (`droppedEnv`): tell the user `eas init` links the project |
| `PACKAGE_MANAGER` | setup.sh | lockfile: bun.lock(b) → bun, pnpm-lock.yaml → pnpm, yarn.lock → yarn, package-lock.json → npm. default `auto`: setup.sh detects it from the checkouts |
| `NODE_MIN_MAJOR` | setup.sh | package.json `engines.node`; default 20 (front matter `defaults`) |
| `INSTALL_GH` | setup.sh | ask only if the user mentions GitHub CLI; default `no` (the cloud image already has gh) |

Run `scripts/detect-project.mjs` in the project to get these. Ask the user
only for what it can't find. `EXPO_TOKEN` is a secret: leave the placeholder
unless the user gives a value in chat.

## What works in the cloud

- Install dependencies, `npx tsc --noEmit`, `npx expo lint` / eslint, unit
  tests (jest, `jest-expo`), `npx expo install --check` / `--fix`,
  `npx expo-doctor`, `npx expo export` (web or native bundles), `npx expo
  prebuild` (generates native folders; it doesn't compile them).
- EAS on Expo's servers, with `EXPO_TOKEN`: `eas build --non-interactive
  --no-wait`, `eas update --auto`, `eas submit --non-interactive`,
  `eas env:*`, `eas build:list`. The build runs on EAS; the session only
  uploads the project and starts it.

## What doesn't

- iOS Simulator, Android emulator, Expo Go, dev clients, `npx expo start`
  for a device to connect to (no tunnel host is allowed, and nothing can
  reach the container), and anything with a GUI.
- `eas build --local` (needs Xcode / Android SDK), interactive `eas login`
  and credential prompts (use `EXPO_TOKEN` and `--non-interactive`).
- Anything that needs Apple or Google sign-in in a browser.

## Manual steps

1. Create an Expo access token (expo.dev → Account settings → Access tokens;
   a robot user is best). Either:
   - put it in the environment as `EXPO_TOKEN` (anyone who uses the
     environment can read it), or
   - safer: save it as a network secret for `api.expo.dev` (header
     `Authorization`, prefix `Bearer`) and set `EXPO_TOKEN` to a dummy value
     such as `proxy-injected` so eas-cli runs; the proxy replaces it.
     eas-cli sends the token as `Authorization: Bearer <token>`.
2. Make sure the app is linked to an EAS project (`extra.eas.projectId` in app
   config); run `eas init` once locally if it isn't.
3. Credentials for `eas build` / `eas submit` should already be on EAS
   (managed credentials); the cloud session can't answer credential prompts.
4. Optional: install the SessionStart hook (the skill asks) so each cloud
   session installs dependencies before Claude starts working.
