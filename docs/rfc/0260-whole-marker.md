# RFC 0260: k.create-folder: the marker is whole or absent

Status: accepted by the orchestrator on 2026-11-28, to be confirmed by the operator. Implemented on lane-owed-marker. Amends k.create-folder (Folder, two Conformance clauses, one new clause) and E1366's explanation. Personas: A1 and its agent form (a first `pnpm create @keel/app` that is killed and run again), A3 (CI that kills a stuck job).

## Problem
A run creates `.keel-create` with one `writeFileSync(path, text, { flag: "wx" })`: an `open(O_CREAT|O_EXCL)`, then a `write`. A process descheduled between the two system calls and killed there leaves `.keel-create` with zero bytes. An observer that polls every millisecond and kills at once saw that in 6 of 300 tries on a loaded machine, and the conformance case `create-folder-marker-kill-sweep.test.ts:126` (`paths.length > 0`) failed under load. A write that fails after the open (EFBIG under a file size limit, ENOSPC) leaves the same empty marker after E1365, because the marker was not yet counted among the run's files. An empty marker lists nothing, so "A run's `.keel-create` lists each file of the plan" and "E1366 `.keel-create` … lists its paths" were false at that moment. No single system call creates a file with its content, so the marker has to get its content under another name first.

## Proposal
- A run writes the marker's text to `.keel-create.part` in the folder (created `wx`, counted among the run's files before its text is written), then makes `.keel-create` a second link to that file (`link(2)`, which fails with EEXIST where `.keel-create` exists, so an existing marker is still refused without a race), then unlinks `.keel-create.part`. All three calls are synchronous, so no signal handler runs between them.
- The marker lists `.keel-create.part` first, then the files, then the folders, so a kill between the link and the unlink leaves an entry the marker lists, and the sweep removes it.
- A `.keel-create.part` with no `.keel-create` beside it can only come from a run killed before it made its marker, and that run made no other entry in the folder. The empty-folder rule ignores it, and a run removes it before it writes its own.
- E1366 is still the marker alone: a folder holding `.keel-create` is E1366 whether or not `.keel-create.part` is beside it. A `.keel-create.part` alone is not E1366.

### The three states after a kill
| folder holds | how it happens | a second run |
| --- | --- | --- |
| no entry the run made (perhaps the empty folder it made) | killed before `.keel-create.part` was created | exits 0, writes the project |
| `.keel-create.part` alone, empty or partly written | killed after creating it, before the link | exits 0, removes it, writes the project, leaves no `.keel-create.part` |
| a whole `.keel-create`, with any of `.keel-create.part`, files and folders it lists | killed after the link | E1366, exit 1; after the sweep (each listed path that exists, in order, then `.keel-create`) the folder is as it was and a second run exits 0 |

### Each sentence of k.create-folder
- Folder, "empty when it holds nothing but `.git`, `.DS_Store` and `Thumbs.db`": restated with `.keel-create.part`.
- E1360, E1361, the case rule, "Each file is created only where none is, and never replaced", `README.md`: unchanged. `.keel-create.part` is not a file of the plan, and a stale one is removed by name.
- "A run first creates `.keel-create` … itself not listed": restated. The run first makes it, the listing starts with `.keel-create.part`, and the write, link and unlink are named.
- "it removes it last … E1366 names; removing each listed path … leaves the folder as it was": unchanged and true in every state. The sweep reaches the `.part` because the marker lists it.
- E1365, E1367 and "the files and folders this run made are removed": true, because `.keel-create.part` is counted before its text is written. A failed marker write leaves neither name.
- Links (E1357): `.keel-create.part` is judged with `.keel-create` and the plan's paths.
- Not done, "writes only inside the folder": true, because `.keel-create.part` and the link are inside it.
- The `node --permission` clause: true unchanged. The grant is writes to the folder and its contents, and the link and the unlink are writes there.
- Rules: unchanged. E1366's explanation says the marker is made whole and lists `.keel-create.part`.

## Alternatives
- **Accept an empty marker.** Following an empty marker removes nothing and leaves the folder as it was, so the sweep's sentence holds. But the marker then lists none of the plan and E1366 names a file that says nothing, so a person or an agent cannot tell what the stopped run wrote. The conformance case would also have to drop `paths.length > 0`. Rejected: it would weaken a guarantee to fit the build.
- **A temporary outside the folder** (beside it, or in the system temporary folder): breaks "writes only inside the folder" and the `node --permission` grant, and the system temporary folder may be on another file system, where `link` fails. Rejected.
- **`rename(2)` in place of link and unlink**: one call with no `.part` left beside a marker, but it replaces an existing `.keel-create`, so a marker another run made in between would be lost. Rejected.
- **E1366 for a `.keel-create.part` alone**: the person would have to remove a file that holds nothing of the project. Rejected: the run that finds it removes it.

## Spec diff
k.create-folder:
- Folder: empty adds `.keel-create.part`. The marker's paragraph says how the marker is made (the write to `.keel-create.part`, the second name refused where `.keel-create` exists, the unlink) and that its listing starts with `.keel-create.part`. It names the three states a kill leaves.
- Conformance: the E1366 clause adds "whether or not it also holds `.keel-create.part`". A new clause covers a folder holding only `.keel-create.part`, or files and `.keel-create.part` with `--existing`: exit 0, the project written, no `.keel-create.part` left. The kill clause lists `.keel-create.part` first, names the three states and what a second run does in each, and adds "No `.keel-create` is ever seen empty or missing a path of the plan".

## Conformance diff
Owed to the conformance-writer, from the spec text:
- `packages/create-app/conformance/create-folder-marker-kill-sweep.test.ts`: the clause now names three states. The runs it skips (no `.keel-create` after the kill) are judged too: the folder holds no entry the run made, or `.keel-create.part` alone, and a second run exits 0 and leaves no `.keel-create.part`. The listing's first line is `.keel-create.part`.
- `packages/create-app/conformance/create-bin.test.ts`: the new clause (a folder holding only `.keel-create.part`, and with `--existing` one holding files and it). The E1366 case with `.keel-create.part` beside the marker.
- `packages/scaffold/conformance/create-plan.test.ts`: `createPlan` with a listing of `[".keel-create.part"]` is not E1360, with and without `existing`, and with `.keel-create` beside it is E1366.
- `packages/create-app/conformance/stall-after-first-write.ts`: its comment says `.keel-create` writes pass. The `.part` is written with `openSync` and `writeFileSync` on a descriptor, which it does not hold, so no change is needed. Its comment may name `.keel-create.part`.

## Migration
None (no release yet).

## Token impact
k.create-folder grows by about 180 tokens.
