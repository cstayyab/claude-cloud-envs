#!/usr/bin/env node
// Render a cloud-env template into the four environment fields.
//
//   node render.mjs <template-dir> [KEY=VALUE ...]
//
// Prints JSON: { template, name, network: { level, allowPackageManagers,
// hosts }, env, setupScript, hasSessionStart, unresolved, defaulted,
// droppedEnv }.
// `unresolved` lists {{KEY}} placeholders that got no value (ask for these).
// `defaulted` lists variables filled from the front matter's `defaults`.
// `droppedEnv` lists env.example variables left out for lack of a value.
// Values come only from the command line; nothing is read from the
// environment.
import { readFileSync, existsSync } from "node:fs";
import { join, basename, resolve } from "node:path";

const [dir, ...pairs] = process.argv.slice(2);
if (!dir) {
  console.error("usage: render.mjs <template-dir> [KEY=VALUE ...]");
  process.exit(2);
}
const tdir = resolve(dir);
const read = (f) => (existsSync(join(tdir, f)) ? readFileSync(join(tdir, f), "utf8") : null);

const vars = {};
for (const p of pairs) {
  const i = p.indexOf("=");
  if (i < 1) {
    console.error(`bad KEY=VALUE: ${p}`);
    process.exit(2);
  }
  vars[p.slice(0, i)] = p.slice(i + 1);
}

const unresolved = new Set();
const fill = (text) =>
  text.replace(/\{\{([A-Z0-9_]+)\}\}/g, (m, k) => {
    if (k in vars) return vars[k];
    unresolved.add(k);
    return m;
  });

// template.md front matter: simple "key: value" lines between --- markers.
const md = read("template.md");
if (md === null) {
  console.error(`no template.md in ${tdir}`);
  process.exit(1);
}
const front = {};
const fm = md.match(/^---\n([\s\S]*?)\n---/);
if (fm) {
  for (const line of fm[1].split("\n")) {
    const m = line.match(/^([a-z-]+):\s*(.*)$/);
    if (m) front[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

// Front matter "defaults: KEY=VALUE KEY=VALUE" fills optional variables the
// caller didn't pass.
const defaulted = [];
for (const pair of (front.defaults ?? "").split(/\s+/).filter(Boolean)) {
  const i = pair.indexOf("=");
  const k = pair.slice(0, i);
  if (i > 0 && !(k in vars)) {
    vars[k] = pair.slice(i + 1);
    defaulted.push(k);
  }
}

// network.txt: "level: X", "package-managers: yes|no", then one host per line.
const network = { level: "custom", allowPackageManagers: true, hosts: [] };
for (const raw of (read("network.txt") ?? "").split("\n")) {
  const line = raw.replace(/#.*/, "").trim();
  if (!line) continue;
  let m;
  if ((m = line.match(/^level:\s*(\S+)$/i))) network.level = m[1].toLowerCase();
  else if ((m = line.match(/^package-managers:\s*(\S+)$/i)))
    network.allowPackageManagers = /^(yes|true|on)$/i.test(m[1]);
  else network.hosts.push(fill(line).toLowerCase());
}

// env.example: a variable whose value still has an unfilled placeholder is
// left out (with the comment block right above it) and listed in droppedEnv,
// instead of blocking the render.
const droppedEnv = [];
function renderEnv(text) {
  const out = [];
  let comments = [];
  for (const line of text.split("\n")) {
    if (/^\s*#/.test(line)) {
      comments.push(line);
      continue;
    }
    const missing = [...line.matchAll(/\{\{([A-Z0-9_]+)\}\}/g)].filter((m) => !(m[1] in vars));
    if (line.trim() && missing.length) {
      droppedEnv.push(line.split("=")[0].trim());
      comments = [];
      continue;
    }
    out.push(...comments, fill(line));
    comments = [];
  }
  out.push(...comments);
  return out.join("\n");
}

const setup = read("setup.sh");
const out = {
  template: basename(tdir),
  name: fill(front["env-name"] ?? basename(tdir)),
  network,
  env: renderEnv(read("env.example") ?? ""),
  setupScript: setup === null ? "" : fill(setup),
  hasSessionStart: existsSync(join(tdir, "session-start.sh")),
  unresolved: [],
  defaulted: defaulted.sort(),
  droppedEnv,
};
out.unresolved = [...unresolved].sort();
// Limits the environment tools enforce on the setup script.
out.warnings = [];
const scriptLines = out.setupScript.replace(/\n$/, "").split("\n");
if (scriptLines.length > 100)
  out.warnings.push(`setup script has ${scriptLines.length} lines; the tools accept at most 100`);
if (scriptLines.some((l) => Buffer.byteLength(l) > 200))
  out.warnings.push("setup script has a line over 200 bytes; the tools refuse it");
if (/\r/.test(out.setupScript)) out.warnings.push("setup script has carriage returns; use Unix newlines");
console.log(JSON.stringify(out, null, 2));
