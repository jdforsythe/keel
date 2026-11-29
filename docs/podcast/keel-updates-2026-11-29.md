# Keel, the updates of the twenty-ninth

covers-from: 3ed876aba
covers-to: 0acf2fc8b

A two-voice updates episode written with the `keel-podcast` skill in its updates mode. It covers the main line from `3ed876aba` to `0acf2fc8b`, the evening of the twenty-eighth of November 2026 to the twenty-ninth, and repeats nothing from `keel-updates-2026-11-28.md` beyond a recap. The host is the same senior architect; the guest is Keel's creator. Every state claim is read at `0acf2fc8b` from `tasks/0963-to-p1/PLAN.md` (checkpoints 358 to 469, decisions D258 to D309), `docs/HANDOFF.md`, `tasks/p1/TODO.md`, `tasks/p1/end-user-review.md`, `tooling/ledger/ledger.json` and the RFC files, with unmerged RFCs read on their lane branches. "Merged" means on the main line; "built in a lane" means on a branch, not merged; "designed" means written with nothing built; "reserved" means a number with no text. About 50 minutes at 150 words a minute.

## Cold open (minutes 0 to 1)

HOST: Last time you ended on red CI, a boundary RFC stuck in a lane, and a promise that I'd come back when both were fixed. Are they?

GUEST: One of the two. The fix for the red runs merged that evening, and CI moved to Node 24. Then CI went red three more times: once on a label a script misread, once on a timing clause, and once on a test of mine that was slow on Linux. The boundary is still in its lane. It's in its second integration pass, and it's waiting on something I didn't expect: the machine.

HOST: The machine?

GUEST: A system daemon that watches files for the operating system has held a whole core for five days. Our dev server's file-change notices arrive late, so no whole test run on this machine can be green until a person restarts it. It isn't ours to stop. Meanwhile three more RFCs landed: the create marker, motion, and the rule that a stored promise or result must be read. I'll take them in order and end on what's left.

## 1. What became of last time's open items (minutes 1 to 8)

HOST: Go down last time's list.

GUEST: CI first. The fix lane, `lane-ci-fix3`, merged on the evening of the twenty-eighth, checkpoint 359. The installed-library smoke drops the frozen setting, each app's tests derive the std file into a temp folder, and the dev server tells the plugin it owns the routes before it listens. CI went to thirteen shards, the CLI suite in nine parts, each at about 55 percent of its time limit. CI, the gate and the gate's container run Node 24.

HOST: And it went green?

GUEST: Not quite. The next run, checkpoint 360, was red in two shards before any test ran. A script that plans shards asked vitest for its file list, and vitest prints a project label in front of each file when a config names projects. Our script kept the label, then tried to open a path that doesn't exist. Beside it we found that two packages' configs replaced vitest's default excludes. A run walked into `node_modules` under temp projects left by killed runs and ran out of memory. Both fixed. The run after that, checkpoint 361, was twelve of thirteen shards green.

HOST: And the thirteenth?

GUEST: Shard 8, the dev refresh timing. The spec says a `keel dev` refresh lands within two seconds. On an idle machine it takes 450 to 650 milliseconds. Under CPU contention it takes 1.9 to 3.1 seconds. We reproduced that on the Mac by running the test at background priority. So nothing was lost; the clause was measured on a busy worker.

HOST: You could loosen the clause.

GUEST: I didn't. Decision D258 tried the cheaper path first: keep one incremental esbuild context alive across refreshes. Measured, it bought about 8 percent. esbuild doesn't cache a plugin's result, so our load hook still ran for all 1,442 inputs. Decision D260 left that commit on its lane, unmerged, because it adds complexity for 8 percent. The two-second clause stands. Whether CI runs the dev timing files on a worker of their own is gate tooling, and that's the operator's call. It's still open. The handoff recommends yes.

HOST: Node 24. You moved CI. Did the floor move?

GUEST: Not yet. The change to every `engines` field and every sentence that names a Node version was refused as a bulk edit by the permission system. So it became an RFC, 0259, Node 24 as the one floor. It's written and waits for the operator's go. Until then the spec still says Node 22 and 24 in four sections: the machine, the evaluator, shell CI and one create error. That contradicts the project rule that Node 24 is the only version, and I'd rather say it than have you find it.

HOST: The inspector flake. Last time you guessed a taken port.

GUEST: My guess was wrong, and the real cause is my favourite story of the day. The end-to-end test checked that the inspector page's body held no "302", to prove there was no redirect. The page carries a random 64-character hex nonce for its content security policy. About one and a half percent of bodies had "302" inside the nonce. The app gave the same answer every run. The test read random bytes as a status code. A conformance writer upheld that as a dispute, and the check now reads the body without hex runs. Merged at checkpoint 371.

HOST: That's a good one. What else did you owe?

GUEST: The evidence check in `pnpm check`. Still the operator's call, still my recommendation to say yes. The whole `pnpm gate` run as proof of the mended tooling. Still owed. The slow CLI conformance files to split, the library ledger file first. Still owed, and now a line on the road-to-public list. The thirteen discarded results in kernel code. Still open.

HOST: And the parked promise in a test fixture. You called it a trick.

GUEST: That one grew. A promise put in an array nothing reads satisfied the floating-promise rule. I asked whether that was a fixture's shortcut or a hole in the rule. It was a hole. A red team found nine more forms of it, and that became RFC 0261, which landed. I'll tell it in segment four.

HOST: The end-user findings. By state.

GUEST: The review file didn't change in this range. Nothing in it visibly moved from open to closed. The create command and end-to-end tests are merged, with their last items marked running. The rest stays open. The blocker for a component library author: E1801 names no file or line for a token the app lacks. A library's look, the missing switch, slider and radio roles, properties on generated ids, a library's publish story, the library scaffold writing no agent files, a shipped ledger's rungs taken on trust. For a product engineer: a library's tools entry running unapproved code, its `unsafe` folder as an invisible escape, the submit that sends no POST in tests, the simulation that fails its replay check over a POST. And the paper cuts. The boundary lane touches the trust holes through grants and approvals, so that part is in a lane, not merged.

HOST: Does the road-to-public list agree with the plan this time?

GUEST: Better than last time, and still behind. A small lane brought it up to the plan at checkpoint 418: one line ticked, eleven amended, nine added. Since then it has lagged again. It describes the boundary lane's remaining work as the red team's fixes and the container proof, and both are done on the lane. It says the device lane's shell side is left, and the shell side is built. It counts thirty-four `unsafe` uses on the main line where the ledger says thirty-six. And its list of things for a person names four items where the handoff names eight. Where they disagree I follow the plan, as the skill says, and I'll name every one of these in the report.

## 2. The create marker, whole or absent (minutes 8 to 14)

HOST: RFC 0260. A marker file. Why does that get an RFC?

GUEST: Because the create command promises that a folder is either finished or tells you how to clean it. The marker is how it knows. When you run `pnpm create`, a file named `.keel-create` lists what the run writes, and it's removed at the end. If a run is killed, the next run finds the marker and says what to remove. That promise was broken. The marker was made with an exclusive open and then a write. A kill between the two left a zero-byte marker. On a loaded machine a script showed it six times in three hundred.

HOST: So write to a temp file and rename.

GUEST: Close. Decision D262 wrote a part file and made the marker by a hard link, then removed the part. A link is atomic, so the marker is whole or absent. Then the reviewer, checkpoint 377, made a FAT disk image on the Mac and ran it there. FAT has no hard links. The link failed with "not supported", and create exited with an error where the old code had worked. That was blocking.

HOST: What did they find besides FAT?

GUEST: Two runs at once shared the one part name, so one could link the other's text. And a user's own file with that name in an existing folder got removed. Decision D266 patched each: write in place where links are refused, compare inodes after the link, refuse a part that's a folder. The next round wrote 2,200 interleavings of two runs without hard links. Then the conformance for two real runs failed three of three. A refused run was reported with the wrong code.

HOST: So the patches didn't hold.

GUEST: Four patches in a row each kept one sentence true by weakening another. The plan says that plainly at checkpoint 395. The cause was the shared name. Decision D278 reversed D262. Each run gets a private part name with a 16-hex-digit token. It creates that file exclusively, writes it, links it to the marker as the one atomic claim, then unlinks. No inode comparison at all. Conformance passed against the build with nothing weakened: forty pairs of real runs for each folder kind, one winner in every pair, no marker empty or foreign.

HOST: And then the second review.

GUEST: Found the worst hole yet, checkpoint 407. A run whose folder listing was empty could claim the marker after another run had finished and removed its own. Kill that late run right after its link, and you get a marker listing a finished project's files. The fix the error suggested would tell the user to delete their finished project. Reproduced in a scratch folder.

HOST: That's the kind of bug that ends up in a blog post.

GUEST: Which is why it went through a decision, D286. Right after its claim, a run judges the folder again on a fresh listing. If it finds another run's files, it removes its marker and is refused. If it passes, it appends one empty line to the marker. That line means "judged". A marker ending in it lists only that run's paths. The enumeration then ran with finished runs beside it: with hard links, 2,802 kills, 240 of them next to a finished project, every project kept. One honest limit: the late claimer can't be ordered from outside the process, so only the package's own tests prove that case.

HOST: When did it land?

GUEST: Checkpoint 429, merged at 018161f37. The first whole run was killed at its 1,500-second bound under a load between 27 and 50. That led to decision D296: a landing needs a quiet window. Running builders finish, only read-only agents start meanwhile, then one lane gets its whole run and its ledger. The second whole run was green: 108 tasks, the Postgres suite at 306 on Postgres 17, end-to-end in four apps, thirteen examples, the `keel test` sweep. The ledger changed in nine rows of the lane's, and seven items rose from example to probabilistic. None lowered.

HOST: And then FAT came back.

GUEST: It did, after the merge, found in the Linux container at checkpoint 459. On a FAT or exFAT volume, macOS writes a hidden twin file beside each file, named with a dot and an underscore in front. A killed run leaves its part file and the part file's twin. The marker's twin was already ignored. The part's twin wasn't. So the second create refused the twin as a stranger's file. A person on a FAT stick under macOS couldn't run create again after a kill.

HOST: Fixed?

GUEST: Built in a lane, `lane-owed-fat`, not merged. The spec now states what an empty folder may hold: a git folder, the two desktop index files, the volume-root system folders, part files, and the twins of those. Decision D307 judges names by kind. The volume-root names count only as folders, the index files only as files. A twin's twin is a real entry. With the existing-folder option, a file at a twin name of a path the plan writes is a collision. The image test found one more thing. macOS didn't overwrite a person's own twin-named file. It took the file for the path's twin and deleted it when the path was removed.

HOST: And where is it now?

GUEST: Checkpoint 469. Ready but for its whole run. Scaffold 628 tests, create-app 131 and check 4,941 pass on the Mac, and scaffold and create-app pass in the Linux container. Two whole runs, neither green, no ledger. The first, at a load up to 33, failed four files that pass alone. The second failed the dev refresh files, and they still fail alone. The lane touches no CLI file. That's the daemon.

## 3. Motion lands (minutes 14 to 20)

HOST: RFC 0252, motion. I've used Framer Motion and Angular's animation module. What's Keel's model?

GUEST: Motion is tokens, like colour and spacing. Durations, easings, keyframes, and a view token for page transitions. Elements declare enter and exit. A list can stagger. A dialog has an exit. The router does page transitions with the View Transitions API and a fallback. A visitor who asks for reduced motion gets less of it, and each frame callback carries a reduced flag. Framer Motion's component model is very pleasant to write. Keel's difference is that motion is judged at check: E1827 to E1831, page transitions capped at a thousand milliseconds, motion judged under every theme.

HOST: State?

GUEST: Merged, checkpoint 441, at e8fcd6cd9, with its ledger from a whole green run at a36cceb61. Forty-three minutes at a load of seven to nine. A `keel-motion` skill teaches it, at 1,468 of its 1,500 tokens, with its eval passing.

HOST: It took three builders, the plan says.

GUEST: Three. The first built half. The second, eighteen commits. The third, eleven. Between them, a persona review made one change I'm glad of. The dialog's exit as first written closed the dialog after the animation. Until then the page was inert and focus was nowhere. Decision D269: when `open` goes false, the dialog's `close` is called in the commit and focus moves. The exit plays on the closed dialog, kept visible by an attribute.

HOST: Did the break-it review find anything?

GUEST: Three majors, nothing blocking, checkpoint 416. An exiting row in a `For` list jumped to the end. The function that places nodes miscounted siblings, so a, b, c minus b rendered a, c, then the exiting b. Second, a closed dialog leaves the browser's top layer, so its exit played where the dialog sits in the document. On a scrolled page that's off-screen. Measured in Chromium on a page scrolled 2,000 pixels, the box was at minus 357. Now the exiting dialog is placed as a modal was, and the box matches the open one on every frame. Third, a theme could pass the thousand-millisecond cap, because the check read only top-level tokens.

HOST: How do you opt one link out of a transition?

GUEST: You couldn't. The review asked, and it was unspecified and unbuilt. Decision D295 named the option `pageTransition`, on `navigate` and on `Link`, carried through a guard's redirect. It isn't called `transition`, because that's already a style prop on every base element.

HOST: Cost in bytes. You promise that unused code doesn't ship.

GUEST: And the lane broke that promise, which the plan caught late. A test measures the bytes of an app that uses no motion. At checkpoint 423 I called its growth main-line growth. At 430 that was corrected: the same fixture built to 90,376 bytes on the main line and 96,318 on the lane. Five and a half kilobytes of motion runtime in an app with no motion. Decision D298 said fix it before landing, and the re-base didn't stand. The build's existing use flags now gate the motion runtime. The fixture is 91,363 now. About 260 bytes of hooks remain, which a runtime flag would remove. Golden-1 went back from 183,954 to 178,897 bytes of script. Evenly, which uses every motion feature, is unchanged.

HOST: And the whole run.

GUEST: Found one real failure the lane's own runs missed. A conformance file about the scheme script failed for static and client builds. The fixture's tokens held a motion token, and the restated clause ships the scheme script for any motion token. The clause governs, so a conformance writer made the two cases isolate what it says. That gave a rule for every lane, checkpoint 435: before its whole run, a lane's integrator runs the whole CLI conformance suite once, alone. That suite is where a kernel change meets the cases of every other RFC.

HOST: What's unverified?

GUEST: In a real browser: the shared-element naming, stagger timing, and cross-document view transitions. Evenly's motion end-to-end test runs in no CI job. Adding evenly to the built-smokes job is gate tooling, so the operator decides, and I recommend yes. And a minimal example with a scroll bar and a spinner is owed.

HOST: What's in the head script? Inline scripts and a content security policy don't mix.

GUEST: The script is an external file of 299 bytes, with nothing inline, 240 gzipped, plus a 55-byte tag. It reads the visitor's scheme and motion choice from a cookie and sets the page's motion attribute before the body, which Chromium confirmed. The break-it review called the cookie handling tamper-proof. Choices are removed with a zero max-age and an expiry in the past, both, because one test environment ignored the first. The script ships whenever the tokens hold any motion, keyframes or view token, and an app with none ships nothing.

HOST: And themes? You landed those the day before.

GUEST: Motion is judged under every theme, by check and by the render checks alike. A theme that slows a page transition past the cap is refused for that theme. A token set's base layer can't declare enter or exit, which decision D287 made a schema error. And E1829 maps to the accessibility criterion 2.3.3, which is level AAA.

## 4. Stored is not handled (minutes 20 to 25)

HOST: RFC 0261. Remind me what landed last time.

GUEST: RFC 0245. A result whose failure nothing reads is E1453 at check. A promise left as a statement's value is E1456. Keel has no fire-and-forget. The red team on that rule, checkpoint 374, showed you could get around both by storing the thing. A promise in an array read only through its length. In a set, a map, an object field. Passed to a function that ignores it. An async event handler object. A timer with an async callback. A cast to a function returning nothing. And the high one: a failed result read only through its length or `typeof` gave no error.

HOST: So the rule followed syntax again.

GUEST: Yes, and decision D264 closed it the other way. A stored promise or result counts as read only where its outcome is read. A raw listener in Host code gets one named owner, `out.task`. The refusal says what to write. That changes what authors write, so it went through an RFC with a break-it review of the design before any build. That review found three holes the text admitted. One was a circle: `ps` equals `ps` filtered by alive counts as kept in another place.

HOST: And when it was built?

GUEST: The rule found twenty-nine real sites in our own code, checkpoint 411. Nine in the channels library, four in golden-1, four in Postgres, four in tokens, three in jobs. Mostly a result read only by `.ok`, or dropped inside a `.then`. Two sites in the channels library had no honest form: a promise chain that serialised deliveries, and a supervised promise parked in a field. Decision D290: the rule stands, and background work is a queue drained by an owner. The channel stream became a per-stream inbox of steps, awaited by its live loader. One behaviour changed: membership and current-user checks now run when the stream takes a delivery, which is fresher.

HOST: The break-it review of the build?

GUEST: About 330 snippets through the engine, checkpoint 418. Blocking: `await Promise.all` over a map of saves, as a statement, gave nothing. That gap predates the lane; the main line's engine gave nothing for it either. A value still keeping a result where a statement ends is now E1453. The review also found the channel bound counted before deduplication, so one report of 257 keys ended every stores stream. That's fixed and stated.

HOST: You mentioned a stack overflow.

GUEST: Two. Checkpoint 436: the engine overflowed on our own evals folder. Playwright's `expect` type grows as it expands, so the walk that asks whether a type keeps a carrier never ended. D300 bounded it at five levels of one declaration. Then conformance found a second unbounded walk through parameters. Decision D301: every recursive walk in the rule ends by construction, with the five-level bound and a visited set over cycles. The spec said "at any depth" in places, and those sentences are restated.

HOST: Cost?

GUEST: The new pass costs 128 milliseconds on golden-1 and 199 on household, by CPU profile. Measured end to end at equal load, `keel check` was unchanged. It merged at checkpoint 448, at 4329f1815, from a whole green run at 3b699acbf. The ledger at that point held 3,543 items.

HOST: Then mutation found something, I read.

GUEST: In landed code. Checkpoint 452. A new property test showed that with three types naming each other, the answer depended on the order they were read. The function settling a cycle finalised a member twice. A program with three interfaces naming each other, reached through a fourth, passed with no E1453. After the fix it gets one. That merged at checkpoint 456, with a second lane at 457 adding thirteen cases over cycles of three in six orders. One thing to own: the RFC file's status line still reads "draft" although it landed.

HOST: What does a developer change?

GUEST: Read what you store. If you keep a list of jobs, await them or read their outcome. If work must outlive its caller in Host code, give it to `out.task`. On a server, a job or the request owns it. The `keel-errors` skill carries the rule at 1,100 of 1,100 tokens and its eval passes.

## 5. Mutation and CI (minutes 25 to 28)

HOST: Mutation scores. The definition of done asks for one.

GUEST: Checkpoint 451 ran them on the main line for the three landed RFCs. Scaffold 78.2 percent against a threshold of 70, runtime-dom 78.2, ui 75.8. Three couldn't run. The check package's dry run failed in Stryker's sandbox, because Stryker writes a no-check comment into every TypeScript file, fixtures included, and our check then reads those fixtures as app code and refuses them. The router's harness lost a file. Create-app had no config. So the stored rule and the marker had no score at the time they landed, and the definition of done asks for one. That's a fault in how I landed them.

HOST: And after?

GUEST: The harnesses are mended. Create-app's marker files went from 81.4 to 88.9 percent with new tests, the router's page transitions 80.9 to 85.5. The stall clock had started before an eleven-minute dry run, so check could never be mutated at the defaults; now it starts when the dry run ends. The stored rule scored 75.2 percent over 439 of 949 mutants in its ten smaller files. About 3,195 mutants in three large files are unmeasured, at one to six a minute. They're left to the nightly job and a quiet machine.

HOST: CI after RFC 0261?

GUEST: Run 46270035199, red in two shards, checkpoint 458. One was the known dev timing case. The other was mine: the marker's property kills the create process before every file-system call and checks the folder each time. On Linux two cases timed out at 120 seconds. I'd proven the landing on macOS only.

HOST: A hang?

GUEST: Slowness. The counter counted every file-system call from the child's start, so the module loader's reads were kill points too. 274 of 297. About 592 children per case. The counter now starts at the plan's first write: 23 or 24 points, about 46 children, under four seconds a case, with a guard that fails if the count drifts. `lane-ci-fix5` merged and pushed, checkpoint 459. The rule from it: a lane's new tests run once in the gate's Linux container before the merge. And it was that container run that found the FAT twin.

HOST: Is CI green at the head?

GUEST: The plan records no CI run after that fix. So I can say the fix is merged and pushed, and not that CI is green. The handoff still quotes twelve of thirteen from an earlier run, which lags the plan. Main-line `pnpm check` is green, pushed at 4eafbd5fe.

## 6. The boundary lane (minutes 28 to 39)

HOST: RFC 0251. The one everything waits behind.

GUEST: The server and browser boundary. Check judges what actually loads: a resolved graph of every file a deployable reaches, packages with their own capabilities gated, a record of what ships to the client, approvals per package and version. Built in a lane, `lane-r-boundary`, not merged. Device, head and images, and the sessions port all wait behind it.

HOST: Last time its CLI suite failed 341 cases.

GUEST: Re-based fixtures took that to 27 in thirteen files by checkpoint 359. Then the main line was merged in twice, with 30 and then 31 conflicts. The interesting part since then is two red teams and a break-it review.

HOST: Start with the first red team.

GUEST: About two hundred forms tried on the lane's CLI, checkpoint 409. Two highs. A plain package declared for the client imported the store and ctx packages with no dependencies listed. It reached the store registry, and check and build passed, because the import rule read only dependency fields. And `globalThis.document`, `self.document`, `globalThis.navigator` weren't judged like the bare names. Two mediums: files copied from the public folder skipped the boundary and the secret-value scan, so a file named as server-only in `public/` was served. And a plain file outside every module that a page imported shipped whole.

HOST: And the fixes?

GUEST: Decision D288, built at checkpoint 428, each finding reproduced first with the red team's own helper and now refused. A plain package's literal imports of a kernel package or library are E1178, in any form. Any kernel or library file a plain package loads is E1017 in every build and in dev. A member of the global object is judged as its bare name. The public folder refuses server-only names and secret values before anything is copied. The fourth one I narrowed instead of closing: making every file outside a module server-only would refuse identity files, token files, libraries' sources and one of the spec's own examples. A computed `import()` in a plain package is a stated limit.

HOST: The second red team?

GUEST: Every form of the first pass refused, checkpoint 433. A built server answered 404 to thirty-one probes, traversal forms included. Then a new high: the window and document are reachable from any DOM value. An element's owner document's default view, then location. An event's view. An element's owner document's cookie. A script element created that way. Check and build passed, against the spec's sentence that host code never reaches the global object. Mediums: a link in `public/` to a file outside the project got copied. So did a `.env` file, a renamed copy of server source, a folder named as server-only, and a plugin could move the public folder after the judgement.

HOST: Name-based rules lose to aliases. Every linter learns that.

GUEST: Which is why decision D299 judges by type as well as by name. An expression whose static type is the window or a document is the global object or `document`, however it was reached. That rule refused fourteen honest sites in our own code. Nine where Host code built SVG through the owner document, in the charts library and two chart examples. Two in the tables library reading focus. Three inside the sessions library's `unsafe` use. Decision D302: the rule lands, and Host code never holds a document. Host code gets `out.create`, which makes an HTML or SVG element in the mark's document and refuses the tags the kernel refuses elsewhere: script, iframe, object, embed, style, base, meta and the rest. That changes what a library author writes, so the operator is told.

HOST: What did the type rule miss at first?

GUEST: Position. It reported at the later read, not where the value was bound. Then a third look by type found more forms: nullable documents, shadow roots, an iframe's content window, a document made from scratch, an XML response. Casts and `any` there are E1757. What's left for a later RFC: `javascript:` and `data:` URLs in `href`, `src` and `action`, and navigation or exfiltration through a held element's click, an image source, or a form submit. Those aren't refused today, and I'd want an RFC, not a patch.

HOST: You mentioned the shells. Capacitor and Tauri.

GUEST: Two things on the lane touch them. First, a shell record. When Keel generates a shell's files, `.keel/shells.json` records each file's hash. A file Keel no longer generates is removed only while it still holds the recorded bytes. If you edited it, it stays. A frozen run that finds a difference says E1005. The break-it review called that sound. Second, decision D303. The structure rule for `unsafe` now follows what check judges: a package held to the host rules, which is any package outside the kernel set, may keep a host call in its `unsafe` folder with a justification. The two shells' reads of the page location went back under `unsafe`. The shells still fail check with forty-six more errors each, app-code rules on two packages not yet on the library format. That's recorded as the stdlib's fifth slice, not a landing blocker.

HOST: And the fix that check offers for a missing grant?

GUEST: E1172 now carries a fix that `keel check --fix` applies, including on a linked library. The conformance caught that it didn't reach check through a link at first: three cases failed and went back to the builder. That fix is what writes D309's lines.

HOST: What did it cost? You said last time check was two and a half to three seconds warm.

GUEST: That's where the lane hurt. Checkpoint 455, quiet machine: a dev refresh took 1.5 seconds on the lane against 450 milliseconds on the main line. A CPU profile showed the reached-set walk running three times per refresh through an uncached disk host. One walk through a cached host brought it to 568 milliseconds. Then plain `keel check` was about three times slower. A reach step ran an extra full check. Decision D305: the lane doesn't land with that. Account for the whole difference, share one parse and one type program, prove the diagnostics byte-identical, and aim within 15 percent.

HOST: Did it get within 15?

GUEST: No. Checkpoint 463, medians at load three to five. Golden-1 warm, 3,034 milliseconds on the lane against 2,049 on the main line. Household warm, 4,402 against 3,168. Cold runs, about the same ratio. `keel check` in JSON form was byte-identical in seventy-nine of seventy-nine comparisons. Decision D308 records the remaining 40 to 50 percent on a warm check as the RFC's cost. The fence over packages is 629 milliseconds of it on household, the reached-set walk 300, the standard sessions library judged as a library 200 to 400. I'm telling you it's slower and why. Whether it's worth it is for you to judge once it lands.

HOST: Bytes?

GUEST: The check package grew from 148.95 to about 168 kilobytes minified. Host globals and the host-value pass are 21.2 of that, the resolved graph 17.2, grants and approvals 10.5, the packages fence 8.4. Byte budgets are re-based at a landing by the operator's standing rule, and the handoff lists a look at check's size as owed.

HOST: The decision you flagged. Grants for the standard library.

GUEST: Decision D309. The break-it review of the lane, checkpoint 405, found a blocking contradiction. The RFC said an app using only the standard library writes nothing new. The code grants section made every app module grant `tools` and `unsafe` to Keel's own std packages. The apps gained sixty-six such lines: twenty-five in golden-2, twenty-two in household, thirteen in golden-1, five in evenly, one in sessions. Nine of them for a package the module doesn't even list. My first recommendation was to exempt Keel's own packages from code grants.

HOST: And you changed your mind.

GUEST: The fact-finding changed it. All nineteen granted std packages are marked libraries, outside the kernel set. An exemption would need a new notion of "Keel's own libraries", and that undercuts using the standard library to prove the library format. So D309 says an app grants `tools` and `unsafe` to the std packages it reaches, like any library. `keel check --fix` writes the lines. The RFC's sentence is corrected to say so, and the scaffold's output must pass check as written. I asked the operator twice and had no answer, so I decided so the lane could move. It stands unless the operator reverses it.

HOST: That's sixty-six lines of ceremony.

GUEST: Lines a tool writes and a reviewer reads. The cost is real: an app has to say what it trusts, including us. I'd rather that than a special case for the framework's own packages.

HOST: The second integration pass.

GUEST: Checkpoints 466 to 468. It found and fixed real faults. The Vite plugin resolved `require` with the import condition, so golden-1's api on Postgres stopped at start. Check missed packages a node deployable ships through its identity file. In the Linux container, check passed 5,315 tests and the compiler 1,498. Golden-1's built smokes passed. Golden-2's stopped on household's recording test. That was two faults. The test's, since the recorder starts in a task that never runs in a server render. And the build's: the sessions library made its put inside a task, whose work starts in a microtask, so stopping and reading in the same turn saw nothing. The put is now made at the error. The sessions library passes 1,193.

HOST: So what's left on the lane?

GUEST: Mutation on the verdict and rule files. The conformance suites alone. Built smokes whole. The whole run, not overlapping the twin lane's. The ledger. And the operator's confirmation of D309, which is decided and reversible. The whole run is where it meets the daemon.

## 7. Parked lanes and the machine (minutes 39 to 43)

HOST: The lanes behind it.

GUEST: Device capabilities, RFC 0256, built in a lane, reviewed and fixed, parked. Viewport and layout values, share, screen and wake lock, with the shell side for Capacitor and Tauri. Its break-it review had a blocking finding that was the boundary's 1149 again: `globalThis.document.hidden` slipped past. And majors I learned from: layout values arrive after an observer and a frame, not in a microtask, so the first paint shows nothing, and the spec now says so. Media queries in `rem` measured against the root font size where CSS uses sixteen. No Gradle, Xcode or cargo build was run, and no real device. Eight things only a real device can settle are listed, from Safari's back-forward cache to wake lock in an iOS home-screen app.

HOST: And the simulation? I test against it.

GUEST: The review listed ten ways the simulation is kinder than a platform. A wake lock the platform drops, a share sheet that refuses, a layout that arrives late. Some of those it now scripts: the simulation can drop a wake lock and refuse a sheet on cue. One behaviour changed when the lane took its base: each device source starts in a task of the reading scope, so a page that reads the viewport is served as an island. The spec states that now.

HOST: Head and images?

GUEST: RFC 0257, the page head: description, canonical, robots, a social card. RFC 0258, images: reserved space, lazy by default, WebP variants built with sharp, metadata stripped but the colour profile. Both written, reviewed, their conformance written, nothing built. A persona review caught a blocking type mismatch between them: the head's card image didn't accept the image RFC's type. Fixed in the text. They build after the boundary and device land.

HOST: Any security in images? An SVG is a document.

GUEST: Yes. An SVG with a script, a foreign object, an event attribute or an external reference is E1837, and SVG files under the assets path are served sandboxed. A blank computed `alt` text joins the render checks, and `decorative` is the one way around it. The build records whether sharp and libvips were loaded, and records them as absent for a build that loads neither. All of that is text and conformance, not code, until the build.

HOST: Sessions.

GUEST: RFC 0248, recorded bug reports from real use, not sign-in sessions. Built in a lane against an older design. A persona review found the archive drivers read the environment and made a real ctx of their own, so their effects bypassed the app's ctx, the simulation and the grants. Decision D289 redesigned it. Drivers take the env and ctx they're given, the multi-user test harness leaves the package, and an upload redacts strings by default: a string leaves the browser only where a schema exposes it. That changes what leaves a user's browser, so the operator was told. The build list is about sixty files changed. It ports after the boundary.

HOST: And the daemon.

GUEST: Checkpoint 469. The system's file-events daemon has been up five days and holds a whole core at 100 percent, with the load at three and nothing of ours running. File-change notices are late for every lane. The dev refresh tests fail alone. No whole run on this machine can be green until it's restarted, and that's a person's job, since it's the operating system's process. The twin lane waits for it, and the boundary's integrator will meet the same thing.

## 8. Skills, evals and process (minutes 43 to 45)

HOST: Skill evals. You run sixteen skills through a model and check the answer?

GUEST: Yes. At checkpoint 383 six of sixteen passed. The cause, checkpoint 385: every eval's token limit dated from when its spec was written, while the docs check's targets had been re-based since. Some expected strings were stale idioms. Nothing ran the evals in CI, so they went stale unseen. Decision D272: one table holds a skill's token limit, `tooling/skill-targets.ts`, and the eval reads it. D274: an eval prompt asks for the task that needs the knowledge, never names the expected string. All sixteen pass, checkpoint 396. A new rule: a skill change lands only after its eval ran.

HOST: Anything bad?

GUEST: The eval runner calls the model's command line with permission prompts off and tools on. Twice a model wrote files into the tree. Once it was a whole library in a fixtures folder, which then broke the ledger check on the main line. The recommendation to the operator is skill evals with no tools. It's waiting.

HOST: Process lessons, briefly.

GUEST: Three. A landing needs a quiet window, one lane at a time. A failure blamed on load is checked on a quiet machine first, because twice in this range "load" hid a real regression. And a lane's new tests run in the Linux container before the merge. The other rules stand: processes are waited on by id, and agents stop only what they started. We found four parentless processes from an approvals test and four stale servers from the twenty-seventh, and stopped them. The approvals test's leak is a fault to fix.

## 9. Quick-fire (minutes 45 to 47)

HOST: Ledger clauses?

GUEST: 2,101 at the head, up from 2,021. Accessibility items 748, up from 680. That's `ledger.json`, dated the twenty-ninth.

HOST: Unsafe count?

GUEST: Thirty-six in the ledger, unchanged. The boundary lane adds eight, each to be justified at its merge.

HOST: Spec sections conformance-covered?

GUEST: Eighty-five of 160 kernel and std sections. Sixty-four implemented, eleven proposed.

HOST: Standard packages on the library format?

GUEST: Twenty-three of twenty-six. The two shells fail check with forty-six app-code errors each. That's the next slice.

HOST: Can the end-to-end verbs read an animation?

GUEST: No. They read no attribute, animation or platform call and emulate no media, so motion's browser cases drive Chromium directly on a built fixture. A gap to weigh later.

HOST: What does a detached scope do with a task?

GUEST: No sentence says. Two conformance cases were removed for want of one. It's on the owed list.

HOST: A whole run's end-to-end step without Postgres?

GUEST: Fails two cases in golden-1 and household. The recipe now says start Postgres first, as CI's built-smokes job does.

HOST: The tables library's focus?

GUEST: The old read never matched under the test DOM and always took focus. The new one climbs through shadow hosts to the topmost element. It hasn't been run in a browser.

HOST: Temp folders?

GUEST: A line on the list: 137,000 leftover folders, 45 gigabytes.

HOST: The `keel` binary name?

GUEST: A person's decision before npm. Another product ships a global `keel` binary.

## 10. The honest state, and what is left (minutes 47 to 50)

HOST: Sort it.

GUEST: Merged since last time: the CI fix with Node 24 in CI and thirteen shards, the create marker RFC 0260, motion RFC 0252, the stored-is-not-handled rule RFC 0261, the cycle fault fix, mutation harnesses, the inspector fix, one table of skill limits with every eval passing, and the Linux fix for the marker test. Built in a lane, not merged: the boundary, RFC 0251, in its second integration pass. The `create-app` fix for FAT twin files, ready but for a whole run. Device capabilities, parked. Sessions, built against an older design and redesigned. Designed, nothing built: head and images, each with conformance written, and the Node 24 floor, RFC 0259, waiting for a go. Reserved, not written: design mode in dev, RFC 0253, and the browser tool, RFC 0250. Planned with no number yet: the library look, and an RFC for `javascript:` URLs.

HOST: What needs a person?

GUEST: Restarting the daemon. A go on Node 24 as the floor. A worker of its own for the dev timing files. Evenly in CI's built smokes. The evidence check in `pnpm check`. No tools for skill evals. The licence and the binary name. And confirming or reversing the decisions that stand, D309 first.

HOST: And before public?

GUEST: Land the boundary, then device, head and images, then sessions. A green CI run on the head and one whole gate run. Then the freeze, the end-user findings, the docs sweep and the site. I said last time that a green run on one machine proves little. This time one machine couldn't produce a green run at all, and I'd rather wait for a person to restart it than call a red run green.

HOST: Then I'll come back when the boundary's in.

GUEST: Bring something with a document in it. Host code can't hold one any more.
