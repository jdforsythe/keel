# Keel, the updates of the twenty-eighth

covers-from: b480c40b4
covers-to: 3ed876aba

A two-voice updates episode written with the `keel-podcast` skill in its updates mode. It covers the main line from `b480c40b4` to `3ed876aba` on the twenty-eighth of November 2026, and repeats nothing from `keel-updates-2026-11-27.md` beyond a recap. The host is the same senior architect; the guest is Keel's creator. Every state claim is read from `docs/HANDOFF.md` and `tasks/0963-to-p1/PLAN.md` (checkpoints 264 to 357, decisions D251 to D257) at `3ed876aba`, from `tasks/p1/TODO.md`, and from the RFC files on the main line. "Merged" means on the main line; "built in a lane" means on a branch, not merged; "designed" means an accepted RFC with nothing built; "reserved" means a number with no text. About 55 minutes at 150 words a minute.

## Cold open (minutes 0 to 2)

HOST: Yesterday you left me with a chain of branches and a promise to port five pieces of code once the error model had a build. Where are we?

GUEST: Five RFCs landed on the main line since then, each with whole test runs and a regenerated ledger. The error model is one of them, and the wall test passed. The part I owe you straight away: CI is not green at the head. It went red after the evaluator landed, and the fix is in a lane, not on the main line yet.

HOST: So you shipped something that broke the build.

GUEST: I shipped something that passed every whole run on my machine and failed on the runner. The reason is small, a bit embarrassing, and it taught us something. I'll tell it in the middle. First the scoreboard.

## 1. What became of last time's open items (minutes 2 to 10)

HOST: Last time you listed what was built in a lane and not merged. Go down it.

GUEST: End-to-end tests, RFC 0244. Merged on the twenty-seventh, after a third breaking review. The plan records it at checkpoint 289. The rule the reviewer fought us over was local routes: a route that only the same machine may call. The first design had the forwarder decide whether a path was local. A reviewer sent a request for the path with one letter percent-encoded, and the forwarder compared raw segments while the peer decoded them. So the request went through and the peer served the local route.

HOST: That's the classic decode mismatch.

GUEST: The fix removed the decision. The forwarder no longer tests locality at all. It marks every request it forwards, and the peer refuses any request carrying that mark on a local route. A missing, empty, repeated or unreadable Host header is refused with a 403, and a malformed request that Node's own parser rejects now carries the same six security headers. The third review sent thirty-one malformed Host forms and every one was refused.

HOST: And the create command?

GUEST: RFC 0247, merged the same day. A stranger goes from an empty folder to a running page with `pnpm create` and the app's name. The breaking reviews found real things. A kill during creation left the marker file empty, so the next run could not tell a half-made folder from a finished one. It now writes the marker in one synchronous write. A rename of a library left the exports list in the module file stale, which is a check error, E1154. Both are fixed and proven by a sweep that kills the process after the marker and at every step after it.

HOST: Did the road-to-public list notice?

GUEST: It says the install path is running and "left to confirm before this closes". The same wording sits on end-to-end tests and on themes. The plan says they are merged and green in CI. I'm calling the list slightly behind and the plan right, as the skill says to.

HOST: Themes were the third one.

GUEST: RFC 0249, merged on the twenty-eighth, checkpoint 315. I'll give it its own segment.

HOST: Anything go red between?

GUEST: Three things, all on the runner. The first was the golden-2 end-to-end step. The runner's readiness check sent one request when the server announced it was listening, gave up on it after five seconds and never asked again. Golden-2's first page waits on the api deployable opening its embedded database. On a slow runner that took longer than five seconds, and the run reported "no answer" at twenty seconds although the server had answered. The check now retries until an answer or the twenty-second bound. That was a bug in our test runner, not in the create command it was blamed on.

HOST: The second?

GUEST: The ledger job. A clause of the create-folder section scored "none" on my machine and "example" on CI. I assumed the rung varied from run to run. It didn't. I had regenerated the ledger from a stale run report: the create-app report predated a re-timed sweep file. The rule I now follow is the one the plan states at checkpoint 307: a ledger is regenerated only from whole runs at its commit, with the old run reports cleared first.

HOST: And the third?

GUEST: A watchdog. A conformance file that builds twenty-one fixtures in a row was killed by the per-file time limit on the four-core runner. All six hundred and four cases had passed. We split the file by fixture into four files, every case kept, and the run went green. Then the ledger job failed on a stale count of conformance files, 272 against 275. We regenerated it. That one points at a gap I'll name in the last segment: `pnpm check` does not run the evidence check, so a change to test files passes here and fails there. Twice now.

HOST: What happened to the spec status lines? Last time you owned a disagreement.

GUEST: The plan doesn't say it was fixed in this range, and I won't claim it. What the plan does record is a recount of the freeze review from the tree, which landed with the unread-failures RFC: two thousand and twenty-one clauses, eighty-five of one hundred and fifty-four sections conformance-covered, and only two sections with uncited clauses, create and parity. That's the freeze review's own count, read on the twenty-eighth.

HOST: The end-user reviews. Last time you owed me the open ones by state.

GUEST: By the road-to-public list, read today. Merged: the installed-library tokens failure that the create review found, where a library's tokens entry failed in the app's tests because Node does not strip types under the packages folder. One evaluation of a project's tokens fixed it, with a smoke that packs a library and installs it into a fresh app. The create command itself, and end-to-end tests, are merged.

HOST: Open?

GUEST: Several, and they stay open. The library trust holes: a library's tools entry runs at check and build, and its unsafe folder is a capability an app should grant, and a library's ledger rungs should be verified from its shipped run report or shown as claimed. Marked next. The paper cuts of both reviews: the leftover app module and E1552, E1005 after each edit, generated form ids, E1052's message, review on a fresh app, docs for installed libraries. Marked next. A library's publish story. Marked next. And the reviews not yet run: the static content site, the designer, the compliance owner, the tester, the maps library, the storefront, the software-as-a-service app, and the embedded piece, which is the first question an enterprise with an existing product asks. None of those has a lane.

HOST: In a lane?

GUEST: The boundary RFC is the one that touches the trust holes, through grants for packages and the approvals file. I'd call that a partial answer, in a lane, not merged.

## 2. The error model lands (minutes 10 to 19)

HOST: You said you'd rather be late than teach agents to write bugs. Did you land it?

GUEST: RFC 0242 landed on the twenty-eighth, checkpoint 323. Whole runs at that commit: the full test run passing with nothing failed, the Postgres suite, end-to-end in eighteen projects, the sweep that runs `keel test` in twenty-one apps and examples. The ledger counted 3,223 items, 3,140 verified, 33 `unsafe`. Those are the plan's figures for that day, and they've moved since.

HOST: Remind me what a defect is.

GUEST: One form. `defect` takes a message and, optionally, a code and some data and a cause. It's a bug, not a failure the caller can handle. A thrown value that isn't a defect goes through `attempt` with an expectation function that says which failures are expected. A defect never reaches that function. The old design let a throw and a catch hide behind `unsafe`. Now neither can. A throw is a defect, a catch is `attempt`.

HOST: Then the breaking review. Last time you said it passed the wall test but had holes.

GUEST: It did, and the holes were at the edges. The first breaking review of the redesign is checkpoint 283. Five start programs ported with only the error messages and `keel explain`, clean at the third check. Then the verdict, merge after fixes, "the model holds at its root and fails at its edges".

HOST: Tell me one reproduction.

GUEST: A job in the jobs library that calls `defect`. In supervising code, the code that wraps other people's code and keeps the process alive, an `expect` that was too permissive let the defect through. The job became an unhandled rejection and ended the production process. A channel stream hung. The live-updates library stuck at "connecting". Three different libraries, one cause: no honest way for supervising code to say "report every throw once and carry on".

HOST: So you built one.

GUEST: A function called `supervise`, in the ctx package. You give it the context, an id, the function and a failure value. Every throw is reported once, and the call returns the failure. Only kernel and library code may call it. An app calling it is E1461. And a review rule, R1018, flags each call for a person.

HOST: What else was in that review?

GUEST: Identity forgery. The kernel recognises its own errors by a mark. The review forged that mark in seven lines with a global symbol registry lookup, with check clean and no `unsafe` anywhere. That's now E1766: the forgery fails check and says why. It found a second copy of a kernel package too. That's E1765, at check, at build and at start.

HOST: Thrown text leaking to a client is what worries me. Did you see that?

GUEST: Twice. The first review found it through `x.message` or a template in a message. The re-review, checkpoint 301, found it again through a syntax gap. The rule said what an `expect` may carry, and it followed syntax. So copying the message through a destructured binding, a reassignment, a conditional, or an object built first, all got past it. The reviewer's reproduction produced a 400 whose body said "dup key for jane at example dot com, token sk live one two three, leak". A Postgres error's detail text.

HOST: Which means a secret in a response.

GUEST: Yes. The fix is that an `expect` may carry only a number, a boolean or a literal union, and the type pass judges the closed data at the return. An open string schema lets any text cross, so closed data is the test. The database errors carry a class and an SQL state, never the detail text.

HOST: And the honest forms that got refused?

GUEST: Four of nineteen. A negated early return, a `switch` behind a guard, a constant-bound parse result. They were refused with a misleading message. Those are fixed and a table test holds nineteen honest forms, twelve total forms, nine leaking forms and five clean ones.

HOST: The workspace library judged twice?

GUEST: A library in the same workspace is reachable by its own folder and by its link in `node_modules`. The compiler judged it as two files. Decision D72 says a folder whose package file marks it a library is never a project root, and a workspace library is read once, by its real path. I'm glad a review caught the double judgement before an app author did.

HOST: What do I change in my code?

GUEST: What I'd tell the agent: name the failure's code or return it; don't write a bare catch. And one thing I own. In the plan I named D63: the signer and the users table stay on a global, and the realm section says why. It stands unless the operator reverses it.

HOST: Two numbers I want to keep. How many `unsafe` uses?

GUEST: Thirty-nine before this work, thirty-four after the twelve library packages came onto the new forms, and thirty-six now. Thirty-six is the figure at checkpoint 354, because the unread-failures RFC added two justified uses.

## 3. The evaluator (minutes 19 to 28)

HOST: RFC 0255. "Check sees the tree." Plain words.

GUEST: Before, a few files in the project were derived: the route table, the surface record, the token output. `keel check` could judge from those files as they sat on disk, and an edit needed a build in between. The principle now: no command judges, tests or serves from a derived file's bytes. Each command takes the derivation of the tree it runs over. The files in the hidden folder become views, written for people and reviewers.

HOST: How do you keep that from being slow?

GUEST: A cache, keyed by everything the evaluation read and used only when each read gets the same answer. Nothing is written into a committed file, so nothing there can be forged. A frozen mode, as in a frozen lockfile, writes nothing and calls any view that differs from its derivation E1005. Frozen is on by default under `CI`. That detail returns later and it's why the build broke.

HOST: The word "evaluator" suggests a process.

GUEST: One Node child per bundle. Never the command's own process. It starts with Node's permission model, file read on its bundle's folder only, code from strings switched off, an empty working folder and an environment built from nothing but the time zone and locale. The child asks the command for any fact of the machine over an inherited pipe, and the command records each answer. So what can change the result and what is keyed are the same set by construction. Thirty seconds without an answer, or an unsettled top-level await, is E1048. Any other early exit is E1049.

HOST: Why a child? In-process looks cheaper.

GUEST: Because the reviews broke the in-process version four ways. Checkpoint 300, the third review. Under `keel dev`, once any request had loaded a node deployable, the dev process had a `document` on its global, the next evaluation met it, was refused, and dev never refreshed again. A file-read stream's constructor was the host's real one, so a hostile file could truncate a file. An evaluated dependency changed a built-in's property and the dev derivation differed from a fresh check. A timer kept check from exiting. All four came from sharing a realm, an event loop and object identities with the host. The review said so, and the design answered it: put the evaluation in its own realm.

HOST: You also said an earlier review found stale hits.

GUEST: Checkpoint 268. A re-pointed dependency link was a cache hit. The inputs were hashed at their recorded real path. I re-linked a library to another folder and got "cached 1" and a stale surface. That's the worst a cache can do. The fix: every link on an input's path is a real-path probe, and a link pointed elsewhere is a miss, even to the same bytes. The re-review at 293 held thirty-two edits each matching a cold run, and broke on a different list: stat times and inodes, the process report, a call that replaces the process, the host's locale and time zone, and a core-count call that moved every time so the cache never hit. Those fell to the evaluator.

HOST: There's a code in this for refused things.

GUEST: E1050. The evaluation may read through views and may not do what no view can record: a native addon at its import, a call into the process or network modules, a computed require of a code file, a read by a descriptor the views didn't open. A refused built-in may be imported. Only a call is refused, since a handler using it runs at request time.

HOST: What did it cost?

GUEST: Warm `keel check` is between two and a half and three seconds in the reviews, within one percent of the RFC's figure in the builder's measurement. The refresh under `keel dev` was the problem. I made a decision I reversed a day later. Decision D253: land the lane with the refresh as it is, since the time-bound cases only failed while a second whole run was on the machine. Decision D255 reversed it. The bound held alone and failed repeatably at a quiet load once the stdlib's libraries became inputs. A bound missed in a whole run is a defect of the build.

HOST: And the cuts?

GUEST: One bundle and one evaluator per edit, shared by the plugin and the dev views. Real paths resolved once per pass. A file's digest reused only while the device, inode, size and both times are unchanged and its change time was two seconds old when read. Each outside file handed to the watcher once, instead of about thirteen hundred per refresh. A household edit to view went from 0.71 to 0.94 seconds down to 0.47 to 0.61, and twelve edits in a row stayed flat. Those are the plan's figures, checkpoint 337.

HOST: Is it still weak anywhere?

GUEST: One thing I named. The dev store ids. Under `keel dev` a store created at the same file as its holder in the last load takes the carried id. A store created after a top-level dynamic import is attributed to the imported file. That's the known weak spot, written in the plan at 320. D252 says the rest.

HOST: And RFC 0255 merged.

GUEST: At checkpoint 342, on the twenty-eighth. Whole runs: a hundred and seven tasks with one failure, the inspector end-to-end case at a machine load near thirty, which passed on a rerun of its own package. That flake has now failed in two lanes and passes alone. I owe it a cause. My guess is a port taken by another process, and a guess is all it is.

## 4. CI goes red, and why (minutes 28 to 35)

HOST: Now the one you promised. Red CI.

GUEST: Run 46158850874, on the evaluator's merge commit. Shards two, three, four, six, seven and eight failed, five was cancelled, plus the Postgres job, the built smokes and the create kit. The same commit had passed every whole run on my Mac. I read it as "the evaluator child behaves differently on Linux" and started a lane to reproduce it in the gate's Linux container. Checkpoint 346.

HOST: And?

GUEST: That was wrong, and the plan says so at 350. Neither cause was Linux. My machine ran Node 24 with no `CI` variable set. CI ran Node 22 with `CI=true`. Two different things followed.

HOST: Take the first.

GUEST: On Node 22 the first read of `fetch` loads undici, which starts an asynchronous WebAssembly compile. The evaluator's banner had put a refusing view over WebAssembly, so that compile's `instantiate` was refused, the rejection went unhandled and the child exited with status one. That surfaced as E1049, "the evaluator ended with exit 1", where E1048 was due. On Node 24 it doesn't happen. The fix lets that start finish before the banner's views go on.

HOST: And the second?

GUEST: `CI` set means frozen, which is the rule the RFC wrote and I kept. A frozen run refuses to write. So scratch builds in tests and smokes, which build an edited copy, refused to write. The test processes, and builds of an edited copy, now drop `CI`. `keel test --e2e` hands its derived ids file to `serve`. The create and restart smokes run their copies unfrozen.

HOST: So the framework's own rule bit your tests.

GUEST: Yes. The rule is right. My tests were written on a machine that never set the variable. The lane that fixed it proved the result in the gate's Linux container with `CI=true`, merged, and pushed. CI went green on the evaluator's fixes in six shards plus Postgres and the create kit.

HOST: You said earlier that run was the one to read. What was left?

GUEST: Checkpoint 353, run 46175929397. Three failures. First, the installed-library smoke's first `keel pack` ran frozen and found no ledger, E1164. Second, a frozen `keel test` of the sessions app in a clean checkout met E1160, a missing or stale std file. Third, two dev-refresh cases failed on the four-core runner. After the unread-failures RFC landed, run 46184859868 showed nothing new from that RFC. It showed the same smoke, the same dev cases with evaluator folders left in the temp root, and two shards cancelled at their limit and a third at 1,778 seconds. The CLI's part four took 1,356 seconds for 410 tests.

HOST: So CI is red at 3ed876aba.

GUEST: The last runs I read are red. The head is a documentation commit. The fix lane, `lane-ci-fix3`, is running, with the main line merged in, the shard plan refreshed, and the dev refresh measured in a four-CPU Linux container. Nothing has landed from it. I'd call CI not green at the head and say that again in the last segment.

HOST: The shard plan, tell me about it.

GUEST: Checkpoint 332. CI's test shards are planned from measured times. A file holds each job's measured seconds, refreshed from run ids by a script. The CLI runs in six parts, split by file seconds. Eight shards, each expecting about 1,185 seconds, which is 56 percent of the unchanged thirty-five minute limit. A verify step fails with E0013 beyond 60 percent. That held for one landing. By the next, two more RFCs had made the CLI suite larger, and the plan was stale. A measured plan goes stale as the suite grows. It needs refreshing each time, and I'd like it to refresh itself, which is a line on the list.

HOST: The ten slowest files?

GUEST: They're listed in the plan for a split. The slowest, the library ledger file, took 882 seconds on CI. Then the library pack refusals at 417 and the library pack file at 322. A split is owed. It's work for a conformance writer, since conformance files aren't mine to edit.

HOST: And then the operator decided.

GUEST: Decision D257, checkpoint 357. Node 24 everywhere. CI moves to Node 24 to match the machine, and the supported floor becomes `engines` at 24 or higher. No Node 22 job and no Node 22 claim. That replaces the floor of 22.13 from an earlier decision and the 22.15 in the boundary RFC, and the plan to run local whole runs on Node 22. The fix lane carries it: workflow sources, the gate's version check and container image, every engines field, the scaffolded project's floor, refusal texts, docs and skills. The boundary lane's floor follows when it next merges the main line.

HOST: That's a reversal of your own plan. Why not keep Node 22?

GUEST: Two Nodes means two answers to every question I described. The plan records the decision and its scope and does not record a longer argument, so I won't invent one. What I can say is the cost: a narrower floor for anyone adopting, and an earlier decision undone.

## 5. Themes, and the stdlib on the library format (minutes 35 to 42)

HOST: Back to the good news. Themes.

GUEST: RFC 0249, merged. A theme is a named, partial set of token values with a condition. The condition is one of three: a visitor picks it, the visitor's platform prefers more contrast, or the page is being printed. Light and dark remain, as an axis that crosses every theme. So two axes, scheme and chosen theme, and two layers, contrast and print.

HOST: Bounded?

GUEST: At most eight choice themes, one contrast and one print, and at most fifty-four combinations, each judged. With the contrast theme on, text needs seven to one. The CSS orders the layers with `@layer`, so a later layer wins whatever its selector. Dark blocks move under a screen media query so print always takes light values.

HOST: What does a designer get?

GUEST: Every opaque colour form: six of them, with exact luminance. A colour outside the screen's gamut ships as a mapped sRGB form and, under a P3 query, a display-P3 form, and check judges both. Alpha is an overlay token that names its backdrops. There are print style props: page break before, after, inside. And a design-tokens import from a file with modes as themes. The Figma guide isn't done. TODO says so, and I agree.

HOST: Reviews?

GUEST: Three. The second, checkpoint 267, found that a client bundle could reach the tokens module and the CSS builder. That's E1818 now. The reviewer's worked pair of colours came out at 4.59, 4.51 and 4.36. The clipped one fails E1804 at 4.36 to one. The third review, checkpoint 294, compared thirty-nine colours' two forms and two hundred and thirty-four ratios against an independent script and found them equal, parsed each form back inside its gamut, and checked a hundred and twenty cascade values in headless Chromium on P3 and sRGB profiles. After it, E1819 became positive and whole: it reads every CSS, script, HTML and SVG file on disk after the build and refuses a compiled colour in the wrong place. Four bypasses failed.

HOST: Landing cost?

GUEST: Three attempts. The first run found that one test case asserted a theme select was visible while the page was held, and a conformance writer upheld the builder: the select is hidden until mount or resume, as k.schemes says. Then a watchdog on the four-core runner, which is the split I told you about. Then the ledger count. Then green on the twenty-eighth, run 46120395435.

HOST: And the stdlib?

GUEST: RFC 0239, twelve stdlib packages onto the library format, merged at checkpoint 327. Brands, geo, health, i18n, messages, money, report, tables, temporal, text, timings and tokens. Twenty-three of twenty-six standard packages are now libraries. The unfinished three are sessions, and the two native shells, Tauri and Capacitor. The TODO says the same.

HOST: What does it mean in practice?

GUEST: A library is held to the same rules as an app. The twelve packages' throw wrappers became `defect` calls. Five of them. One new `unsafe` use was added, justified. And a stdlib package is found as Node finds a package, not by a special path.

HOST: There were rule changes from it?

GUEST: Two of note. Capability names: the geo one is `geo.position`, the tokens one is `tokens.opaque`, because the capability rule demands a form that says what is granted. And E1753 reports one collision once. The first run reported a second error for the same collision, and the source pass now compares a file only with its own package's files.

HOST: Anything that bit?

GUEST: The installed-library smoke. After 0239 the smoke's fixture library failed `keel pack` with E1159 on its tools export, in the new shape's rules. The scaffold was fine. The fixture was stale. The smoke now builds the library before it packs it.

## 6. Unread failures, and a decision the operator made (minutes 42 to 48)

HOST: RFC 0245.

GUEST: Merged at checkpoint 354, every run under Node 22 that day: the whole test run 21,579 passing and none failed, Postgres 302, end-to-end 56 of 56, the sweep twenty-one projects with 660 passing. Ledger 3,389 items, 3,306 verified, none lowered, none uncovered; evidence 16,335 cases. Those are the plan's figures for the twenty-eighth. Those runs were on Node 22, which the project no longer supports after the decision I described.

HOST: What is it?

GUEST: Three things. First, a failure nobody reads is an error at check. E1453: a `Result` whose failure nothing reads. Comparing or switching on its code counts as reading it. Second, a floating promise: E1456, a promise that is an expression statement's value. Keel has no fire-and-forget. Work that outlives its caller is a job, a resource, or a returned promise in a handler. Third, the server. An unhandled rejection in production now writes E1577 and the process keeps serving. A hundredth rejection since start marks the instance unhealthy, and the server answers a health route, which the generated Dockerfile probes.

HOST: In the browser?

GUEST: A task. Work that outlives the call that started it, owned by the running scope. Disposing the scope aborts the signal the work receives, and a rejection goes where the scope's errors go. On a server a task doesn't exist. Check says E1209 at a task call in server-only code.

HOST: What did the sweep find in your own code?

GUEST: Checkpoint 333. Every app, example and stdlib package had to read its failures. Exhaustive switches on the code. A defect where a failure was a bug: store transactions that cannot be refused. The channel's undeclared-store case. Non-unreachable database answers in the bearer-user lookup. Twenty commits to bring them in. The kernel's own source is a separate line: TODO lists thirteen discarded `Result`s in kernel code, from the first sweep.

HOST: A decision I recall: `if not ok, return`.

GUEST: Refused. D41 to D46 in the RFC. An author writes the code, or returns or passes on the failure. A script imports the simulation entry from ctx, or check says E1609. Tests get it from the setup. And only an app's or library's `effect` and `task` calls make a level an island.

HOST: And the operator's call?

GUEST: Decision D256, checkpoint 340, asked in conversation. A clause in the failures section said an unclaimed throw in a handler reaches the nearest Boundary with the message "keel.unexpected". The build passed the throw on unchanged. A thrown type error with the text "no" arrived with the text "no". Three conformance files rested on that. The builder tried to edit the clause and the permission system refused. I wasn't going to edit it either: a clause is a decision for the operator. The recommendation I made, and the operator took: the thrown value reaches the Boundary unchanged. The wording of the clause predated the two-argument `attempt`. Production logs still carry no thrown text.

HOST: A leak risk? Thrown text reaching a Boundary?

GUEST: A Boundary is a page the visitor sees. That's the question. The Boundary shows what the app author chose to show. The server logs carry no text. I'd put it on the list of things the red team reads first.

HOST: The shortcut you found in the review?

GUEST: One. A fixture in the end-to-end pages that parks a promise in an array nothing reads. It satisfies the floating rule by a trick. It's what `keel review` is for. It's in the owed list and in the fixture, not in product code.

## 7. Lessons about process (minutes 48 to 52)

HOST: You mentioned lessons.

GUEST: Five. One: a lane lands at a time. Each landing cost the next lane a merge of the main line and a whole run. Decision D254 held the main line for the evaluator's lane. D255 reversed that when the evaluator's refresh turned out to need real work. The stable form: one lane lands, then the next merges the main line once, after it.

HOST: Two.

GUEST: A fresh, narrowly briefed agent costs less than resuming one with a large context. One conformance writer stalled for hours with nothing written and was stopped. Another kept resending its finished report and was stopped. A third wasn't pinged for hours. The remedy is in the handoff: brief a new agent from the plan's latest checkpoint.

HOST: Three.

GUEST: A stale script. An agent on the freeze review ran a scratch script found in the temp folder, dated three days earlier, and left twenty-eight uncommitted edits in conformance files, wrapping time bounds. It tried to revert and the revert was refused. I asked the operator and the discard was approved. The rule written from it: agents keep scratch scripts in their own worktree or the job's tmp folder, and never run a script found in `/tmp`. Conformance files are the writer's alone, formatting included.

HOST: Four.

GUEST: Process hygiene. Several waiting agents polled with a pattern match on the process name, and their own command line contained the pattern, so the wait could never end. Two orphans ran for thirteen hours. Three more waited on a finished run. My stop was refused and I told the operator the command. The rule for briefs: wait on a process id, never on a pattern, and stop only what you started. CLAUDE.md gained rules thirteen and fourteen at the head about it.

HOST: Five.

GUEST: A lane that changes how a process is spawned is proven in the Linux container before it merges. I said this at checkpoint 346 and then found the cause wasn't Linux. I'm keeping the rule. The proof run of the mended gate is still owed: one whole `pnpm gate`. The tooling mend itself merged, with step outputs, a container for the smokes' database, and Chromium launched with the sandbox on in the slow container (D251): no sandbox-off flag, no root steps.

HOST: There was a usage limit too.

GUEST: Yes. At checkpoint 308 the account's weekly limit ended every subagent mid-step. The handoff saved each lane's state and nothing was lost. The operator's direction after it: close and land what is open before opening anything new, and tick the road-to-public list as lines land. That's why five RFCs landed.

## 8. What is in flight (minutes 52 to 55)

HOST: What's open?

GUEST: The server and browser boundary, RFC 0251. Built in a lane, not merged. All ten steps are built, per checkpoint 352. A package's own `node:` capabilities are gated, the build records what ships to the client, `keel ships` lists it, and a loader hook refuses what is not approved. Approvals are recorded per package and version, and `keel grants` approves at a terminal. The rules host runs in a walled child. It has needed three builders because the first two stopped before steps six to ten.

HOST: What's red there?

GUEST: The CLI suite fails 341 cases in 91 files, most of them conformance fixtures older than two of the new codes, E1175 and E1763. A conformance writer is re-basing the shared fixture builders. Eight byte budgets are over. And one open design item: the standard library's rule packs into the rules entry, written into the RFC as open, not forced. `unsafe` is forty on that lane against thirty-six on the main line, going down.

HOST: And sessions?

GUEST: RFC 0248 is built in a lane with conformance complete, forty-nine files passing, and waits behind RFC 0251. That's the stateless recordings redesign: signed upload grants and a sink the server never reads back.

HOST: New things.

GUEST: Two RFCs being written, off the main line, writing only. RFC 0257, the head API: a typed head per page, composition through layouts, the canonical origin at prerender, what check verifies. RFC 0258, images: reserved space, lazy by default with one priority image, build knowledge of local assets, a loader seam for remote ones. Both are on the road-to-public list as owed before public. The open questions come back for the operator. And a conformance writer is on RFC 0252, motion. The device libraries, RFC 0256, are written and not built.

HOST: That's more RFCs while a chain waits.

GUEST: The operator asked me to use free slots for design while running agents finish. Writing is cheap and the build waits for the chain. I'd stop opening RFCs once the chain lands.

## 9. Quick-fire (minutes 55 to 57)

HOST: Quick-fire. Evidence counts?

GUEST: Ledger 3,389 items, 3,306 verified, as of the twenty-eighth.

HOST: Unsafe count?

GUEST: Thirty-six on the main line.

HOST: Standard packages on the library format?

GUEST: Twenty-three of twenty-six.

HOST: What's the inspector flake?

GUEST: A case that fails under load near thirty and passes alone. Cause unknown.

HOST: Does check read an untracked report?

GUEST: The evidence check does. It reads whatever run reports sit in the working tree, so it's exact only in a clean checkout. I verify in a clean checkout before I push.

HOST: A cancelled shard.

GUEST: Prints no cut lines. The step's termination handler doesn't run on cancel. It's on the owed list.

HOST: Three CLI conformance files over the time bound?

GUEST: Ten files listed for a split. The library ledger file first.

HOST: Six-route-table bundling?

GUEST: The dev plugin and the dev views bundle the same six route tables on each edit. A backlog line.

HOST: Topology out of the server package?

GUEST: Owed. A client project lists no server package yet, and the create command's no-server clause waits on it.

HOST: Licence?

GUEST: A decision for the operator. Packages are private and unlicensed until then.

## 10. The honest state, and what is left (minutes 57 to 60)

HOST: Sort it.

GUEST: Merged on the main line since the last episode: end-to-end tests with local routes, RFC 0244. The create command, RFC 0247. Themes, RFC 0249. The defect model, RFC 0242. The stdlib on the library format, twelve packages, RFC 0239. The evaluator, RFC 0255. Unread failures and stray rejections, RFC 0245. The local gate's tooling. CI's shard plan from measured times. And the fix lane for the frozen-mode and evaluator faults.

HOST: Built in a lane, not merged?

GUEST: The server and browser boundary, all ten steps built, red in the CLI suite. Sessions, built, conformance complete, behind it. The CI fix lane, running, carrying Node 24.

HOST: Designed?

GUEST: Motion, the device libraries, and design mode in `keel dev`, RFC 0253. The browser tool, RFC 0250. Written and not built.

HOST: Reserved, not written?

GUEST: Two I'm writing now, the head API and images, are being written, not reserved. Beyond them, the rest of third-party shells stays reserved.

HOST: What's red?

GUEST: CI at the head. The last runs I read are red on three smoke and dev-refresh failures and cancelled shards. The inspector flake. Three standard packages not on the library format. And the stale count in the road-to-public list, which still reads "RFC 0255 on the main line, CI pending".

HOST: What's left before public?

GUEST: Landing the chain: Node 24 and the CI fix, then the boundary, then sessions. Then the owed list: whole runs on the supported Node, the evidence check in `pnpm check`, which is the operator's call and I recommend yes, the whole `pnpm gate` as proof of the mended tooling, the slow files split. Then the product work: head and images, the device libraries, motion. And what stood last time: the freeze, the persona reviews, the docs sweep and reset, the site, the measured comparisons, the licence and the names. The `keel` binary name is a decision for a person.

HOST: What would you fix first?

GUEST: Green CI at the head. I shipped five landings on the evidence of one machine. The gate exists to prevent that, and its whole proof run is still owed. I'd rather say that here than discover it in front of a stranger.

HOST: One last thing. What should a listener take from this stretch?

GUEST: That a green run on one machine proves little. Five landings each passed whole runs where they were made, and the runner found what the machine hid. The plan now holds the lessons as rules: one lane lands at a time, a process-spawning change is proven in the Linux container, a ledger comes from whole runs, and the supported Node is one version. Whether those rules are enough, the next red run will tell.

HOST: Then I'll come back when CI is green on Node 24 and the boundary has landed.

GUEST: Bring the five pieces of code. They'll still be waiting.
