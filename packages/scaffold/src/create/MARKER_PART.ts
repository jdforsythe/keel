/**
 * The names a `create-app` run writes the marker's text into before it gives that file the name `MARKER`:
 * `.keel-create.<token>.part`, `<token>` 16 lower-case hex digits drawn for the run. Every name of this form is the
 * tool's: a folder holding such a file is still empty, and a run removes every such file it finds before it writes its
 * own (k.create-folder Folder).
 */
export const MARKER_PART: RegExp = /^\.keel-create\.[0-9a-f]{16}\.part$/;
