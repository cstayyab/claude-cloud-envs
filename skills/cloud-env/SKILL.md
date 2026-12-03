---
name: cloud-env
description: Create or update a Claude Code cloud environment (claude.ai/code) for the current project from a reusable template (e.g. expo), or print the fields to paste into the environment dialog. Use when the user asks to make, set up, update or sync a cloud environment / cloud env from a template.
---

# Cloud environments from templates

Plugin root: `${CLAUDE_PLUGIN_ROOT}`. Templates: `${CLAUDE_PLUGIN_ROOT}/templates/<name>/`.
Scripts: `${CLAUDE_PLUGIN_ROOT}/skills/cloud-env/scripts/`. Always use these
absolute paths. The current directory is the user's project, not this plugin,
and Bash commands don't get `CLAUDE_PLUGIN_ROOT` as a variable, so write the
expanded path into each command.

## Steps

1. **Pick the template.** If the user named one, use it. Otherwise list the
   folders in the templates directory, with the `description` from each
   `template.md` front matter, and ask.
2. **Read** `template.md` in full: front matter, Variables, manual steps.
3. **Infer variables**: `node <scripts>/detect-project.mjs "$PWD"`. Ask the
   user only for variables it couldn't find that have no entry in the
   front matter's `defaults`.
4. **Render**: `node <scripts>/render.mjs <template-dir> KEY=VALUE ...`. It
   prints the environment name, network (level, package managers, hosts),
   env text and setup script. `unresolved` must be empty before you go on;
   `defaulted` lists variables that took the template's default.
5. **Secrets.** Leave secret placeholders (e.g. `EXPO_TOKEN=<...>`) as they
   are unless the user typed the real value in chat. Never write a real
   secret to a file. Before sending a real value to a tool, get a yes and say
   that anyone who uses the environment can read variables; offer a network
   secret instead where the template describes one.
6. **Apply.**
   - With the environment tools (`get_environment`, `create_environment`,
     `update_environment` from the claude-code-remote server; load them with
     ToolSearch if deferred), and unless the user said to skip them, follow
     [tools.md](tools.md): look up the name, show a diff or the new fields,
     ask, then create or update, read back and check with `compare.mjs`.
   - Otherwise (no tools, e.g. a local session, or the user asked for paste
     mode), follow [paste.md](paste.md). Say why you're in paste mode.
7. **Session hook (ask first).** If the template has `session-start.sh`,
   offer to add it to the project: `node <scripts>/install-hook.mjs
   <template-dir> "$PWD"`. It copies the script to `.claude/hooks/` and adds a
   SessionStart entry to `.claude/settings.json`. It has to live in the repo
   because cloud sessions don't have this plugin. Tell the user to commit it.
8. **Finish** with the template's manual steps that still apply.

Field details, tool parameters and their limits: [fields.md](fields.md).
