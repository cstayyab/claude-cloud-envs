#!/usr/bin/env node
// Compare a stored environment with a rendered template.
//
//   node compare.mjs <current.json> <desired.json>
//
// current.json: the get_environment result (or {} when it doesn't exist).
// desired.json: the render.mjs output.
// Prints a readable diff and exits 0 when they match, 1 when they differ.
// Variable values are never compared: get_environment returns names only.
import { readFileSync } from "node:fs";

const [a, b] = process.argv.slice(2);
if (!a || !b) {
  console.error("usage: compare.mjs <current.json> <desired.json>");
  process.exit(2);
}
const cur = JSON.parse(readFileSync(a, "utf8"));
const want = JSON.parse(readFileSync(b, "utf8"));

const envNames = (text) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => l.replace(/^export\s+/, "").split("=")[0].trim())
    .filter(Boolean);

const lines = [];
let differs = false;
const note = (same, label, detail) => {
  if (!same) differs = true;
  lines.push(`${same ? "  same   " : "  CHANGE "} ${label}${detail ? `: ${detail}` : ""}`);
};

const exists = Boolean(cur.environment_id);
if (!exists) lines.push(`(no environment named "${want.name}" yet: everything below is new)`);

note(cur.name === want.name, "name", cur.name === want.name ? want.name : `${cur.name ?? "-"} -> ${want.name}`);

const net = cur.network ?? {};
const wantType = want.network.level === "full" ? "unrestricted" : want.network.level === "none" ? "none" : "limited";
note(net.type === wantType, "network access", `${net.type ?? "-"} -> ${wantType}`);
note(
  net.allow_package_managers === want.network.allowPackageManagers,
  "allow package managers",
  `${net.allow_package_managers ?? "-"} -> ${want.network.allowPackageManagers}`,
);
const have = new Set(net.allowed_hosts ?? []);
const need = new Set(want.network.hosts);
const add = [...need].filter((h) => !have.has(h));
const extra = [...have].filter((h) => !need.has(h));
note(add.length === 0, "hosts to add", add.join(", ") || "none");
// Hosts on the environment but not in the template are reported, not removed.
lines.push(`  info     hosts only on the environment (kept): ${extra.join(", ") || "none"}`);

const haveVars = new Set(cur.environment_variable_names ?? []);
const wantVars = envNames(want.env);
const newVars = wantVars.filter((v) => !haveVars.has(v));
note(newVars.length === 0, "variables to add", newVars.join(", ") || "none");
lines.push(`  info     variables already set (values not visible, will be overwritten only if you say so): ${wantVars.filter((v) => haveVars.has(v)).join(", ") || "none"}`);

if (typeof cur.setup_script === "string") {
  const same = cur.setup_script.trim() === want.setupScript.trim();
  note(same, "setup script", same ? "identical" : "differs (full text will be replaced)");
} else {
  note(!exists, "setup script", exists ? "not readable for this environment; can't compare" : "new");
}

console.log(lines.join("\n"));
process.exit(differs ? 1 : 0);
