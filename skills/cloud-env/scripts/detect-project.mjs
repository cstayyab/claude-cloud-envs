#!/usr/bin/env node
// Infer template variables from a project directory (default: cwd).
//
//   node detect-project.mjs [project-dir]
//
// Prints JSON with whatever it could find: PACKAGE_MANAGER (from the
// lockfile), and for Expo projects APP_NAME, APP_SLUG, EAS_PROJECT_ID,
// EXPO_OWNER and NODE_MIN_MAJOR. Reads app.json directly; for app.config.*
// it asks `expo config` (needs node_modules) and otherwise falls back to a
// best-effort text scan.
import { readFileSync, existsSync } from "node:fs";
import { join, resolve, basename } from "node:path";
import { execFileSync } from "node:child_process";

const root = resolve(process.argv[2] ?? ".");
const has = (f) => existsSync(join(root, f));
const readJson = (f) => {
  try {
    return JSON.parse(readFileSync(join(root, f), "utf8"));
  } catch {
    return null;
  }
};

const out = { projectDir: root, source: {} };

// Package manager from the lockfile, then package.json "packageManager".
const pkg = readJson("package.json");
const locks = [
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
  ["package-lock.json", "npm"],
];
const lock = locks.find(([f]) => has(f));
if (lock) {
  out.PACKAGE_MANAGER = lock[1];
  out.source.PACKAGE_MANAGER = lock[0];
} else if (pkg?.packageManager) {
  out.PACKAGE_MANAGER = pkg.packageManager.split("@")[0];
  out.source.PACKAGE_MANAGER = "package.json packageManager";
}

// Node minimum from package.json engines.node, e.g. ">=20.19".
const eng = pkg?.engines?.node?.match(/(\d+)/);
if (eng) {
  out.NODE_MIN_MAJOR = eng[1];
  out.source.NODE_MIN_MAJOR = "package.json engines.node";
}

// Expo config.
let expo = null;
let expoSource = null;
const appJson = readJson("app.json");
if (appJson) {
  expo = appJson.expo ?? appJson;
  expoSource = "app.json";
}
const dyn = ["app.config.ts", "app.config.js", "app.config.mjs", "app.config.cjs"].find(has);
if (dyn) {
  try {
    const txt = execFileSync("npx", ["--no-install", "expo", "config", "--json", "--type", "public"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, CI: "1", EXPO_NO_TELEMETRY: "1" },
      timeout: 60000,
    });
    expo = JSON.parse(txt);
    expoSource = `${dyn} (expo config)`;
  } catch {
    // No node_modules or the config needs secrets: scan the text instead.
    const src = readFileSync(join(root, dyn), "utf8");
    const grab = (re) => src.match(re)?.[1];
    expo = {
      ...(expo ?? {}),
      name: grab(/\bname:\s*["'`]([^"'`]+)["'`]/) ?? expo?.name,
      slug: grab(/\bslug:\s*["'`]([^"'`]+)["'`]/) ?? expo?.slug,
      owner: grab(/\bowner:\s*["'`]([^"'`]+)["'`]/) ?? expo?.owner,
      extra: { eas: { projectId: grab(/\bprojectId:\s*["'`]([0-9a-f-]{36})["'`]/) ?? expo?.extra?.eas?.projectId } },
    };
    expoSource = `${dyn} (text scan, check these)`;
  }
}
if (expo) {
  const set = (k, v) => {
    if (v) {
      out[k] = String(v);
      out.source[k] = expoSource;
    }
  };
  set("APP_NAME", expo.name);
  set("APP_SLUG", expo.slug);
  set("EXPO_OWNER", expo.owner);
  set("EAS_PROJECT_ID", expo.extra?.eas?.projectId);
}
if (!out.APP_SLUG && pkg?.name) {
  out.APP_SLUG = pkg.name.replace(/^@[^/]+\//, "");
  out.source.APP_SLUG = "package.json name";
}
out.REPO_NAME = basename(root);
out.source.REPO_NAME = "directory name";
out.isExpo = Boolean(expo) || Boolean(pkg?.dependencies?.expo);

console.log(JSON.stringify(out, null, 2));
