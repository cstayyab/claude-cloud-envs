# claude-cloud-envs

A personal Claude Code plugin, `cloud-env`, that creates and updates Claude
Code cloud environments (claude.ai/code) from reusable templates. If it can't
reach the environment tools, it prints the fields for you to paste into the
environment dialog.

This repo is both the plugin and its own marketplace (`claude-cloud-envs`).

```
.claude-plugin/plugin.json        plugin manifest (name: cloud-env)
.claude-plugin/marketplace.json   marketplace with one plugin, source "./"
skills/cloud-env/SKILL.md         the skill (short); details in fields.md, tools.md, paste.md
skills/cloud-env/scripts/         detect-project, render, compare, install-hook (Node, no deps)
templates/expo/                   template.md, setup.sh, env.example, network.txt, session-start.sh
```

## Install

On each machine:

```
/plugin marketplace add cstayyab/claude-cloud-envs
/plugin install cloud-env@claude-cloud-envs
```

Or from a shell:

```bash
claude plugin marketplace add cstayyab/claude-cloud-envs
```

```bash
claude plugin install cloud-env@claude-cloud-envs
```

The skill is then available as `/cloud-env:cloud-env`. Claude also picks it up
when you ask for a cloud environment.

**Git auth.** The repo is private, and Claude Code has no git token of its own:
it uses the git credentials the machine already has, with prompts turned off.
Either:

- HTTPS: `gh auth login`, then `gh auth setup-git` (stores a credential
  helper), or
- SSH: a key that loads without a passphrase prompt (ssh-agent), with
  github.com in `known_hosts`.

For `owner/repo` shorthand, Claude Code tries SSH first (`ssh -T git@github.com`)
and falls back to HTTPS. Set `CLAUDE_CODE_PLUGIN_PREFER_HTTPS=1` to skip the
SSH probe. For background auto-update, `GITHUB_TOKEN` alone isn't enough: it
has to go through a credential helper, such as gh's.

**Updating.** Auto-update is off by default for third-party marketplaces like
this one. Turn it on in `/plugin` → Marketplaces, or update by hand:

```bash
claude plugin marketplace update claude-cloud-envs
```

```bash
claude plugin update cloud-env@claude-cloud-envs
```

`plugin.json` pins `version`, so **a change only reaches installed copies when
you bump `version`**. Bump it every time a template or the skill changes.

**Cloud sessions** don't load plugins from your local settings. This matters
because the environment tools only exist in cloud sessions:

- Locally, the skill always runs in paste mode.
- To create or update environments directly, enable the plugin for cloud
  sessions on claude.ai (the docs point to https://claude.ai/customize/plugins).
  Then run the skill from a claude.ai/code session. I haven't tested adding
  this private marketplace there.

Sessions that only *use* an environment don't need the plugin: the
SessionStart hook it installs is committed to your project repo.

## Usage

Run these from inside the project, e.g. an Expo app:

- Create: "make a cloud env for this project from the expo template"
- Update: "update my expo env" or "sync the cloud env for this repo with the
  expo template"
- Paste only: "give me the expo cloud env fields to paste, don't use the
  environment tools"
- List templates: "what cloud env templates do I have?"

The skill:

1. finds templates under the plugin's own install directory
   (`${CLAUDE_PLUGIN_ROOT}/templates`), never the current directory;
2. reads `template.md`, infers variables from the project (`app.json` /
   `app.config.*`, lockfile, `engines.node`), and asks only for the rest;
3. renders the four fields: name, network (level, package managers, domains),
   env vars, setup script;
4. with the environment tools: looks the name up, shows a diff (or the new
   environment), creates or updates it after your approval, then reads it
   back and compares;
5. without them: prints the fields as paste blocks, in dialog order;
6. asks before copying `session-start.sh` into the project as
   `.claude/hooks/session-start.sh` and registering it in
   `.claude/settings.json`;
7. leaves secrets as placeholders unless you give a value in chat, and never
   sends one to the tools without your OK.

## Adding a template

Copy `templates/expo/` to `templates/<name>/` and edit the files. The skill
reads templates at runtime, and nothing is hardcoded per template.

- `template.md`: front matter with `name`, `description`, `env-name` (may use
  `{{VARS}}`) and `defaults: KEY=VALUE ...` for optional variables. In the
  body: a Variables table (how to infer each one), what works in the cloud
  and what doesn't, and manual steps.
- `setup.sh`: bash, `set -euo pipefail`, idempotent. **At most 100 lines of
  at most 200 bytes**, because the environment tools refuse longer scripts
  (`render.mjs` warns). It must not read environment-panel variables: put
  `{{VARS}}` in it and let the skill fill them in.
- `env.example`: `.env` format with a comment on each variable. Secrets as
  `<placeholders>`. A line whose `{{VAR}}` has no value is left out.
- `network.txt`: `level: none|limited|full`, `package-managers: yes|no`,
  then one domain per line.
- `session-start.sh` (optional): exit early unless `CLAUDE_CODE_REMOTE=true`,
  and safe to run more than once.

Then bump `version` in `.claude-plugin/plugin.json`, run
`claude plugin validate .`, commit and push.

## Environment tools

Found in this cloud session, from the `claude-code-remote` MCP server (tool
names `mcp__claude-code-remote__*`). **They exist only in claude.ai/code
cloud sessions.** A local CLI session doesn't have them, so the skill uses
paste mode there.

| Tool | What it does |
|---|---|
| `list_environments(limit?)` | Lists environments: id, name, description, state, kind (`anthropic_cloud`, `bridge`). |
| `get_environment(environment_id?)` | With no id, describes this session's environment. Returns name, scope, network `{type: limited/unrestricted, allow_package_managers, allow_mcp_servers, allowed_hosts}`, `environment_variable_names` (**names only, never values**), `has_setup_script`, network secrets (host/header/name, no value), `editable_by_you`, `other_cloud_environments` (id + name) and `leave_statement`. `setup_script` and `description` come back **only for the current (editable) environment**. For other environments it returns `switch_statement` instead. |
| `create_environment(name, scope, reason, switch_session, allowed_hosts?, allow_package_managers?, allow_mcp_servers?, set_environment_variables?, setup_script?, repositories?, leave_statement?)` | Creates a new environment. `scope` is `personal` or `organization`. Hosts must be exact names: no wildcards, no IPs, at most 20. Up to 20 variables, plain text; names that steer the runtime, proxy, TLS or credentials are refused. Setup script: at most 100 lines × 200 bytes. A name already in use is refused, but only after you approve, so check first. `switch_session: "network_only"` moves this session's network onto it (needs `leave_statement` if `get_environment` returned one); `"none"` only creates it. |
| `update_environment(environment_name, applies_to, reason, add_allowed_hosts?, remove_allowed_hosts?, network_access?, allow_package_managers?, allow_mcp_servers?, set_environment_variables?, unset_environment_variables?, setup_script?, script_change?, new_name?, new_description?)` | **Edits only the environment this session runs in.** Hosts: **merged** (add/remove lists). Variables: **merged per key** (`set` overwrites the named keys, `unset` removes them, other keys are untouched). Setup script: **replaced** whole (`script_change` must say adds/replaces/removes). `network_access`: `limited` or `unrestricted`. |
| `switch_environment(environment_id, switch_statement, mode: "network_only")` | Moves this session onto another environment, so it becomes editable. Refused for unrestricted or wildcard-host environments. |
| `request_credential(host, ...)` | Saves a network secret (e.g. an Expo token for `api.expo.dev`) through a secure form. The value never passes through chat. |

Every create, update and switch shows you an approval card, in every
permission mode. **There is no tool to delete or archive an environment.**
`create_environment` sets the description to "Created by Claude: <reason>".
`update_environment(new_description=...)` can replace it once the session is
on that environment. I did that for both test environments.

### What I ran

1. `create_environment("claude-cloud-envs-test", hosts [example.com], var
   CLOUD_ENV_TEST=one, script "echo ... v1", switch_session network_only)`:
   created `env_018cs5nAShiu6ecPqC15atHL`.
2. `get_environment()`: read back hosts `[example.com]`, vars
   `[CLOUD_ENV_TEST]`, script v1. Matched.
3. `update_environment(add_allowed_hosts [example.org], set
   {CLOUD_ENV_TEST: two, CLOUD_ENV_TEST_2: added}, script v2)`.
4. `get_environment()`: hosts `[example.com, example.org]` (merged), vars
   `[CLOUD_ENV_TEST, CLOUD_ENV_TEST_2]` (merged), script v2 (replaced).
5. `get_environment(<id>)` from another environment: `editable_by_you:
   false`, "update_environment only edits the environment this session is
   running in", no script, no description.

The cleanup step couldn't run, because no tool deletes environments. Delete
**claude-cloud-envs-test** and **claude-cloud-envs-expo-test** yourself in
claude.ai/code (environment menu → the environment → Edit/Delete).

## Platform notes

Checked against the docs on 2026-12-03. ⚠ marks where the docs differ from
what was assumed when this plugin was planned.

- **plugin.json** lives in `.claude-plugin/`. Only `name` is required.
  `version`, `description` and `author` (`name`, optional `email`/`url`) are
  optional; validate warns when they're missing. Everything else (`skills/`
  etc.) goes at the plugin root. Names starting with `claude-`, `anthropic-`
  or `cc-plugin-` fail validation, which is why the plugin is `cloud-env`.
  Source: https://code.claude.com/docs/en/plugins-reference
- **marketplace.json** lives in `.claude-plugin/` and needs `name`,
  `owner.name` and `plugins[]`. Each entry needs `name` and `source`. A
  relative source must start with `./`; a plugin at the marketplace root uses
  `"source": "./"`, and `claude plugin validate .` accepts that here. Don't
  set `version` in both plugin.json and the entry. Source:
  https://code.claude.com/docs/en/plugin-marketplaces
- **Skill discovery and namespacing.** `skills/<name>/SKILL.md` is found
  automatically, and skills are namespaced `<plugin>:<skill>`. Verified: the
  installed skill is listed as `cloud-env:cloud-env`. Source:
  https://code.claude.com/docs/en/plugins-reference ,
  https://code.claude.com/docs/en/skills
- **Finding plugin files from a skill.** `${CLAUDE_PLUGIN_ROOT}` is
  substituted anywhere in skill Markdown. Verified: the loaded skill read
  `Plugin root: /root/.claude/plugins/cache/claude-cloud-envs/cloud-env/0.1.0`.
  ⚠ It is **not** set as a variable for Bash commands Claude runs, so
  SKILL.md tells Claude to write the expanded path into commands.
  `${CLAUDE_SKILL_DIR}` (the skill's own folder) also exists. Source:
  https://code.claude.com/docs/en/plugins-reference ,
  https://code.claude.com/docs/en/skills
- ⚠ **A local-path marketplace** (`claude plugin marketplace add ./`) reads
  the plugin straight from that folder (`Read from: /home/user/claude-cloud-envs`),
  so `${CLAUDE_PLUGIN_ROOT}` points at the checkout. A GitHub marketplace
  copies the plugin into `~/.claude/plugins/cache/...`.
- **Commands**: `claude plugin validate <dir>`, `claude plugin marketplace
  add|update|remove`, `claude plugin install|update|uninstall|list`. In a
  session, `/plugin install` opens a details panel rather than installing
  straight away. Source: https://code.claude.com/docs/en/discover-plugins
- **Private repos and updates**: covered under Install. Auto-update is off
  for third-party marketplaces, and a pinned `version` must change before
  installed copies update. Source:
  https://code.claude.com/docs/en/discover-plugins ,
  https://code.claude.com/docs/en/plugins/loading
- **Environment fields**: name, Network access, Allowed domains (one per line,
  `*.` for subdomains), "Allow package managers", Environment variables (.env
  format, `KEY=value` per line), Setup script, Network secrets, and who can
  use it. Source: https://code.claude.com/docs/en/cloud-environments
- ⚠ **Network levels** are **None** (nothing outbound), **Limited** (the
  default package-registry / GitHub / cloud-SDK allowlist while "Allow package
  managers" is ticked, plus your domains) and **Full** (any domain). New
  environments start at Limited with package managers ticked. There is no
  separate "Custom" level any more; older app versions labelled it Custom.
  GitHub, network-secret hosts and the Anthropic API are always reachable.
  Source: https://code.claude.com/docs/en/cloud-environments#network-access
- **Setup script** runs as root on Ubuntu 24.04 when a container is built
  fresh, before Claude Code starts. A non-zero exit can stop the session from
  starting. The resulting filesystem is cached and reused; it re-runs when the
  script or the allowed hosts change, or after the cache expires (about 7
  days), and scripts over about 5 minutes aren't cached. It doesn't run when
  an idle session resumes. Source:
  https://code.claude.com/docs/en/cloud-environments (this part came from a
  summarised read of the page; double-check if it matters).
- ⚠ **Variables in the setup script**: the docs say the script runs *before*
  the session's environment variables are set, and the environment tool says
  "the script cannot read the environment's saved variables or secrets". So
  empty values there are by design, not a bug. Templates hardcode what they
  need. Source: https://code.claude.com/docs/en/cloud-environments
- **Variables are readable by anyone using the environment.** For API keys
  the docs recommend network secrets: the proxy adds the header and the value
  never enters the VM. That's why the Expo template suggests a network secret
  for `api.expo.dev`. Source: https://code.claude.com/docs/en/cloud-environments
- **Repo SessionStart hooks run in cloud sessions.** The repo's
  `.claude/settings.json` hooks carry over, but ⚠ not in multi-repo sessions,
  and `~/.claude/settings.json` is never read in the cloud. Matchers:
  `startup`, `resume`, `clear`, `compact`, `fork`. The default command-hook
  timeout is 600 s. Source: https://code.claude.com/docs/en/hooks ,
  https://code.claude.com/docs/en/cloud-environments
- **Remote marker**: `CLAUDE_CODE_REMOTE` is `"true"` in remote/web sessions
  and unset locally (also seen in this session's environment).
  `CLAUDE_PROJECT_DIR` is the project root. Source:
  https://code.claude.com/docs/en/hooks

### Expo hosts

docs.expo.dev was blocked from this session, so the hosts come from the
installed code and from Expo's docs source on GitHub:

- `api.expo.dev`: hardcoded API base in eas-cli 27.11 (`build/api.js`) and
  @expo/cli (`src/api/endpoint.js`). Verified: `expo install --check` failed
  with a proxy "Forbidden" until it was allowed, and passed after.
- `u.expo.dev`: hardcoded EAS Update URL in eas-cli.
- `expo.dev`: login and dashboard links eas-cli prints.
- `exp.host`: referenced by @expo/cli for package versions (legacy).
- `storage.googleapis.com`: **not documented.** eas-cli uploads to a
  presigned URL that the API returns, which this template assumes is Google
  Cloud Storage. It's already covered by the package-manager list
  (googleapis.com).
- `cdp.expo.dev` (telemetry) is left out; `EXPO_NO_TELEMETRY=1` turns it off.
- `EXPO_TOKEN` is documented at `docs/pages/accounts/programmatic-access.mdx`
  in expo/expo. eas-cli sends it as `Authorization: Bearer` (`build/api.js`).
  The other variables come from `docs/pages/more/expo-cli.mdx` and eas-cli's
  source.

## Tests run

- `bash -n` and `shellcheck` 0.9.0: clean on all `.sh` files. `node --check`:
  clean on all scripts.
- `templates/expo/setup.sh` from `/home/user`: run 1 installed eas-cli (16 s,
  exit 0), run 2 found everything present (1 s, exit 0).
- `session-start.sh` in a fresh `create-expo-app`: exit 0 and no output when
  not remote. Remote run 1 installed deps (19 s). Remote run 2 skipped the
  install because the lockfile hadn't changed (1 s).
- `claude plugin validate .`: "√ Validation passed". The plugin-directory
  checks also asked for an icon, which only matters for the public directory.
- Installed from the local path, then from GitHub
  (`cstayyab/claude-cloud-envs#<branch>`). The skill was listed as
  `cloud-env:cloud-env`, and templates were read from
  `~/.claude/plugins/cache/claude-cloud-envs/cloud-env/0.1.0/templates/expo`.
- End to end in a `/tmp` Expo app:
  - Paste mode, run by a headless `claude -p` with the installed plugin:
    printed the five blocks and the manual steps.
  - Tools mode: created `claude-cloud-envs-expo-test`, read it back
    (`compare.mjs` exit 0), updated it (new variable, changed script), and
    read it back again (exit 0).
  - On that environment's network, the template hosts were reachable and
    docs.expo.dev was refused, so the allowlist is enforced.

## Not tested

- A **fresh session** on either environment, so the setup script has never
  run inside the real environment build. It was only run by hand here, and the
  caching behaviour is untested.
- Installing from GitHub on **your machines** (your git credentials). Here
  it used this container's git proxy.
- `eas build` / `eas update` / `eas submit` with a real `EXPO_TOKEN`, so the
  upload host (`storage.googleapis.com`) is unconfirmed.
- `n lts` (Node install fallback), the corepack yarn/pnpm path, bun from npm,
  and `apt-get install gh`: those branches never ran, because Node 22, yarn,
  pnpm, bun and gh are already on the image.
- `detect-project.mjs` on `app.config.ts` (the test app uses app.json).
- Deleting the test environments, since no tool can.
- The skill driven by a separate Claude session *with* the environment tools:
  the headless `claude -p` run has no approval cards, so I followed the
  installed skill's tools.md myself in this session.
