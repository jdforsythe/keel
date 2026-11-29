# Keel, the updates of the twenty-ninth

covers-from: 3ed876aba
covers-to: fd21f04a3

A two-voice updates episode written with the `keel-podcast` skill in its updates mode. It covers the main line from `3ed876aba` to `fd21f04a3`, the evening of the twenty-eighth of November 2026 to a few minutes after midnight on the twenty-ninth, and repeats nothing from `keel-updates-2026-11-28.md` beyond a recap. The host is the same senior architect; the guest is Keel's creator. Every state claim is read at `fd21f04a3` from `tasks/0963-to-p1/PLAN.md` (checkpoints 358 to 396, decisions D258 to D279), `docs/HANDOFF.md`, `tasks/0963-to-p1/red-team-floating.md`, `docs/rfc/0259-node-24-floor.md`, `docs/WORKFLOW.md` and the commit log. "Merged" means on the main line; "built in a lane" means on a branch, not merged; "written" means an RFC or conformance with nothing built; "unverified" means nothing has run it yet. About 46 minutes at 150 words a minute.

## Cold open (minutes 0 to 1)

HOST: Last time you ended on red CI, a fix lane running, and a guess about a flaky test that you said was only a guess. Was it right?

GUEST: No. I guessed a port taken by another process. The real cause was a test that looked for the three characters "302" in a page body, and the page carries a random security nonce that sometimes contains "302". I'll tell it properly in a minute, because it's a small story with a large lesson.

HOST: And CI?

GUEST: Twelve of thirteen shards green at one point in this stretch. The thirteenth is red on two timing cases, the red repeats, and what's left is a question for the operator. Most of this stretch is not code on the main line. It's seven lanes of RFC work in branches, three reviews that broke designs before they shipped, and every skill eval run for the first time in weeks, with ten of sixteen failing. I'll be careful about which of those things landed and which didn't, because most of them didn't.

HOST: Then let's start with what landed.

## 1. What became of last time's open items (minutes 1 to 8)

HOST: You left a list. CI fix lane first.

GUEST: Merged. That's `lane-ci-fix3`, checkpoint 359, at the top of this range. The installed-library smoke now runs its fresh library and app with the frozen mode off, since a fresh copy has nothing to compare against. Each app's tests derive the standard library's manifest file into a temp folder instead of reading a committed copy. `keel dev` tells the plugin before it starts listening that it owns the route table, so one evaluation serves each edit. The evaluation bundle builds a source map only when a refusal needs one. The plan measured about 0.4 seconds per edit on four CPUs in a Node 24 container. Thirteen shards, the CLI in nine parts, each about fifty-five percent of its time limit. And CI, the gate and its slow container all run Node 24.

HOST: The Node 24 decision. Did the floor move?

GUEST: The runners moved. The floor didn't. The floor lives in a lot of places: every `engines` field, the error a created project gives on an old Node, the Dockerfile base, the sqlite storage check, sentences in four spec sections and their conformance. The agent tried that as one bulk edit and the permission system refused it. So it's written as RFC 0259, "Node 24 is the supported floor", on the main line, status draft. It lists each place and the new text. It waits for the operator's go. With it, a small wait in the evaluator's bootstrap that only Node 22 needed is removed.

HOST: So today a created project still says twenty-two?

GUEST: Yes. A created project says 22.15 or later, while nothing Keel runs proves Node 22 any more. The RFC's own problem statement says that: three floors, none of them proved. That's the reason it's owed.

HOST: The flaky inspector test.

GUEST: Checkpoint 370. The test runs the inspector end to end and checks that the page body leaks no redirect status, by checking that the body holds no "302". The page has a content security policy nonce: sixty-four random hex characters. "302" appears in about one and a half percent of bodies, and the plan measured four point four percent of runs failing. The app gave the same answer every time. Under load more runs happen, so more of them fail, and it looked like a load failure.

HOST: And you'd blamed the port.

GUEST: I had. A conformance-writer fixed the check to strip hex runs before it looks, as a neighbouring line in the same file already did. Merged at checkpoint 371, three runs passing. The lesson I take: "fails under load" is a description, never a cause. I had written it down as a cause.

HOST: The create command's marker. Last time you said a kill could leave it empty.

GUEST: That became an RFC of its own, 0260, and it's the first review story of the episode. It isn't merged. Let me park it for segment three.

HOST: What else was on the owed list?

GUEST: Two standard-library offline properties that waited a fixed count of microtask turns. A fixed count is a guess about how many steps the work takes. Both now wait on the simulation run itself, merged at checkpoint 373, 137 tests passing. The offline conformance had the same habit in its shared fixtures. That was a conformance-writer's job, and it merged at 375: cases whose work ends by itself wait on the run, and cases held on a gate the test controls keep their count. Seventy-six passing.

HOST: The parked promise in the end-to-end fixture.

GUEST: That one got more interesting. A lane looked at it at checkpoint 372 and found it wasn't deliberate. Then at 373 the plan says it stays, because every plain way of writing a promise-returning listener in that kind of mark is refused, and the spec names no owner for it. The fixture had invented a shape the rule happened to accept. That raised a question nobody had asked: what else does the rule accept that it shouldn't? I sent a red team. That's segment four.

HOST: The skill split you promised.

GUEST: Merged. A new skill, `keel-proofs`, takes exploration, simulation and proof out of `keel-testing`. It was 2,169 tokens against a target of 2,250, every example in it was run, and its codes were stated from the spec alone. What the merged lane didn't run was the other skill's eval. `keel-testing` then failed its eval, at 2,407 tokens against the eval's limit of 2,000, and its answer didn't use `settle`. A second lane trimmed it to 1,989 and showed `settle` in use. The rule written from that, checkpoint 379: a skill change lands only after its eval ran.

HOST: The gate proof and the evidence check?

GUEST: Still owed. Nothing in this range runs one whole `pnpm gate`, and whether `pnpm check` runs the evidence check is still the operator's call. I'm not going to dress that up.

HOST: The road-to-public list. Did it keep up?

GUEST: It didn't change in this range at all. It still says the evaluator is on the main line with CI pending, and motion is "next". The plan is ahead of it. When the two disagree the plan wins, and I'll say so in my report.

HOST: The end-user findings?

GUEST: By state, the same as last time, because nothing in this range closed one. Open and marked next: the library trust holes, the paper cuts from both reviews, a library's publish story, and the persona reviews not yet run. The boundary RFC in its lane is still the partial answer to the trust holes. Nothing new there is merged.

HOST: One thing I saw in the log. Worktrees deleted.

GUEST: Checkpoint 373. Twenty-five finished worktrees, each looked at first: clean, nothing unmerged, branches kept. Four were kept: this podcast's, the sessions lane with 44 unmerged commits, the app trials and one more. It's housekeeping, and on a shared machine housekeeping matters.

## 2. CI: two real bugs and one honest red (minutes 8 to 13)

HOST: Tell me how CI went from red to twelve of thirteen.

GUEST: Checkpoint 360. The first run on the resumed head went red in shards ten and thirteen, at the browser step, before any test ran. The shard plan asks vitest to list each shard's files. For a config that names projects, vitest prints the project's label in square brackets before the file. Our script kept the label. Then a function that decides whether a file drives a browser tried to open a path that began with a bracket. No such file.

HOST: A parsing bug in your own tooling.

GUEST: Yes. Fixed by removing the label from a listed file. And beside it, a worse one. Two packages, ctx and the compiler, had their own `exclude` setting in their vitest config. A project's own exclude replaces vitest's defaults; it doesn't add to them. So `node_modules` was no longer excluded. Killed runs had left temp projects inside the test folders, each with its own `node_modules`. A listing walked all of them and ran out of memory. On my machine a local whole run had the compiler exit with code 137, one task of 107 failing, and I hadn't connected that to config.

HOST: The fix?

GUEST: Both configs spread vitest's default excludes and add their own. The listings then counted 161 and 64 files, equal to the tracked files. The leftover temp folders are still there, from the twelfth to the seventeenth of November. The plan says not removed. They're ignored by git and now ignored by vitest.

HOST: Then the next run.

GUEST: Checkpoint 361, run 46212889804. Twelve of thirteen green. Shard eight red in one conformance file, the evaluator's "state does not cross evaluations" file, the cases under `keel dev`, two of them. The assertion got undefined where it expected a number. The file had passed in the local whole run.

HOST: And you didn't guess this time.

GUEST: A lane diagnosed it. Checkpoint 362. No edit is lost. What happens is that one refresh under `keel dev` takes 450 to 650 milliseconds idle and 1.9 to 3.1 seconds when the CPU is contended. The spec says 2 seconds. The lane reproduced it on my Mac with `taskpolicy` and its background flag, which runs a process at low priority. Under that, the refresh misses its bound, and the test reads before the view is written.

HOST: Where does the time go?

GUEST: Idle, the plan breaks it down. The esbuild bundle from scratch, 150 to 280 milliseconds. Setup, 100. The fresh evaluator child, 130 to 250. Cache and deploy files, 70.

HOST: So you made it faster.

GUEST: I tried the cheaper path first. Decision D258: keep one incremental esbuild context alive across a `keel dev` session's refreshes, measured under the same constraint, and don't touch the two-second clause. Checkpoint 364 has the result. Idle went from 431 to 465 milliseconds down to 403 to 428. Contended went from 2,434 to 2,625 down to 2,248 to 2,487. The views were byte-equal. About eight percent.

HOST: Why so little?

GUEST: esbuild caches no plugin result. Our plugin's load callbacks still run for all 1,442 inputs on every refresh. So the expensive part stays. Decision D260: the commit stays on its lane, unmerged. Complexity for eight percent wasn't worth it. The two-second clause stands.

HOST: So CI stays red.

GUEST: Shard eight stays red, and the re-run at checkpoint 366 was red again, so it repeats. What's left is a question I put to the operator in conversation: should CI run the `keel dev` timing files on a worker of their own? That's gate tooling, and gate tooling is the operator's call. Until there's an answer, the red is the clause measured on a contended four-core runner.

HOST: Let me push. Couldn't you widen the bound for CI?

GUEST: I could, and I won't. A bound that only holds when the machine is quiet isn't a bound. Either the refresh gets faster, or the timing runs where timing means something. Changing the clause to fit the runner is the move I've told agents never to make.

HOST: Anything left from the fix lane?

GUEST: One unknown. At two CPUs, one run of the refresh test failed its second edit, the revert, with the views written in about forty milliseconds. Checkpoint 359 says cause unknown, and it still is.

HOST: Did you push in this stretch?

GUEST: At checkpoint 376 `pnpm check` was green on the main line and I pushed. Before that, pushes waited for a batch, since a push cancels the CI run in progress.

## 3. A marker, written whole (minutes 13 to 19)

HOST: RFC 0260. Remind me of the problem.

GUEST: When the create command makes a project, it writes a marker file listing each file of its plan. If the run is killed, the next run reads the marker and knows the folder is half made. The marker was written with an exclusive create and then a write. Killed between the two, you get an empty marker. The plan has the numbers at checkpoint 367: a script showed six of three hundred empty at a load of fifty-six. The kill-sweep test itself had passed fifty-two loaded runs, which is why it hid.

HOST: The usual fix is write to a temp file and rename.

GUEST: Right, and that's where the trouble starts. A temp name inside the folder leaves an unlisted file if the kill comes before the rename. A temp name outside breaks the rule that the command writes only inside the folder. Decision D262 chose a shared temporary name inside, `.keel-create.part`: the rules ignore it, a later run removes it, and the marker is made by hard-linking the part to the marker name and then unlinking the part. So the marker is whole or absent.

HOST: Built?

GUEST: Built at checkpoint 372, ten of ten kill sweeps under load, conformance written and passing at 376. Then a reviewer who tries to break things. Checkpoint 377: no-ship.

HOST: What broke?

GUEST: The blocking one: hard links. On a volume with no hard links, a FAT-formatted drive for example, the link call fails with "not supported". The reviewer showed it on a FAT image: the command exited with an error where the old code worked. We'd made create fail on a USB stick.

HOST: And the major ones?

GUEST: Two runs at once. They share the one `.part` name. So one run can link the other's text, a marker missing its own paths, and unlink the other run's part. And a user who happened to have a file of that name in an existing folder would have it removed, while the spec only described it as a leftover.

HOST: So you patched.

GUEST: Four patches, decision D266. Where linking is refused, write the marker in place with exclusive create, and say in the spec that the promise holds only on volumes with hard links. Keep the part open and, after the link, compare the marker's inode with its own; on a mismatch, refuse and remove nothing. Remove any `.keel-create.part`, whoever made it, and refuse a folder of that name before writing. And undo removes only what the run made.

HOST: Did that hold?

GUEST: It was built at checkpoint 387, with care. The lane enumerated the interleavings of two runs: 614 with hard links, 2,200 without. One owner each, never the other run's text. But a marker was seen empty in 126 of them, where one run links the other's file before it's written. On FAT an empty file's inode number changes once it's written, so the comparison had to re-read at each check. The conformance at 391 ran on a real FAT image and ran 240 real pairs of runs. One exit zero and one exit one in every pair.

HOST: That sounds like it held.

GUEST: Then the two-runs conformance failed three of three at checkpoint 395. A refused run was reported with the wrong code, because the other run's marker had a second link while its part existed, and our symlink-and-link check read that as a link out of the folder. And a refused run could, for a moment, own a marker listing its own plan.

HOST: Five patches now.

GUEST: That's when I stopped patching. Decision D278 reverses D262. Each run uses a name private to it: `.keel-create`, then a token, then `.part`. Exclusive create, write, link to the marker name as the one atomic claim, unlink. No inode comparison at all. A marker is never empty and never another run's, with one run or many, on a volume with hard links. The rules ignore every part file of that pattern, and a run removes them. The error for a marker left behind now says its run may be stopped or still running, and its fix says to make sure none is running before removing the files.

HOST: Why did it take five rounds?

GUEST: The plan's own words are that four patches in a row each kept one sentence true by weakening another, and the shared name was the cause. Every fix was a fix to a symptom of two runs sharing one name. I'd rather have seen that at the second patch.

HOST: State?

GUEST: Built in a lane, being rewritten to the private name. The conformance written against the shared name has to follow. Then a second review. Not merged.

HOST: Is it worth this much for a marker file?

GUEST: The marker is what lets a second run tell a half-made folder from a finished one, and the create command is a stranger's first contact. If that first contact can leave a folder the tool misreads, the rest of what we say about correctness sounds hollow. So yes.

## 4. Stored is not handled (minutes 19 to 27)

HOST: The red team. You said the fixture's shape made you ask.

GUEST: Yes. RFC 0245, which merged last time, has two rules. A failure nobody reads is an error, E1453. A floating promise is an error, E1456. The red team, checkpoint 374, ran forms through the check engine over in-memory files, the same engine `keel check` calls. The finding: storing is a way around both rules.

HOST: Give me forms.

GUEST: Push a promise into an array, and read the array only through its length. No error. Add it to a Set and read the size. Set it in a Map. Assign it to an object field nobody reads. Put it in an exported array nobody reads. Assign it to a `let` and read it only through `typeof`. Pass it to a function that ignores its argument. Write an async `handleEvent` as an object method, which passes, while the same body as an arrow property is refused. Give an async callback to `setTimeout` or `setInterval`, whose parameter type the rule doesn't read. All pass.

HOST: For a promise, the runtime still reports the rejection.

GUEST: Right, and the red team rated those medium for that reason: an early warning missed. The high one is the Result. A failed `Result` pushed into an array read only through its length passes with no code. A field of an object handed to a function that ignores it. A `let` read through `typeof`. No runtime ever reports a Result. It's a value. If check doesn't catch it, nothing does.

HOST: So the rule asked whether a name was read, not whether the thing was.

GUEST: Exactly the finding. The binding had a read. The failure didn't. And the third question: what does an author write for a raw listener in a mark that has to await? The spec didn't say. The error message named the form and no remedy, and `keel explain` showed the statement form, `save()` becoming `await save()`, which isn't the form an agent meets. The agent reads every word, finds nothing to do, and invents a shape. That's what the fixture was.

HOST: Decision?

GUEST: D264. It changes what an author writes, so it stands only unless the operator reverses it. RFC 0261, "stored is not handled". A stored promise or Result counts as read only where its outcome is read: awaited, its `ok` or `error` read, or given to an owner. A raw listener in a mark gets one named owner. And the refusal says what to write.

HOST: What did the first draft say?

GUEST: Checkpoint 379. A name, parameter or field typed as a promise, a Result or a collection of them is a place, and a place needs a use in one of seven reading positions. Awaited. Its `error` read. Returned. Given where the parameter's type keeps it. Kept in another place. Iterated or destructured. A callback that reads the element. A carrier handed to `unknown` or `any` is refused at the argument. The owner for work in a mark is `out.task`. Decision D267 took the writer's six recommendations, `out.task` over an alternative called `out.listen` among them.

HOST: Cost to existing code?

GUEST: The plan counted by grep: twenty-two typed places to read in existing code. Three in the Postgres library, three in channels, four in the household app, and the rest one or two each. A grep, not a build.

HOST: And then someone tried to break the draft.

GUEST: Checkpoint 382. Three holes the text admitted. First, an uncalled reader. You write a function that would read the array, and you hand the function itself to `unknown`, or write it as a literal, and never call it. Second, a circle. `ps` equals `ps` filtered by alive. "Kept in another place" was satisfied by keeping it in itself. Third, destructuring or a callback with nothing judged. Destructure the length out of the array. Or call `every` with a callback that returns the element without reading its outcome.

HOST: Those are what an agent under pressure writes.

GUEST: That's why the review uses personas, including an agent form. Then a major: a promise inside an object-typed parameter, a prop or a signal passed, since only a direct parameter was a place. Three messages named the wrong remedy. And the rule refused honest code: assigning a function to a const and awaiting its call, or a protected field drained by a subclass.

HOST: Decision?

GUEST: D270. Every fix goes into the text. The object-parameter hole is closed, not listed as unsupported, wherever it can be stated so an author predicts the result from the page. That last clause is the test. If an author can't predict it from reading the spec, we don't close it with a clever rule; we list it as not held, with its reason.

HOST: What's in the amended rule?

GUEST: Checkpoint 386. A new section, k.given. A function is used only where it's called, returned, exported, bound to a used name, or given to a function type. Reads are a least set, so a cycle of moves reads nothing. Destructuring counts only when a bound name is itself a place. Places include each promise or Result property of an object-typed parameter, props included, and signals and computeds. And there are separate messages for an export, a parameter, a listener and a timer.

HOST: And what isn't held?

GUEST: Stated with reasons. A collection property of an object-typed parameter. A Result in store state. An object other code made. Non-private fields of exported classes. Kernel or npm callees. Awaiting only the first element, or pushing after the drain. An exported reader never called. A parameter handed on in a call cycle. I'd rather name eight things the rule doesn't catch than claim it catches everything.

HOST: Conformance?

GUEST: Written at checkpoint 392. Sixty cases that must be refused, thirty-six that must be accepted, sixteen not held, eighteen properties, thirteen for host work, two for explain. About a hundred and forty-five. Twelve existing files updated, and the end-to-end fixture rewritten in its honest form, which stays red until `out.task` exists.

HOST: Do they pass?

GUEST: The refused cases fail, because the rule isn't built. The accepted and not-held ones pass today, except three that need `out.task`. Decision D275 settled what was vague: an ambient declaration is no place, a collection never stored into isn't reported, a `void` on a stored promise is one error, a `let` typed `unknown` is refused at the assignment. The writer also found something unrelated. Some existing conformance cases about plain npm type files are vacuous: an in-memory `node_modules` type file doesn't resolve, so they test nothing. That's owed to a conformance-writer.

HOST: And the build?

GUEST: A builder is on the lane. Nothing of RFC 0261's rule has run. Every claim I've made about it is about text and tests, not about check behaving that way. It's written, with conformance written, unbuilt.

HOST: There's a budget problem, I'd guess.

GUEST: The floating section has four tokens of its section budget left. That's a number from the plan, and it means the next sentence in that section moves something out.

## 5. The skill evals (minutes 27 to 31)

HOST: You ran every skill eval. Why weeks between runs?

GUEST: Because nothing made us. Checkpoint 383. Each eval gives an agent the skill and a task, checks the answer for expected strings, and checks the skill against a token limit. Sixteen skills. Six passed. Ten failed. Seven were over their token limit. Some answers lacked expected strings. `pnpm check` enforces token targets in a different file, the docs check, and nothing runs the evals in CI or the gate. CI's weekly eval job runs with no model at all. So they went stale and nobody saw.

HOST: Which side was stale?

GUEST: A diagnosis lane answered that, checkpoint 385. Both tools estimate tokens the same way. Every eval limit dated from the commit that wrote its spec, the sixth to the nineteenth of November. The docs-check targets had been re-based from the twenty-fifth on. So the eval limits were stale for six skills. One skill had grown twelve tokens past a limit with no docs-check target. Two expected strings were stale: the module contract had replaced them. One expected string was never in its skill. The rest were strings present in the skill that one sample didn't produce.

HOST: The fix?

GUEST: Decision D272. One home for a skill's token limit: now a table called skill targets, read by the docs check and by the evals. Stale expectations follow the skill's present idiom. And a miss that repeats in two more runs is a fault of the skill or the prompt, fixed there, never by dropping the expectation. Merged at checkpoint 390. Twelve of sixteen passed.

HOST: And four still failed.

GUEST: By the eval's design. The client skill's eval checked for a code and a plural helper that its prompt never asked about, three of three. The errors eval expected a flag pattern while answers used catch and rethrow. The library eval's agent wrote files and answered with a summary. The package-dev eval matched "changeset" by case. Decision D274: an eval's prompt asks for the task that needs the knowledge, never names the expected string, and asks for the code in the answer. A string the task doesn't need goes to an eval whose task does.

HOST: Catch and rethrow, isn't that what the errors skill teaches against?

GUEST: Yes. Catch and rethrow is refused by E1452. So the errors prompt now says the code must pass `keel check`. That's the honest way to ask for it. Merged at checkpoint 396. Two expectations widened. All sixteen pass, three of three each.

HOST: All sixteen pass now. Does anything keep them passing?

GUEST: No. The plan owes either the evals in `pnpm gate` or a check that the two limits agree, and now there's one table, so they agree by construction. Running them in the gate is gate tooling, the operator's call.

HOST: There was a second operator question here.

GUEST: Yes, and I think it's the more important one. The eval runner calls the Claude command line with permissions skipped and tools on. That's how one eval wrote a scratch folder into the tree. An eval answers a question; it has no business writing files. The proposal is to run skill evals with no tools. It changes how a tool runs on the operator's machine, so it's theirs to approve.

HOST: Two new skills got proposed too.

GUEST: Decisions D276 and D279. Motion gets its own skill, `keel-motion`, and device capabilities get `keel-device`, because every existing skill is at its target and the guidance has no room elsewhere. Both are decisions; neither skill exists on the main line.

## 6. Motion (minutes 31 to 35)

HOST: RFC 0252. Where is it?

GUEST: Built in a lane, mostly, and not merged. Three builders so far. The first got tokens, forms, CSS, motion style props, appearance motion, frames and the reduced-motion cookie, with twelve conformance files passing and four on disputes. The merge of the main line put five spec sections over the section budget. Decision D265: motion's clauses move to a section of their own, k.motion, rather than trimming the others.

HOST: And a design review in the middle.

GUEST: Checkpoint 381, a persona review of the design. Keep building, with changes. The finding that mattered: the dialog exit as written left the page inert, with focus nowhere. Here's why. A dialog that plays an exit animation has to stay visible while it plays. The written form kept it open while it animated. An open modal dialog makes the rest of the page inert. And focus can't return to the page while the page is inert.

HOST: So for the length of the animation, nothing works.

GUEST: And if the animation is cancelled or never ends, longer. Decision D269: when `open` goes false the dialog's `close` is called in the commit, then focus moves, and the exit plays on the closed dialog, kept shown by a data attribute. An exit ends at its animation's end or cancel, or after delay plus duration plus one frame. Contrast and motion checks run under each theme. Page transitions over a second are a format error.

HOST: Did you take every recommendation?

GUEST: One not. The review suggested collapsing frame loops under reduced motion. A frame loop is a clock, and code that reads time shouldn't stop because a user asked for less motion. Instead, its step function receives a `reduced` flag and the code decides.

HOST: Then the second builder.

GUEST: Checkpoint 393, eighteen commits. k.motion holds thirteen clauses and no section is over budget. Built: enter and exit, stagger, inert handling, the exit time limit, the dialog exit in D269's form, page transitions through the router with a back type and a fallback, shared-element naming, a head script of 299 bytes, the one-second cap, the reduced flag. Suite numbers from the plan: runtime-dom 710 passing, router 857, compiler 1,428, server 1,985, ctx 370, testing 1,208. The ui and check packages had one and four failing, on conformance owed.

HOST: Has it run in a browser?

GUEST: No. That's the honest part. Our tests run in happy-dom. Animation timing, view-transition naming, focus on dialog close, the fallback, the CSS rule for an exiting dialog: no browser has confirmed any of it. A run in Chromium is on the third builder's list with the remaining render checks, motion in the base and look sets, the skill and the walkthrough proof. Until that run reports, the dialog fix is a correct design on paper.

HOST: Byte cost?

GUEST: Seven budgets over on the lane, to re-base at its merge. The check package at 141,918 bytes gzipped is the largest. My standing rule is to re-base an overrun at the merge and record it, and do one trim review before public.

## 7. Device, share and screen (minutes 35 to 38)

HOST: RFC 0256. Why does it exist?

GUEST: Because the boundary RFC refuses browser globals in app code without a seam. Without a library for clipboard, share, media queries, observers and the like, an ordinary modern page needs `unsafe`. The road-to-public list calls it required before public.

HOST: State?

GUEST: Conformance written from the spec at checkpoint 368. Sixteen clauses of std.device in eighteen files, eleven of layout, thirteen of share, thirteen of screen, and a few in the kernel. Eight sentences were too vague, and the writer chose a reading for each. Decision D263: the builder states each reading in the spec as the conformance has it, unless another sentence contradicts it.

HOST: And a design review.

GUEST: Checkpoint 380. Keep building, with changes, decision D268. The one I'd single out: page visibility and wake lock commit in the event's own task, not on the next frame. A first read's value arrives in a microtask after the read. Clipboard and share need a user gesture, and the rule for that reads the browser's user activation. Wake lock follows page visibility. The iOS limits are stated in the Capacitor rows: no element full screen, no vibrate, wake lock unavailable. `pulse` returns nothing and is the one act with no Result.

HOST: Why the event's task?

GUEST: The plan records the rule, not a reproduction, so I'll keep to that: visibility changes are committed where the event fires, not deferred to a frame. A page that's hidden is the case a visibility signal exists for.

HOST: Built?

GUEST: Built in a lane at checkpoint 389, with the review folded in. It merged the boundary lane, not the main line, because the context's origin value exists only on that lane, and the main line gave seventy-four conflicts that lane still settles. So device lands after the boundary. Four clashes with kernel rules, decision D273: two error messages reworded to fit the check's eighty-nine-unit clip; the device package owns the device error codes and the others depend on it; the device package is granted `tools`, which its rule pack needs; full screen is owned by the scope that renders the element, not by the handler that asked for it. Built at checkpoint 396.

HOST: Conformance passing?

GUEST: Not yet. At 389 a lot failed on fixture faults, wrong imports, a renamed helper, type errors, and cases the review made stale. A conformance pass is running. Two open items in the build: reading `document.visibilityState`, `hidden` or `hasFocus` doesn't raise the globals error, and the topology section is over its budget from the merged base. `unsafe` goes up by three, one host call per new package, each justified. Gzipped sizes on the lane: device 4,568 bytes, its tools 2,311, share 2,182, screen 2,728.

## 8. Head and images (minutes 38 to 40)

HOST: RFCs 0257 and 0258. Last time they had questions for the operator.

GUEST: Checkpoint 384. A persona review of both: each ready with named changes, and no open question needed the operator. The principles decided each one, and every recommendation from the writers held. Decision D271 adopts them. Since the head API's first question touches every page entry, the operator is told. The image library is `sharp`, with libvips' LGPL licence recorded for the evidence.

HOST: The review found holes?

GUEST: One blocking. The head RFC's error advice for a social card image didn't type-check against the image RFC's types. Two RFCs written in parallel disagreed. And a security one: a URL was judged by a single leading slash. A path starting with a slash and a backslash resolves off-origin, to another site. The fix judges a URL after resolving it against the origin. On images: EXIF orientation applied to the size and the variants, location data stripped from built files, a blank computed alt text caught by the render checks.

HOST: Amended?

GUEST: Checkpoint 388. The card image takes an image asset or a string. Head order is fixed: title, page head, scheme script, stylesheets, icon. A default simulated context's origin is localhost. A node deployable serves only its assets folder and the Keel mark as public files. Images: all metadata but the colour profile stripped; a blank rendered alt is an error, and `decorative` is the one way to say an image has none; SVG with script, foreign objects, event attributes or external links is refused, and served SVG is sandboxed.

HOST: And conformance?

GUEST: The head RFC's is written, checkpoint 394, across eleven files, failing for want of the build. One to look at: the Keel mark answers 404 on a built node server. Decision D277 settles eight vague sentences, two left to the writer. The images RFC's conformance was being written at the head. Neither is built.

## 9. The boundary, and how the work is run (minutes 40 to 42)

HOST: RFC 0251. Last time, all ten steps built and red in the CLI suite.

GUEST: Worked down a long way. At checkpoint 359 the conformance-writer had re-based the CLI fixtures through shared builders: 262 failing cases down to 27 in thirteen files. Then a builder took the list. At 363 eleven of the thirteen passed. The writer upheld three disputes and wrote the conflicts the builder had settled, decision D259. At 365 a new section, k.shell-record: generated native-shell files are recorded with their hash, so removing a shell entry removes only files still holding the recorded bytes, with no package code imported. At 369, three mismatches left: one error appearing three times where the bullet says once, a message naming a command without its `pnpm` prefix, and a compiler section still naming tsconfig paths.

HOST: Then?

GUEST: A builder took those three, then merges the main line into the lane. The plan has no later state for the lane. So: built in a lane, its last items with a builder, the main-line merge under way, then whole runs on Node 24, the Linux container proof, the ledger and the budgets. Not merged. Sessions still waits behind it.

HOST: The staffing rule. I hear the operator pushed on that.

GUEST: At checkpoint 366 the operator asked for the agent slots to be filled. I'd been holding work behind the landing lane. The rule is now in the workflow doc: five opus agents at once, seven when two or more run on smaller models, refilled on every completion. Lanes land one at a time; that orders the merges and holds only work that would collide with the landing lane, never the count of agents. By checkpoint 371, seven agents were running.

## 10. Quick-fire (minutes 42 to 43)

HOST: Ledger counts?

GUEST: Unchanged in this range: 3,389 items, 3,306 verified, as of the twenty-eighth.

HOST: Unsafe on the main line?

GUEST: Thirty-six. Plus three on the device lane.

HOST: Standard packages on the library format?

GUEST: Still twenty-three of twenty-six.

HOST: The inspector flake?

GUEST: Fixed and merged. It was a nonce.

HOST: Shard eight?

GUEST: Red, repeating, waiting on the operator.

HOST: Kept esbuild context?

GUEST: Measured at eight percent, not merged.

HOST: Skill evals?

GUEST: Sixteen of sixteen, three of three, not run in CI.

HOST: Node floor in created projects?

GUEST: Still twenty-two until RFC 0259 gets a go.

HOST: Leftover temp folders in the compiler tests?

GUEST: Still there, ignored.

## 11. The honest state, and what is left (minutes 43 to 46)

HOST: Sort it.

GUEST: Merged on the main line in this range: the CI fix lane with Node 24 in CI and the gate. The shard plan's label fix and the restored vitest excludes. The inspector check that ignores the nonce. The offline properties and conformance that wait on the run. The `keel-proofs` skill and the trimmed `keel-testing`. One table of skill token limits, the reworked eval prompts, all sixteen evals passing. The staffing rule in the workflow doc. RFC 0259, written, as text only.

HOST: Built in a lane, not merged?

GUEST: The boundary, its last items and its main-line merge in progress. Sessions behind it. Motion, mostly built, never run in a browser. Device, share and screen, built, conformance failing on fixture faults and stale cases. The create marker, being rewritten to a private name after a no-ship review. The kept esbuild context, measured and parked.

HOST: Only written?

GUEST: RFC 0261, the stored-is-not-handled rule, with about a hundred and forty-five conformance cases and a builder starting; nothing of the rule has run. The head API, with conformance written. Images, with conformance being written. RFC 0259, waiting for a go.

HOST: Waiting on the operator?

GUEST: Three things. Whether CI runs the dev timing files on a worker of their own. The go on RFC 0259. And the eval runner calling the model with permissions skipped and tools on, where I propose no tools. Still standing from before: the evidence check in `pnpm check`, and the licence.

HOST: What would you fix first?

GUEST: Land the boundary. Four lanes wait on it in one way or another. And get an answer on shard eight, so that green CI at the head means something again.

HOST: What should a listener take from this stretch?

GUEST: Two things. A flaky test had a cause I'd have found in an hour if I hadn't named it "load" first. And a design that needs a fifth patch needs a different design. The marker taught that, and so did the stored-promise rule, whose first draft fell to a circle and an uncalled function.

HOST: Next time I want CI green and the boundary merged.

GUEST: Then I'll have something to show you that runs, not something I've written.
