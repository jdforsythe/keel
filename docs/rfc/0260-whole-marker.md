# RFC 0260: k.create-folder: the marker is whole or absent

Status: accepted by the orchestrator on 2026-11-28, to be confirmed by the operator. Implemented on lane-owed-marker. Amends k.create-folder (Folder, two Conformance clauses, one new clause) and E1366's explanation. Personas: A1 and its agent form (a first `pnpm create @keel/app` that is killed and run again), A3 (CI that kills a stuck job).

## Problem
A run creates `.keel-create` with one `writeFileSync(path, text, { flag: "wx" })`: an `open(O_CREAT|O_EXCL)`, then a `write`. A process descheduled between the two system calls and killed there leaves `.keel-create` with zero bytes. An observer that polls every millisecond and kills at once saw that in 6 of 300 tries on a loaded machine, and the conformance case `create-folder-marker-kill-sweep.test.ts:126` (`paths.length > 0`) failed under load. A write that fails after the open (EFBIG under a file size limit, ENOSPC) leaves the same empty marker after E1365, because the marker was not yet counted among the run's files. An empty marker lists nothing, so "A run's `.keel-create` lists each file of the plan" and "E1366 `.keel-create` … lists its paths" were false at that moment. No single system call creates a file with its content, so the marker has to get its content under another name first.

## Proposal
- A run removes any `.keel-create.part`, creates its own (`wx`) and keeps the descriptor open, writes the marker's text to it, then makes `.keel-create` a second link to that file (`link(2)`, which fails with EEXIST where `.keel-create` exists). It owns `.keel-create` only when `lstat(.keel-create)` has the inode and device of `fstat(fd)`, whether the link succeeded or failed with EEXIST (another run may have linked this run's file); any other file there refuses the run (E1365, reason EEXIST). It then unlinks `.keel-create.part` only where `lstat` shows its own file. Every call is synchronous, so no signal handler runs between them. The `.part` is never among the run's files for the undo: the steps remove their own `.part` on every way out, so an undo removes no `.part` another run made.
- Where `link` fails with ENOTSUP, EPERM or EXDEV (a volume without hard links: FAT, exFAT, some network shares), the run removes its own `.part` and creates `.keel-create` in place with `wx`, then writes it. There a kill between the two calls leaves an empty marker: E1366 for the next run, and the sweep removes only it, leaving the folder as it was. The whole-or-absent promise holds on a volume with hard links.
- The name `.keel-create.part` is the tool's: a run removes any file of that name in the folder, whoever made it, a user's own file with `--existing` included. A folder of that name is not quiet: E1360, or with `--existing` E1361 naming `.keel-create.part/`, before any write. E1357's sentence (a symbolic link, a file with more than one hard link, an ancestor outside) does not cover a folder, so the clause is stated in Folder.
- E1365, not E1366, refuses a run whose marker name another run holds: E1366's sentence says a stopped run left the marker, and here the other run is live; E1365's "a write failed; this run's files are removed" is true, and its explanation names another run writing the folder.
- The marker lists `.keel-create.part` first, then the files, then the folders, so a kill between the link and the unlink leaves an entry the marker lists, and the sweep removes it.
- A `.keel-create.part` with no `.keel-create` beside it can only come from a run killed before it made its marker, and that run made no other entry in the folder. The empty-folder rule ignores it, and a run removes it before it writes its own.
- E1366 is still the marker alone: a folder holding `.keel-create` is E1366 whether or not `.keel-create.part` is beside it. A `.keel-create.part` alone is not E1366.

### The three states after a kill
| folder holds | how it happens | a second run |
| --- | --- | --- |
| no entry the run made (perhaps the empty folder it made) | killed before `.keel-create.part` was created | exits 0, writes the project |
| `.keel-create.part` alone, empty or partly written | killed after creating it, before the link | exits 0, removes it, writes the project, leaves no `.keel-create.part` |
| a whole `.keel-create`, with any of `.keel-create.part`, files and folders it lists | killed after the link | E1366, exit 1; after the sweep (each listed path that exists, in order, then `.keel-create`) the folder is as it was and a second run exits 0 |
| an empty `.keel-create` alone (no hard links only) | killed between creating the marker in place and writing it | E1366, exit 1; the sweep removes only `.keel-create`, the folder is as it was, a second run exits 0 |

### Two runs at once
Clause: of two runs at once into one folder, at most one writes the project, the other is refused with exit 1, no `.keel-create` ever lists a plan other than that of the run that writes, and a refused run removes nothing of the other's but a `.keel-create.part`. A run's marker steps are R (remove a `.part`), C (`wx` create, keep the fd), W (write), L (link), K (compare the marker with the fd), O (`lstat` the `.part` against the fd) and U (unlink it). A run refused at the marker made no file of the project yet (the marker is its first entry), so the clause is decided there. With A the run that does C first, by where B's R falls:

| B's R falls | what follows | owner | refused, and what it removes |
| --- | --- | --- | --- |
| before A's C | the second C fails EEXIST while the first run's `.part` is there; one after the first run's U succeeds, and that run's L then fails EEXIST and its K mismatches | the run whose C came first | the other: nothing, or its own `.part` |
| after A's C, before A's L, B's C after A's L | A's L fails ENOENT (B removed A's `.part`) | B | A: nothing (its O finds no file of its own); B removed A's `.part` at R |
| after A's C, before A's L, B's C before A's L | A links B's file; A's K mismatches; B's L fails EEXIST and B's K matches | B | A: nothing (its O finds B's `.part`, left); the marker is B's file, empty until B's W, never A's text |
| after A's L | B's L fails EEXIST, B's K mismatches | A | B: its own `.part` only; B's R removed A's `.part`, a second name of A's marker, which loses nothing |
| after A's U | B's L fails EEXIST, B's K mismatches | A | B: its own `.part` only |

In every row one run owns the marker and the other is refused at C, L or K. One window is a check before a call: when B's R and C fall between A's O and A's U, A's U removes B's `.part`, and B is then refused (L fails ENOENT, or EEXIST with K mismatching); the owner removing a refused run's `.part` takes nothing from the clause. Both runs are refused only above the marker steps: in a folder A made, when A is refused by ENOENT while the folder is empty, A's undo removes the folder, and B's C then fails ENOENT; both exit 1 and nothing of either is left. `test/marker-race.test.ts` plays every interleaving of the two runs' steps on a real folder (614 with hard links: 307 owned by each, 126 in which the marker is seen empty, all in the third row; 2200 without, each seeing the marker empty between its in-place create and write) and checks the clause in each.

### Each sentence of k.create-folder
- Folder, "empty when it holds nothing but `.git`, `.DS_Store` and `Thumbs.db`": restated with `.keel-create.part`.
- E1360, E1361, the case rule, "Each file is created only where none is, and never replaced", `README.md`: unchanged. `.keel-create.part` is not a file of the plan, and a stale one is removed by name.
- "A run first creates `.keel-create` … itself not listed": restated. The run first makes it, the listing starts with `.keel-create.part`, and the write, link and unlink are named.
- "it removes it last … E1366 names; removing each listed path … leaves the folder as it was": unchanged and true in every state. The sweep reaches the `.part` because the marker lists it.
- E1365, E1367 and "the files and folders this run made are removed": true. A failed marker write removes the run's own `.part` in the steps, and leaves neither name.
- "so `.keel-create` exists whole or not at all", "A kill at any moment ... or with a whole `.keel-create`" and "No `.keel-create` is ever seen empty or missing a path of the plan": each gains "on a volume with hard links"; the kill clause names the fourth state where the volume has none. E1366's rule gains "or none when empty".
- Links (E1357): `.keel-create.part` is judged with `.keel-create` and the plan's paths.
- Not done, "writes only inside the folder": true, because `.keel-create.part` and the link are inside it.
- The `node --permission` clause: true unchanged. The grant is writes to the folder and its contents, and the link and the unlink are writes there.
- Rules: E1366's rule gains "or none when empty". E1366's explanation says the marker is whole on a volume with hard links and lists `.keel-create.part`; E1365's names another run writing the folder.

## Alternatives
- **Accept an empty marker.** Following an empty marker removes nothing and leaves the folder as it was, so the sweep's sentence holds. But the marker then lists none of the plan and E1366 names a file that says nothing, so a person or an agent cannot tell what the stopped run wrote. The conformance case would also have to drop `paths.length > 0`. Rejected: it would weaken a guarantee to fit the build.
- **A temporary outside the folder** (beside it, or in the system temporary folder): breaks "writes only inside the folder" and the `node --permission` grant, and the system temporary folder may be on another file system, where `link` fails. Rejected.
- **`rename(2)` in place of link and unlink**: one call with no `.part` left beside a marker, but it replaces an existing `.keel-create`, so a marker another run made in between would be lost. Rejected.
- **E1366 for a `.keel-create.part` alone**: the person would have to remove a file that holds nothing of the project. Rejected: the run that finds it removes it.

## Spec diff
k.create-folder:
- Folder: empty adds a file `.keel-create.part`; a folder of that name is E1360, or E1361 with `--existing`. The name is the tool's, and a run removes any file of it. The link fallback, the ownership compare, and the two-run sentence. The marker's paragraph says how the marker is made (the write to `.keel-create.part`, the second name refused where `.keel-create` exists, the unlink) and that its listing starts with `.keel-create.part`. It names the three states a kill leaves.
- Conformance: the E1366 clause adds "whether or not it also holds `.keel-create.part`". A new clause covers a folder holding only `.keel-create.part`, or files and `.keel-create.part` with `--existing`: exit 0, the project written, no `.keel-create.part` left. The kill clause lists `.keel-create.part` first, names the three states and what a second run does in each, and adds "No `.keel-create` is ever seen empty or missing a path of the plan".

## Conformance diff
Owed to the conformance-writer, from the spec text:
- `packages/create-app/conformance/create-folder-marker-kill-sweep.test.ts`: the clause now names three states. The runs it skips (no `.keel-create` after the kill) are judged too: the folder holds no entry the run made, or `.keel-create.part` alone, and a second run exits 0 and leaves no `.keel-create.part`. The listing's first line is `.keel-create.part`.
- `packages/create-app/conformance/create-bin.test.ts`: the new clause (a folder holding only `.keel-create.part`, and with `--existing` one holding files and it). The E1366 case with `.keel-create.part` beside the marker.
- `packages/scaffold/conformance/create-plan.test.ts`: `createPlan` with a listing of `[".keel-create.part"]` is not E1360, with and without `existing`, and with `.keel-create` beside it is E1366.
- `packages/create-app/conformance/create-bin.test.ts`: a folder `.keel-create.part` (E1360; E1361 naming `.keel-create.part/` with `--existing`; nothing written); a user's own `.keel-create.part` with `--existing` is removed and the project written.
- No hard links: on a FAT image (macOS `hdiutil create -fs MS-DOS`), `create-app` exits 0 and writes the project; a kill there may also leave an empty `.keel-create` alone, which is E1366 and whose sweep leaves the folder as it was.
- Two runs: two bins started at once into one folder (repeated), at most one exits 0, the other exits 1, any `.keel-create` seen lists the winner's plan or nothing, and the winner's project is whole.
- `packages/create-app/conformance/create-folder-marker-kill-sweep.test.ts`: its "never seen empty" assertion is the hard-link volume's; no change while it runs on one.
- `packages/create-app/conformance/stall-after-first-write.ts`: its comment says `.keel-create` writes pass. The `.part` is written with `openSync` and `writeFileSync` on a descriptor, which it does not hold, so no change is needed. Its comment may name `.keel-create.part`.

## Migration
None (no release yet).

## Token impact
k.create-folder grows by about 180 tokens.
