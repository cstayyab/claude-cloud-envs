# Template files → environment fields

| Template file | Dialog field | Tool parameter |
|---|---|---|
| `template.md` front matter `env-name` | Name | `name` (create), `new_name` (update) |
| `network.txt` `level:` | Network access: None / Limited / Full | `network_access`: `limited` or `unrestricted` (Full). The tools can't set None |
| `network.txt` `package-managers:` | "Allow package managers" box | `allow_package_managers` |
| `network.txt` domain lines | Allowed domains (one per line, `*.` for subdomains) | `allowed_hosts` (create), `add_allowed_hosts` / `remove_allowed_hosts` (update). No wildcards and no IPs: list exact hosts |
| `env.example` | Environment variables (.env format) | `set_environment_variables` (object), `unset_environment_variables` |
| `setup.sh` | Setup script | `setup_script` (+ `script_change` on update) |

Also on create: `scope` (use `personal` unless asked), `reason`,
`switch_session`, `repositories` (only repos attached to this session),
`allow_mcp_servers` (default true).

## Limits worth knowing

- `create_environment` refuses a name that is already in use, and only after
  the user has approved. Check the name first.
- `update_environment` can only edit the environment **this session runs
  in**. To update another environment, first move this session onto it with
  `switch_environment` (refused for environments with Full access or a
  wildcard host), or tell the user to make the change in the dialog (give
  them paste blocks).
- `get_environment` returns variable **names** only, never values, and the
  setup script only for the environment you can edit.
- Every create/update shows the user an approval card. Don't also ask in
  chat right before it. Your diff message is the explanation they get.
- Variables passed to the tools are stored in plain text. The tool refuses
  some names (runtime, proxy, TLS, credential variables).
- There is no tool to delete or archive an environment. The user does that
  in the environment menu.
- Values in `env.example` that are still placeholders (`<...>`): don't send
  them to the tool. Leave the variable out, or send it only if the user
  wants the placeholder there.
- Setup script: at most 100 lines of at most 200 bytes, Unix newlines.
  `render.mjs` puts a note in `warnings` when a template breaks this.
- The setup script runs before environment variables are set, so it can't
  read them. Templates must not depend on them.
