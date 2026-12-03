#!/usr/bin/env node
// Copy a template's session-start.sh into a project and register it as a
// SessionStart hook in the project's .claude/settings.json.
//
//   node install-hook.mjs <template-dir> [project-dir]
//
// Idempotent: re-running overwrites the hook file and does not add a second
// settings entry. Other settings and hooks are kept.
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync, chmodSync } from "node:fs";
import { join, resolve } from "node:path";

const [tdir, pdir = "."] = process.argv.slice(2);
if (!tdir) {
  console.error("usage: install-hook.mjs <template-dir> [project-dir]");
  process.exit(2);
}
const src = join(resolve(tdir), "session-start.sh");
if (!existsSync(src)) {
  console.error(`template has no session-start.sh: ${src}`);
  process.exit(1);
}
const project = resolve(pdir);
const hooksDir = join(project, ".claude", "hooks");
const dest = join(hooksDir, "session-start.sh");
mkdirSync(hooksDir, { recursive: true });
copyFileSync(src, dest);
chmodSync(dest, 0o755);

const settingsPath = join(project, ".claude", "settings.json");
const settings = existsSync(settingsPath) ? JSON.parse(readFileSync(settingsPath, "utf8")) : {};
const command = '"$CLAUDE_PROJECT_DIR"/.claude/hooks/session-start.sh';
settings.hooks ??= {};
settings.hooks.SessionStart ??= [];
const already = settings.hooks.SessionStart.some((g) =>
  (g.hooks ?? []).some((h) => h.command === command),
);
if (!already) {
  settings.hooks.SessionStart.push({
    matcher: "startup|resume",
    hooks: [{ type: "command", command, timeout: 600 }],
  });
}
writeFileSync(settingsPath, JSON.stringify(settings, null, 2) + "\n");
console.log(
  JSON.stringify({ copied: dest, settings: settingsPath, addedHookEntry: !already }, null, 2),
);
