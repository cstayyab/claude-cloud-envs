# Creating or updating with the environment tools

Write the render output to a scratch file (`desired.json`) first.

## 1. Does it exist?

Call `get_environment` with no arguments. Look for the rendered name as this
environment's `name` or in `other_cloud_environments`.

- **Current environment has the name**: write the result to `current.json`.
- **Another environment has it**: call `get_environment` with its
  `environment_id` and save that as `current.json`. It's not editable from
  here, see step 3.
- **Not found**: use `{}` as `current.json`.

Then run `node <scripts>/compare.mjs current.json desired.json`.

## 2. Create (not found)

Show the user the name, network level, package-managers flag, host list,
variable names (with values only if not secret) and the full setup script.
Say which values are placeholders and will be left out. Then call
`create_environment`:

- `name`, `scope: "personal"`, `reason` (one short line)
- `allowed_hosts`, `allow_package_managers`, `allow_mcp_servers: true`
- `set_environment_variables`: only non-placeholder values
- `setup_script`: the rendered script
- `repositories`: `["owner/repo"]` only if that repo is attached to this
  session (else leave it out)
- `switch_session`: `"none"` unless the user wants this session to use it
  now. With `"network_only"` you must also pass `leave_statement` exactly as
  `get_environment` returned it (if it returned one).

The approval card is the confirmation; don't also ask in chat right before
it.

The server sets the new environment's description to "Created by Claude:
<reason>". If the user doesn't want that, and the session moved onto the
environment (`switch_session: "network_only"`), call `update_environment`
with `new_description` (e.g. the template's description) to replace it.
Otherwise tell them to edit it in the dialog.

## 3. Update (exists)

Show the compare output as the diff. Hosts on the environment but not in the
template are kept; ask before removing any. Variables the environment already
has are overwritten only if the user says so.

- If it is **this session's** environment, call `update_environment` with
  `environment_name` and `applies_to` copied from `get_environment`, plus
  only what changes: `add_allowed_hosts`, `allow_package_managers`,
  `set_environment_variables`, and `setup_script` with
  `script_change: "replaces the existing setup script"` (or `"adds a setup
  script"` when `has_setup_script` is false).
- If it is **another** environment, `update_environment` can't reach it.
  Offer two options: move this session onto it with `switch_environment`
  (copy `switch_statement` from `get_environment <id>`; refused for Full
  access or wildcard hosts), then update; or print the changed fields as
  paste blocks (paste.md) for the user to apply under Edit.

## 4. Read back

Call `get_environment` again (with the id if it isn't current), save it as
`current.json`, run `compare.mjs`, and report. Exit 0 means hosts, network
flags, variable names and (when readable) the setup script match. Variable
values can't be read back; say so.
