# RFC 0260: k.create-folder: the marker is whole or absent

Status: accepted by the orchestrator on 2026-11-28, to be confirmed by the operator. Implemented on lane-owed-marker. Amends k.create-folder (Folder, four Conformance clauses, E1366's rule) and the explanations of E1365 and E1366. Personas: A1 and its agent form (a first `pnpm create @keel/app` that is killed and run again, or started twice), A3 (CI that kills a stuck job).

## Problem
A run that creates `.keel-create` with one `writeFileSync(path, text, { flag: "wx" })` makes two system calls, an `open(O_CREAT|O_EXCL)` and a `write`. A process killed between them leaves `.keel-create` with zero bytes: an observer that polls every millisecond and kills at once saw it in 6 of 300 tries on a loaded machine. A write that fails after the open (EFBIG under a file size limit, ENOSPC) leaves the same empty marker after E1365. An empty marker lists nothing, so "a run's `.keel-create` lists each file of the plan" and "E1366 `.keel-create` lists its paths" are false at that moment. No system call creates a file with its content, so the marker gets its content under another name first and then takes its own name in one call.

E1366's sentence also said the marker was "left by a stopped run". A run meets the marker of a run that is still going too, and the fix (remove the listed files) would then delete a live run's project. The tool cannot tell a stopped run from a live one.

## Proposal
- Each run draws a token, 16 lower-case hex digits (`randomBytes(8)` from `node:crypto`), and its part file is `.keel-create.<token>.part`. No other run makes that name.
- The marker steps, each a synchronous call (no signal handler runs between them): S, list the folder and remove every part file in it, whoever made it; C, create the run's own part file with `wx`; W, write the marker's text to it; L, `link(2)` it to `.keel-create`, which fails with EEXIST where `.keel-create` exists; U, unlink the run's own part name. The link is the one atomic claim: the run owns the marker exactly when L succeeds. No inode comparison is needed, since no other run can link this run's file.
- L failing with EEXIST (another run's marker) or ENOENT (another run's S removed this run's part file between C and L) refuses the run with E1365; it removes its own part name and so leaves nothing. A W that fails (EFBIG, ENOSPC) does the same.
- So on a volume with hard links a `.keel-create` is never empty and never holds a text but its owner's, with one run or several: the file is written whole before it gets the name, and only its own run gives it the name.
- Where L fails with ENOTSUP, EPERM, EXDEV or EOPNOTSUPP (FAT, exFAT, some network shares), the run removes its part file, creates `.keel-create` in place with `wx`, and writes it. There a `.keel-create` may be seen empty between the create and the write, holding no text but its owner's; a kill there leaves an empty `.keel-create`, which is E1366, and the sweep removes only it.
- The marker lists the run's own part name first, then the files, then the folders, so a kill between L and U leaves a part file the marker lists, and the sweep removes it.
- The part names are reserved: the empty-folder rule ignores every part file, and S removes it, a user's own file of that name with `--existing` included. `.keel-create.part` is not of that form and is an ordinary entry (E1360; with `--existing`, left alone).
- A part name that is a folder, or a symbolic link to a file or to nothing, is refused before any write by the codes for an entry that is not empty: E1360, or E1361 naming it with `--existing`. A folder (and a link to one) is in the listing as `name/`, so `createPlan` refuses it; a link to a file or to nothing is refused by the bin before its writes.
- The link check (E1357) judges the plan's paths only. `.keel-create` and the part names are made by an exclusive create or a link, neither of which follows a link, so no write through them can leave the folder; and a `.keel-create` with a second link is a live run's marker between its L and its U, not a link out of the folder. A run that meets one there is refused at its L (E1365), not by E1357.
- E1366 is restated: `.keel-create` is another run's, stopped or still running; the fix says to make sure no `create-app` runs in the folder before removing the listed files.

### The states a kill leaves
| folder holds | how it happens | a second run |
| --- | --- | --- |
| no entry the run made (perhaps the empty folder it made) | killed before C | exits 0, writes the project |
| one part file, empty, partly or wholly written | killed after C, before L | exits 0, removes it at S, writes the project, leaves no part file |
| a whole `.keel-create`, with the run's part file (before U) and any files and folders it lists | killed after L | E1366, exit 1; the sweep (each listed path that exists, in order, then `.keel-create`) leaves the folder as it was; then a run exits 0 |
| an empty `.keel-create` alone (no hard links only) | killed between the in-place create and its write | E1366, exit 1; the sweep removes only `.keel-create`; then a run exits 0 |

A refused run killed before it removes its own part file leaves that part file beside the other run's entries; every later run removes it at S.

### Two runs at once
Of two runs at once into one folder, at most one writes the project, the other exits 1, no `.keel-create` ever lists a plan other than that of the run that writes, and a refused run removes nothing of the other's but a part file. A run refused at the marker steps has made no file of the project (the marker is its first entry), so the clause is decided there. Let A be the run whose C comes first. A's S comes before A's C, so before B's C: A's S never removes B's part file. By where B's S falls:

| B's S | what follows | owner | refused, and what it removes |
| --- | --- | --- | --- |
| lists the folder before A's C | neither S removes the other's part file; both write their own; the first L succeeds, the second fails EEXIST | the run whose L comes first | the other: its own part file only |
| removes A's part file before A's L | A's L fails ENOENT; no marker exists, so B's L succeeds | B | A: nothing (its part file is gone); B removed A's part file at S |
| removes A's part file after A's L, or finds it gone after A's U | B's L fails EEXIST | A | B: its own part file only; B's S removed a second name of A's marker, which loses no text |

In every row exactly one run owns the marker, and no step removes an entry that is not a part file. The marker is made only by L, from a file written whole by the run that links it, so no state has an empty or foreign marker. `packages/create-app/test/marker-race.test.ts` plays every interleaving of the two runs' steps (S as a list and one removal per part file found) on a real folder and checks this in each: with hard links 308 interleavings, 154 owned by each run, the other refused with EEXIST in 178 and ENOENT in 130, a `.keel-create` never seen empty and never holding the other's text; without hard links (the test's link always fails with ENOTSUP) 3242, 1621 owned by each, the other refused with EEXIST at the in-place create, each owner's marker seen empty between its create and its write and never holding the other's text.

Both runs are refused only above the marker steps: where a run made the folder and is refused at its L with ENOENT, its undo removes the folder, empty then (the other run is between its S and its C), and the other's C fails with ENOENT. Both exit 1 with E1365 and nothing of either is left. The race test plays that order too.

The refused run's code, by what it meets: its listing of the folder held the other's `.keel-create`, E1366, with or without `--existing` (the marker check comes first); its listing held the other's finished project, E1360, or E1361 with `--existing`; otherwise it reaches the marker steps and is E1365: its L fails (EEXIST, ENOENT), or without hard links its in-place create fails (EEXIST), or its C fails (ENOENT, the folder removed as above), or it owns the marker after the other finished and meets a file of the other's plan at an exclusive create, its undo then removing its own marker. A listing that held only the other's part file is an empty folder, so that run goes on to the marker steps.

### Each sentence of k.create-folder
- Folder, empty: "and part files"; the part name's form and that the form is the tool's; `.keel-create.part` is not one. A part name that is a folder or a symbolic link: E1360, E1361 with `--existing`.
- E1360, E1361, the case rule, "each file is created only where none is", `README.md`: unchanged.
- The marker's listing: the run's own part name first. The marker steps, the claim, the refusals and that a refused run leaves nothing: new sentences.
- "Whole or not at all": stated for a volume with hard links, with one run or several; the in-place sentence states that there a marker may be seen empty and holds no text but its owner's.
- The sweep sentences ("removes it last", "removing each listed path ... leaves the folder as it was"): unchanged and true in every state, the part file reached because the marker lists it.
- The kill sentence: names the part file beside a whole marker.
- The two-run sentence and the both-refused sentence; the link-check sentence for the reserved names.
- Not done, "writes only inside the folder", and the `node --permission` clause: true unchanged; the part file, the link and the unlink are inside the folder.
- Rules: E1366 restated (another run's, stopped or still running; the fix checks that no `create-app` runs). E1365's explanation names another run writing the folder; E1366's lists the run's own part name and says the run may be live.

## Alternatives
- **One shared part name, `.keel-create.part`, for every run.** Two runs at once then share a name, and each guarantee needed a patch: an inode and device comparison to learn whose file `.keel-create` was, since one run could link the other's part file; a moment where the marker is seen empty (one run linking the other's part file before it was written), and a kill state of an empty marker beside the part file; a refused run owning a marker that lists its own plan; and a run reported as E1357, because the other's `.keel-create` had a second link while its part file existed. Each patch kept one sentence true by weakening another. Dropped: a name private to each run removes the cause, and the cost is a pattern in place of a name in the empty-folder rule, the sweep and the listing's first line.
- **Removing only part files older than a bound** (to keep one run's S from taking another's part file): the outcome would depend on clocks and load. Rejected: losing at L with ENOENT is safe and decided by the file system.
- **Accept an empty marker.** E1366 would then name a file that says nothing, so a person or an agent cannot tell what the stopped run wrote. Rejected: it weakens a guarantee to fit the build.
- **A temporary file outside the folder**: breaks "writes only inside the folder" and the `node --permission` grant, and the system temporary folder may be on another file system, where `link` fails. Rejected.
- **`rename(2)` in place of link and unlink**: one call, but it replaces an existing `.keel-create`, so another run's marker would be lost. Rejected.
- **E1366 for a part file alone**: the person would have to remove a file that holds nothing of the project. Rejected: the run that finds it removes it.

## Spec diff
k.create-folder:
- Folder: empty holds part files; the part name `.keel-create.<token>.part` (16 lower-case hex digits from `node:crypto`), reserved to the tool; `.keel-create.part` is not one. A part name that is a folder or a symbolic link is E1360, or E1361 with `--existing`. The marker's listing starts with the run's own part name. The marker steps: remove every part file, create one's own, write, link (the claim, refused where a marker exists), unlink; EEXIST or ENOENT at the link refuses the run, which leaves nothing. Whole or not at all on a volume with hard links, with one run or several. The in-place steps where the link is refused. The kill states. The two-run sentence, the both-refused sentence, and the link check's treatment of the reserved names.
- Rules: E1366 `.keel-create` of another run, stopped or still running, lists its paths, or none when empty (fix: make sure no `create-app` runs in the folder, then remove them and it, or the folder).
- Conformance: the E1366 clause ("whether or not it also holds a part file"); the part file clause (part files only, or with `--existing` beside files; a part name that is a folder or a link; `.keel-create.part` is an ordinary file); the kill clause (the run's own part name first; one part file; never seen empty with one run or two at once); the two-run clause names each refused code and when it applies.

## Conformance diff
Owed to the conformance-writer, from the spec text. A part name below is one matching `/^\.keel-create\.[0-9a-f]{16}\.part$/`, for example `.keel-create.0123456789abcdef.part`.
- `packages/create-app/conformance/create-bin.test.ts`: the header citations of the E1366 clause, the part file clause and E1366's rule are restated. The E1366 case plants a part name beside `.keel-create` in place of `.keel-create.part` ("whether or not it also holds a part file"). The part file case plants part names and asserts no part name is left: "A folder holding only part files is not E1360: `create-app` exits 0, writes the project and leaves no part file; with `--existing`, in a folder holding files and a part file, whoever wrote it, the same." The folder case uses a part name and adds a symbolic link to a file outside the folder and one to nothing: "A part name that is a folder, or a symbolic link to a file or to nothing, is E1360, and with `--existing` E1361 naming it (`/`-ended for a folder); nothing is written." A new case: "A file `.keel-create.part` is E1360, and with `--existing` it is left as it is." E1366's rule: "E1366 `.keel-create` of another run, stopped or still running, lists its paths, or none when empty (fix: make sure no `create-app` runs in the folder, then remove them and it, or the folder)".
- `packages/scaffold/conformance/create-plan.test.ts`: the same three citations, and its note on what the bin holds, name part files. Listings use part names in place of `.keel-create.part` (`[part]`, `[".keel-create", part]`, `[part + "/"]`); a listing `[".keel-create.part"]` is E1360, and with `existing` not E1360 (it is no path the plan writes). The E1366 rule case's title is the restated rule.
- `packages/create-app/conformance/create-folder-marker-kill-sweep.test.ts`: cites the kill clause as restated ("A run's `.keel-create` lists the run's own part name, ... On a volume with hard links no `.keel-create` is ever seen empty or missing a path of the plan, with one run or two at once. ..."). `PART` becomes the pattern: the kill moment "part" waits for any part name; the listing's first line is a part name; entries the run made exclude part names by the pattern; the second state is one part name and no other entry, after which a second run leaves no part name.
- `packages/create-app/conformance/create-folder-two-runs.test.ts`: cites the two-run clause as restated ("Of two `create-app` runs at once into one folder, at most one writes the project and the other exits 1, leaving nothing of its own: E1366 when ...; E1360 when ..., or with `--existing` E1361; otherwise E1365, when ... No `.keel-create` ever lists a plan other than that of the run that writes, and the refused run removes nothing of the other's but a part file."). A marker's first line is a part name, left out of the plan comparison; every `.keel-create` read is non-empty and lists the winner's plan (the kill clause's "with one run or two at once"), and with no winner none is read; after both end no `.keel-create` and no part name is left.
- `packages/create-app/conformance/create-folder-no-hard-links.test.ts`: cites the kill clause and E1366's rule as restated; `PART` becomes the pattern; the listing's first line is a part name; its titles say "a part file" for `.keel-create.part`. No other assertion changes.
- `packages/create-app/conformance/stall-after-first-write.ts`: its comment says `.keel-create` and part files pass, and its pass-through test matches a part name by the pattern on the path's last segment in place of `endsWith(".keel-create.part")`. The part file is made with `openSync` and written with `writeFileSync` on a descriptor, which it does not hold, so its behaviour is unchanged.

## Migration
None (no release yet).

## Token impact
k.create-folder grows by about 200 tokens.
