#!/usr/bin/env node
// Render a cloud-env template into the four environment fields.
//
//   node render.mjs <template-dir> [KEY=VALUE ...]
//
// Prints JSON: { template, name, network: { level, allowPackageManagers,
// hosts }, env, setupScript, hasSessionStart, unresolved }.
// `unresolved` lists {{KEY}} placeholders that got no value. Values come only
// from the command line; nothing is read from the environment.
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

const setup = read("setup.sh");
const out = {
  template: basename(tdir),
  name: fill(front["env-name"] ?? basename(tdir)),
  network,
  env: fill(read("env.example") ?? ""),
  setupScript: setup === null ? "" : fill(setup),
  hasSessionStart: existsSync(join(tdir, "session-start.sh")),
  unresolved: [],
};
// setup.sh placeholders are optional (the script has defaults); report the
// rest so the skill knows what to ask for.
const optional = new Set(
  (front["optional-vars"] ?? "").split(/[,\s]+/).filter(Boolean),
);
out.unresolved = [...unresolved].filter((k) => !optional.has(k)).sort();
out.defaulted = [...unresolved].filter((k) => optional.has(k)).sort();
console.log(JSON.stringify(out, null, 2));
