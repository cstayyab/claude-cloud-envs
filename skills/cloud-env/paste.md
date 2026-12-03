# Paste mode

Use this when the environment tools aren't available (local CLI sessions
don't have them) or the user asks to skip them. Start by saying which of the
two it is.

Print the fields in the order the dialog shows them (claude.ai/code →
environment menu → Add environment, or Edit on an existing one), each in its
own fenced block so it can be copied:

1. **Name**: the rendered name.
2. **Network access**: the level (None / Limited / Full) and whether to tick
   "Allow package managers".
3. **Allowed domains**: one per line (only for Limited).
4. **Environment variables**: the rendered env text. Keep comments; keep
   secret placeholders as placeholders.
5. **Setup script**: the full rendered script.

After the blocks, list the template's manual steps (e.g. adding the token as
a network secret), and remind the user that anyone using the environment can
read its variables.
