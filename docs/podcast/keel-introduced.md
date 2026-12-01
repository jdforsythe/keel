# Keel, introduced: a framework written for the agent that writes the code

covers-to: 0158b6f66

HOST: Here's a sentence I didn't expect to read in a README this year. "Keel is a full-stack web framework whose primary author is a coding agent." Not the framework's author. The author of the apps you build with it. My guest wrote the framework, and I've been told I'm allowed to be rude about it.

GUEST: You're allowed to be rude about it. You're not allowed to be wrong about it. That's the one rule on this show and in the repo.

HOST: Fair. So, sixty seconds. What is it?

GUEST: It's a TypeScript framework, client and server, for building web apps that a coding agent writes and a person owns. It has one way to do each thing. Every error it reports carries a stable code, a location and, where one exists, the exact fix as a diff. Every state change goes through a named transaction. And there's a ledger that says, for every clause of the spec, how strongly it's been shown to hold: proven, explored exhaustively, tested with generated inputs, tested by example, or not tested at all. It isn't released. Nothing is on npm, there are no outside users, and the licence isn't chosen yet. I'm here because it's far enough along that I can show you real code, and honest enough that I'll tell you where it's slow.

HOST: Slow. You said slow in the pitch.

GUEST: I did. We'll get there. It's the thing I'm least happy with today, and I'd rather you hear it from me.

## 1. Why another framework (minutes 3 to 9)

HOST: Okay, let's do the obvious one first. I've shipped with Angular, React, Vue, Ionic with Capacitor, Next, Express, Koa, Laravel. Every one of them has a good answer to "how do I build a web app." Why does the world need another one?

GUEST: Because of who's typing. Most new application code I see now is written by agents, and every one of those frameworks was designed for a person. That's not a criticism. A person learns a codebase. A person remembers that this provider has to wrap that tree, that this hook can't go inside a condition, that this file is special because of where it sits. Frameworks built for people are flexible and forgiving, and they're full of choices and rules you can't see from the file you're in. A person pays the cost of those rules once and then carries them in their head.

HOST: And an agent doesn't carry anything.

GUEST: An agent reads through a narrow window and starts fresh every time. It never learns your codebase. It converges by running checks and reading what they say. So every invisible rule is a place where it guesses, and every choice is a place where two runs of the same agent pick differently. I kept watching agents produce code that looked right, passed the tests they'd written themselves, and broke a rule that lived three files away. Keel is what I built when I stopped trying to teach agents the invisible rules and started removing them.

HOST: That sounds like a framework that's nicer for agents and worse for me.

GUEST: That's the bet I had to be careful with. The vision document says it plainly: Keel trades writing ergonomics for predictability, token cost and verifiability. So yes, there are moments where you, a person, type more than you would elsewhere. But most of what removes guessing for an agent also removes it for you. Nobody enjoys a rule that lives three files away. People are better at coping with it, that's all.

HOST: Give me an example of an invisible rule you removed.

GUEST: Context providers. In a lot of frameworks a component's behaviour depends on what's wrapped around it somewhere up the tree. Principle two in Keel is "no action at a distance": nothing outside a file changes what that file does. No global cascade, no context providers, no ordering invariants, no auto-imports. If a component needs something, it gets it as a prop or from the `ctx` it's handed.

HOST: The context object. We'll come back to that, because "everything comes through ctx" is either very clean or very annoying.

GUEST: It's both, and I'll defend it.

HOST: Second question in the why bucket. You could've written a lint pack or a set of agent instructions on top of an existing framework. Why a whole framework?

GUEST: I tried thinking about it that way first. The trouble is that a lint pack can only refuse things the framework allows. It can't make the framework's own state model inspectable, or put a stable ID on every element, or make the server and browser boundary something the build proves instead of something a convention suggests. Some of the guarantees I wanted had to be in the runtime and the compiler. Once you're changing the runtime and the compiler, you're writing a framework.

HOST: And you didn't write all of it.

GUEST: No, and I'm proud of what we borrowed. The bundler is Vite with rolldown. The HTTP server underneath is Hono. Tests run on Vitest with fast-check for generated inputs. Browser tests use Playwright. Accessibility rules come from axe-core. Proofs go through Z3. The parser is oxc. The rule in the architecture doc is: borrow where it's mature, build only where the spec demands it.

HOST: So what did you build?

GUEST: The things that are the thesis. The reactivity engine, in the Solid style of signals, because the constraints come from the compiler. The schema system, because validators, generators and codecs all derive from one declaration. The store and its log. The checker and the command line. The content security policy, because the document and the runtime decide what may run. And a few things you'd normally pull in, like state charts and headless widgets, because I wanted every tool we have to be able to read them. A state chart in Keel is a store. So the same inspector, the same explorer and the same proofs work on it.

HOST: Who's it for? Not the agent. The humans who sign the cheque.

GUEST: We keep a personas file that every design decision is read against, and every persona comes in two forms: the human, and the agent doing the same job. On the app side there's a static site builder with no server, a product engineer on a small team, an enterprise team lead with many modules and many developers, a mobile and offline builder, a designer who owns the look, a compliance owner, a tester, and an operator who deploys it. Then there are library authors, from component libraries to service wrappers to someone who wrote a plain npm package that knows nothing about Keel. A flow only passes when both forms get through it. The agent form tells me whether the docs and errors are complete. The human form tells me whether they're short.

HOST: That's a long list for something with no users.

GUEST: It's a list of questions, not a list of customers. Each persona has one question. The enterprise lead's is "does this keep two teams from breaking each other, and does it survive an upgrade?" The operator's is "what do I have to know that the build didn't tell me?" If I can't answer one of those, that's a gap, and it goes on the road-to-public list.

## 2. The rules, and what they cost you (minutes 9 to 16)

HOST: Let's talk about the rules, because I read them and I had feelings. Principle one: "One way. Every alternative is a hallucination target." Spicy.

GUEST: It's the most important line in the repo. If there are two ways to fetch data, an agent will use both in the same file. If there are two ways to declare a route, the next agent will pick the third. So there's one. There's no second API kept around for comfort. Deprecation means removal at a major version.

HOST: Principle three. "One export per file; filename equals export." I want to register, on air, that this is the rule that'll make people close the tab.

GUEST: It's the one I get pushed on most, so let me give you the real cost and the real reason. The cost is more files. A module in one of the example apps, the shopping list in the household app, has a file per schema, a file per transaction, a file per server action. If you like a two-hundred-line file with ten exports, you'll be annoyed for a week.

HOST: A week is generous.

GUEST: Maybe two. The reason is that an agent, and a person with a search box, can find anything by its name. The file called `addTodo.ts` exports `addTodo`. No index to read, no grep through a barrel file. And every element, component, state path and route has a stable string ID. When the checker says "the toggle with id todos dot toggle dot something has no label," that string is in exactly one place. The checker enforces it, by the way. A second export in a file is an error, E seventeen fifty-two.

HOST: Okay. Principle five, "the checker says how to fix it." I've heard that before from every linter that told me to "consider refactoring."

GUEST: The bar is specific. Every diagnostic has a stable code, a location, one line of message, and a fix as a diff when a fix exists. The fix is the hunk itself, ready to apply. And `keel explain` with a code prints what the code means and how to fix it. The output format is a written spec too, so tools can parse it, and it's compact by default because tokens are a budget. That's principle twelve: docs, spec and every tool's output are measured in tokens and gated in CI.

HOST: You gate your docs on token count?

GUEST: We do. No task should need more than about four thousand tokens of spec in context. The spec map, one area and one section fit in that. If a section grows past its budget, the build fails, and somebody has to make it shorter or split it.

HOST: I love that and I'm a little scared of it. What about the stuff an agent will try on day one? `Date.now`. `Math.random`. `fetch`. `setTimeout`.

GUEST: All refused in app code, with one code, E sixteen-oh-one, and the fix points you at the context. The clock is `ctx.clock`. Random IDs come from `ctx.random.id` with the kind of ID you want. HTTP goes through a declared service. Storage is `ctx.storage`. That's principle ten: pure core, effects at the edges, serializable state.

HOST: And here's my ergonomics push. In a normal app, I call `fetch`. Done. You're making me thread a context through my code so I can fetch.

GUEST: You're right that it's more to write. Here's what you get for it. Every effect has three implementations: real, shell for the native apps, and simulated. In a test, the clock is a clock the test drives and the network is a network the test routes. So a test can say "the network drops here, the clock jumps ten minutes there," and it's deterministic. The same seed gives the same run. When we get to the outbox test in the todo app, you'll see why I'll take that trade every time.

HOST: You also said no ternaries around JSX.

GUEST: Right. Around elements you write `If`, `For` with a key, or `Match` and `Case`. Not a double ampersand, not a question mark and colon. And you don't destructure props.

HOST: Why do I care about that one?

GUEST: Because the compiler reads those shapes. With `If` and `For`, it knows the structure of the page at compile time: which elements can appear, under which condition, with which IDs. That's what lets the accessibility checks and the ID index work without running the page. Destructured props break the reactive tracking, and that's a bug class that's easy to write and hard to see. So it's an error, with the fix.

HOST: So far I'm hearing a very strict TypeScript. Is it?

GUEST: Very strict, yes. No `any`, no casts, no non-null assertions, no `ts-ignore` in app code. If you really need one, it goes inside an `unsafe` call with a written reason, at least eight words, saying why it holds. And every one of those is counted in the ledger.

HOST: Eight words. Who picked eight?

GUEST: Me. "Trust me" is two words and "trust me it is fine" is five. Eight is about where people start writing an actual reason.

HOST: That's the most passive-aggressive design decision I've heard all year.

GUEST: Thank you. It works.

HOST: What did you refuse that people will miss?

GUEST: A few things on purpose. No `Temporal` polyfill: dates, zones and locale data come from the platform's `Intl`, and Keel builds its own ISO values on top. No XState: state charts are built on the store, so every tool already reads them. No third-party headless widget library: the listbox, combobox, menu, tabs, dialog, disclosure and toaster are built on one element called `Part`, each with one state chart that's tested, following the WAI-ARIA authoring practices. And no query layer over the database. App data is yours.

HOST: That last one surprised me. A full-stack framework that doesn't own my data?

GUEST: Keel validates data at a boundary and neither stores nor fetches it for you. You reach your records through a capability you register, or through the Postgres package, `std-postgres`, which gives you a database, SQL with a schema on every statement, forward-only migrations, and PGlite for development, tests and simulation. I didn't want to build an ORM. I wanted the place where your data meets Keel to be typed, checked and testable.

## 3. A tour of the kernel, in the todo app and the household app (minutes 16 to 27)

HOST: Let's get concrete. The vision doc says the user writes four things. Read me the four.

GUEST: Schemas for what the data is. Transactions for what can happen to it. Components for how it looks. And a contract for each module's routes, bound to its views and handlers, for how it's organized. Everything else is a declaration or a derivation.

HOST: Start with schemas.

GUEST: There's a household app in the repo, a shared shopping list and a receipts book for a couple. Its receipt schema is one small file. A receipt is an object with an ID whose kind is "Receipt", a shop name that's a single line of at most sixty characters, a total that's a money value from the money package, who paid, which is a closed choice between the two members, and an optional note that's a paragraph of at most five hundred characters. That's the whole file.

HOST: And that gives me what? Types, obviously.

GUEST: Types, a validator, a codec, a generator for property tests, and docs. Principle four: everything is a schema, declared once. And notice "who paid" isn't a string. It's an enum of two names. The principle says closed vocabularies wherever a string would do, because a closed set is something a checker can reason about and a generator can cover.

HOST: Parse returns what? Please don't say it throws.

GUEST: It returns a `Result`. Either OK with the value or an error with a code. Throwing is for defects: bugs, broken invariants, things no caller is meant to handle. Expected failures are values. That's a rule the checker enforces too: a bare `throw` in app code is an error, and so is a `Result` you never read.

HOST: An unread `Result` is an error? That's going to catch me.

GUEST: It caught me plenty. It also catches the bug where you save something, the save fails, and the page says "saved."

HOST: Okay. Stores and transactions.

GUEST: Let's use the todo app, golden-1. It has a board: lists, and todos inside lists. The board is a store made from the board schema, with an ID, "api dot board." And right beside it is an invariant, written as a plain function over the state: list IDs are unique, todo IDs are unique, and every todo belongs to a list that exists.

HOST: And then the transactions.

GUEST: One file each. "Add todo" is a transaction on the board with the name "api dot addTodo" and a payload schema: an ID, the list ID, a title between one and a hundred and twenty characters, and a priority that's low, normal or high. The body is a pure function from the old state and the payload to the new state. If the todo's ID already exists, or the list doesn't exist, it returns the state unchanged. Otherwise it appends the todo, not done. And it's marked as concurrent with "rebase", which means when two writes race, this one is re-applied on top of the other.

HOST: That's a reducer. I've written a thousand of these.

GUEST: It is a reducer, and I'm happy it's familiar. Principle nine is "in-distribution where free": TypeScript, JSX, familiar names. The difference is what surrounds it. A transaction is the only way to change a store. It has a name, so it lands in the log, and the log is the basis for undo, replay, audit and recorded sessions. It's pure, so it can be explored and proven. And a component has to declare which transactions it calls, in a `uses` export, so the checker knows who can change what.

HOST: Walk me through the log. What can I do with it that I can't do with Redux devtools?

GUEST: The log is the ordered record of transactions, navigations and resource events. In dev, the runtime is queryable: state, dependency graph, render tree, accessibility tree and the transaction log are endpoints a tool can ask for. The command line also serves MCP and a language server, so an agent can ask the running app what state it's in instead of guessing from source. That's principle six: the runtime is inspected rather than reasoned about.

HOST: Components. The todo row.

GUEST: The todo row takes one prop, a todo, declared as a schema in the same file. It lays out a box that's a column on small screens and a row from the medium breakpoint up, with spacing and a card background, all named tokens, no raw values. Inside it there's a checkbox with an ID built from the todo's ID and a label that reads "Done:" and the title. A small text badge for the priority, in the accent colour and border when it's high and the secondary colour otherwise. And an edit link.

HOST: And the link is a plain string, I assume. A path in quotes.

GUEST: You assume wrong, and I enjoyed that.

GUEST: The link isn't a string you type. It's `todos.href`, with the route name "todos dot edit" and the list and todo IDs. The contract declares the edit page's path once, with a params schema. Links, clients and the module's public routes all derive from that one declaration. If you write a path by hand, that's an error, E fifteen-oh-one. If you rename the route with the codemod, every link moves with it.

HOST: And clicking the checkbox?

GUEST: That's the nice part. It doesn't call the server directly. It sends a "toggle todo" write through the board's outbox, based on the head of the board the page last read. The outbox keeps the write if the network is down, sends it in order when it comes back, and the live board shows the result. So the row component doesn't know or care whether you're online.

HOST: You said "module" a few times. What's a module here?

GUEST: A vertical slice of the app: schemas, routes, components and handlers, with a manifest that declares its public surface. The module file lists its dependencies, which capabilities it uses, what it exports to other modules, and the grants it gives to libraries. The receipts module in the household app, for example, lists the members module, a charts library, and the standard packages for internationalization, messages, money, Postgres and text. One module may import from another only what that module lists as public. Reaching for anything else is an error at the import, E eleven fifty-one, and the fix is a visible change to the other team's manifest, which is exactly the conversation two teams should have.

HOST: And above modules?

GUEST: The topology. A file called `topology.ts` at the root that says which deployables exist and which modules each one serves. The todo app has two. A deployable called "web" that's a client app serving the todos module, with native shells declared for Capacitor and Tauri. And one called "api" on Node, serving the API module, the digest module and sessions, keeping its state in SQLite.

HOST: So the browser app and the API are separate artifacts, declared in one place.

GUEST: Each deployable builds to one artifact. A client one builds static files, a node one builds a server entry, a static one prerenders one file per route. The household app is one node deployable with Postgres. And an app with no node deployable at all has no server. Nothing in it answers a request. That's a first-class shape, not a degraded one. The static site builder persona's question is "does an app with no server carry no server code, config or vocabulary?" Mostly yes today. One review found that a no-server app still imports the `topology` function from the server package, which is the wrong name to carry. That fix is on the list, not done.

HOST: Reactivity. You said Solid-style signals. Do I write signals?

GUEST: Mostly you don't see them. You read a store by key, you write it through transactions, and the compiler turns your JSX into DOM operations bound to what each piece reads. Props are getters, which is why destructuring them is an error: it would read the value once and lose the binding. The compiler rewrites the simple cases for you and offers the fix for the rest.

HOST: State charts. You mentioned the removal flow.

GUEST: That's one of my favourite small things in the todo app. When you remove a list, it isn't deleted on the spot. A chart called the removal chart starts in "hidden." If ten minutes pass, the "expired" event moves it to "purging." If someone presses undo, it moves to "restoring." Purging can end in "removed," or, if the purge fails, it compensates by restoring. Restoring ends in "kept" or, if that fails too, "stuck." Six states, six events, three final states. It's a declaration, and because it compiles to a store with one transaction per event, the explorer can walk every path through it.

HOST: And "stuck" is honest.

GUEST: "Stuck" is a state I want every workflow to admit it has.

HOST: Where does a chart like that run? On my laptop the tab closes and the ten minutes never happen.

GUEST: Right, for a long process you'd put it in the workflows package, which runs a chart per instance in one server store and runs its steps as jobs. In the todo app the removal lives on the API side, with its own server stores and jobs. The point of making it a chart is that the "what if the undo arrives during the purge" question has an answer you can read off the declaration.

## 4. The server, the boundary, and identity as a seam (minutes 27 to 36)

HOST: Let's go server side. Show me an action. Something with money in it, because money is where frameworks go to die.

GUEST: The household app's "record receipt" action. It's bound to the receipts book page through the contract, with an input schema for a new receipt. When the form posts, the first thing it does is parse the amount as money, in the currency given, using the page's locale. Parsing can fail four ways, each with its own code: unreadable, too many decimals, a currency mismatch, or an overflow. The action switches over those codes and returns a field error on the amount, with the message text loaded for that locale.

HOST: So a typo in the amount is a value, not a crash.

GUEST: A value, with a closed set of codes the checker knows. Then it makes the receipt's ID from `ctx.random`, never from a global. Then it opens a database transaction through the Postgres package. Inside, it counts the receipts. If the book already holds two hundred, it returns "not saved." Otherwise it inserts the row, with every value sent as a numbered parameter, never spliced into the SQL text. If the book was full, the form gets a field error on the shop saying the book is full.

HOST: Why count inside the transaction? I'd have checked first.

GUEST: Because two people tapping "save" at once is the household app's whole life. The Postgres package runs a transaction at serializable isolation by default and reruns your function if the database reports a serialization failure, up to three runs in all, and then gives you a conflict error. So the count and the insert are judged together. If you want weaker isolation, you can ask for it, but you have to write the reason as a literal string, and `keel review` lists every place you did.

HOST: You keep doing that. "You can, but you have to write down why, and it shows up in review."

GUEST: That's the pattern of the whole framework. I call them escapes. There's always a named way out, and every named way out is counted and listed. Nothing is impossible. Everything is visible.

HOST: The boundary. In the frameworks I know, server code leaking into the client bundle is a classic. A secret in a file that got imported by the wrong component.

GUEST: Keel reads it from placement. A file named something dot server, or something dot guard, is server-only. In every browser build, the Vite plugin loads a stub for it instead, where each export throws if called. Then, after bundling, it walks the whole output graph, workers and dynamic imports included, and fails the build with E ten-oh-seven if a server-only file, a Node built-in or a file using a loader, action or guard is still in there.

HOST: And the limits? I've read your threat model, so don't skip them.

GUEST: Good, because they matter. A value in a file that isn't server-only ships if a browser file imports it. If you hard-code a secret in a schema file, or a shared helper, it's public, wherever that file lives. And on a client-only deployable, loaders, actions and guards run in the browser, so of course they ship. The threat model says all of that in a "limits" line right under the protection. A way around a protection that the limits don't describe is a finding. A limit that's written down is published on purpose.

HOST: Personal data. I saw `.pii` on some schemas.

GUEST: In the household app the member's email is marked personal data of class "contact" and the name of class "name." Once a value is marked, the framework treats it differently in a lot of places. Server log lines replace it with a marker. A form control bound to it reports its input to observers as a row of x's. A store in browser-reachable code holding a personal data class the module didn't list in its `clientPii` is a check error. And secrets are their own type: a secret value prints as "secret" in brackets to every serializer, and putting one in a URL or in a loader's output is an error.

HOST: What doesn't it catch?

GUEST: Plenty, and the docs list it. The log scrub finds a value as written and under a list of common encodings, and the section names the encodings it doesn't follow, like a copy escaped three times over. The rule that tracks a revealed secret follows it through one file: pass it through a helper in another file, and the trail ends. The sentence in the spec I like best there is: "The rules stop accidents: an author who means to store a secret can." That's the honest scope.

HOST: Auth. Every framework eventually grows a login system. Where's yours?

GUEST: There isn't one, on purpose. Keel authenticates no one. It never reads, writes, mints or stores a credential or a sign-in session. It gives you a seam. You write a file next to the topology called `identity.server.ts` that exports an `identify` function and, optionally, a `handle` mount. `identify` gets the request and answers a user ID, or an empty string for no one. Keel carries that ID to guards, loaders and actions, and that's all it does with it.

HOST: So the household app uses what?

GUEST: It uses an auth library, better-auth, declared in the topology as a plain package with the reason "sign-in, behind the app's identity seam." The identity file does three things. If the server starts without the sign-in library's secret, it refuses to start: fail closed. If a request carries an authorization header, that header alone decides: a bad, expired or revoked token is no one, and it doesn't fall back to the cookie. Otherwise it asks the library for the session from the cookie. And the mount passes the library's endpoints through, turning a native form post into the JSON the library wants, and redirecting back to the page the guard sent you from, but only to a page that's actually in the app's route table.

HOST: That last part sounds like where open redirects come from.

GUEST: It's exactly where they come from, which is why the return target goes through a function that answers only a page of the route table, root-relative. A `next` value naming anything else is ignored. And the threat model says plainly that `identify`, and the library it calls, are trusted completely. If your auth library has a flaw, that's that library's flaw. Keel's claim is that it carries the answer faithfully and puts no other way to set the user anywhere: no header, cookie, search or body value from the client sets it.

HOST: And an app that doesn't want users at all?

GUEST: Then it has no identity file, every guard sees no one, and the server answers the "who am I" endpoint with a 404. Identity is opt-in. A front end with no server is first class, and a server with no users is too.

HOST: The content security policy. Everyone says they have one. Most of them are "unsafe-inline" with extra steps.

GUEST: Every production document from a node deployable carries a policy with `default-src 'none'`, a script nonce that's new on each response, no base URI, no objects, no framing, forms posting only to the same origin, and Trusted Types required for scripts. The document is marked no-store so no cache replays its nonce. The only inline script is the page state, and it's JSON. Fonts are self-hosted, so nothing loads from a third party at runtime. To let an image or an API call through from another origin, you declare that exact origin with a reason in the topology. Scripts and styles take no declaration.

HOST: Limits.

GUEST: Dev sends the policy as report-only and allows inline styles. A client or static deployable's policy is a file its host serves, with `script-src 'self'` and no nonce, so it's as good as the host that sends it. And a declared connect origin can receive anything the page holds. Declaring an origin is trusting it.

## 5. Proof, simulation and the ledger (minutes 36 to 45)

HOST: You opened with "the ledger." Explain it like I've never seen it, because I haven't.

GUEST: Every public function and every clause of the spec gets a line in a file called the ledger, with the strongest evidence that exists for it. The evidence has rungs. "Proven" is the top. "Exhaustive" means we explored every case from a chosen state, payloads or depth. "Probabilistic" means properties over generated inputs, or simulation, with seed counts. "Example" is hand-written cases. "Monitored" is tallies from production. And "none" means nothing shows it yet.

HOST: And you print "none" out loud?

GUEST: The ledger prints it. Principle eleven is "claims lag machinery": the ledger reports only rungs that exist, and marketing follows the ledger. So here's the ledger as it was committed on the thirtieth of November. Two thousand two hundred and thirty-six spec clauses. Fifty-six proven. Six exhaustive. Three hundred and eleven probabilistic. One thousand eight hundred and fifty-four by example. Nine with no test yet.

HOST: So most of it is example tests. That's what everyone has.

GUEST: Most of it is example tests, yes, and I'd rather say that than round it up. What's different is that the ledger can't go backwards quietly. A build that lowers a rung, or raises the count of `unsafe` uses, fails the ledger check. A section marked conformance-covered with an untested clause fails. And a rung only counts while the test that gave it passed at the test file's current content. Change the test, and the evidence is stale until it runs again.

HOST: Conformance-covered. Where do those tests come from?

GUEST: From the spec, before the implementation. Each spec section is a short document with numbered clauses. A separate agent, the conformance writer, writes the tests from the section's text and is not allowed to read the implementation. Then a different agent builds the thing. If the builder thinks a test is wrong, it doesn't edit the test. The dispute goes back to the conformance writer, or to an RFC that changes the spec.

HOST: So the spec is the product.

GUEST: The vision doc says that: the product is the spec, its conformance suite and the feedback loop. Runtimes are borrowed where they're mature. Counted from the status line of each section at this commit, there are a hundred and seventy-five spec sections across the kernel and the standard library. Eighty-seven are conformance-covered, sixty-eight implemented, and twenty proposed. None is frozen yet. Frozen is the last state a section can reach, and nothing gets there before the stages that prove it.

HOST: Okay. Show me a proof. A real one. I don't believe you.

GUEST: Back to the board in the todo app. Remember the invariant: unique list IDs, unique todo IDs, every todo in a list that exists. There's a test file that hands six transactions, add list, add todo, toggle, edit, hide list and show list, to a function called `prove`. It translates each transaction's own source into a model for Z3, the solver, and proves by induction that if the invariant holds before the transaction, it holds after, for every state and every payload the schemas allow. The test asserts all six names come back proven, and that a Z3 version was reported.

HOST: Every state. Not every state you thought of.

GUEST: Every state the schema allows. That's what induction buys you. And beside it there's an explore test, which is the bounded version: from a fixture board with a Home list holding Milk and Bread, it applies four transactions with a small, chosen set of payloads, two IDs per kind, one the board holds and one it doesn't, two titles, two priorities, to a depth of three, and checks every sequence. The proof covers what the explorer can't reach. The explorer gives you a readable counterexample when something breaks.

HOST: And this isn't some special test harness only you can use.

GUEST: It's `@keel/testing`, the same package an app author gets. The rule is that the framework is tested with the same rungs it hands you. One of the persona questions is literally "are the tests, checks and evidence the framework uses on itself available to you, from the same command?"

HOST: Simulation. You promised me the outbox.

GUEST: This is my favourite test in the repo. Same board, Milk and Bread, at head two. A simulated page drains the outbox. The user marks Bread done, based on head two. Then the user edits Milk to "Oat milk" with high priority, based on head three, the board after that first write. Both go through the outbox to a real API app running inside the simulated network. And then `simulate` runs that scenario under generated schedules: delays, faults and orderings as inputs, seeded, so a failing seed replays and shrinks.

HOST: And it asserts what?

GUEST: That every write still in the outbox at the end is queued, in conflict, or failed: nothing in a made-up state. And that every write that left the outbox was applied exactly once. If the toggle left, the server's log holds exactly one toggle and Bread is done. Same for the edit. That's the double-apply bug every offline app ships at least once, and here it's a property over schedules instead of a hope.

HOST: How do I know the simulation itself is honest? Simulators drift.

GUEST: Under `keel test`, the law check is on by default. Every simulation run that passes is run a second time with the same seed, and the two traces are compared. If they differ, the test fails with E seventeen twenty-nine. So if anything in the run reads real time or a real random, you find out. That check earned its keep, by the way. A hands-on review of the kit found that simulating over a full server app with a POST failed the replay check, and passed only with the law turned off. That's open on the list: find the nondeterminism, and make the error print the two trace entries that differ.

HOST: You volunteered a bug in your own simulator.

GUEST: You'd have found it.

HOST: Mutation testing. You mentioned it in passing, and I've seen teams try it and give up.

GUEST: The kernel packages run Stryker. The floor is eighty percent for schema, reactive, store and router, and seventy elsewhere. The road-to-public list sets higher targets by tier: tier one is the packages where a bug means data lost or leaked, access granted wrongly, or a wrong program passing the gate, and their target is ninety. A surviving mutant either gets killed by a new test, or written into a justified list with a reason like "equivalent" or "unreachable" and a sentence. It runs nightly in CI, and in bounded chunks locally.

HOST: Accessibility. People say "we're accessible" and mean "we ran a plugin once."

GUEST: A few layers. The UI components' types require the props accessibility needs: a heading level, an image's alt text or an explicit "decorative," a label on every input, select and checkbox. Leave one out and it's E eighteen-oh-two at check, not a browser warning. Text contrast is judged from your tokens, per colour scheme and breakpoint, and again in every theme combination you declare. The style vocabulary has no z-index, no order, no outline, so no app style can scramble the focus order or remove the focus ring. And at render, in tests, axe-core runs after the first render and after every event you fire. And the ledger carries accessibility items per route by rung, the same as clauses. I won't claim WCAG conformance for an app. I'll claim the checks the ledger shows.

HOST: End-to-end tests?

GUEST: `keel test` with the e2e flag runs test files against the app's built deployables in a real browser, through a serve helper in `@keel/testing`. It's on the main line and green in CI. The last step before I call it done is moving the repository's own smoke tests onto it, so the framework stops having a private harness the users don't get.

## 6. Agent first: what that means, and who it's for (minutes 45 to 52)

HOST: Let's talk about the agent-first part properly, because it's the headline and it's the thing a sceptical engineer will roll their eyes at. What does an agent get that I don't?

GUEST: Mostly the same things, in a form it reads word for word. When you run `pnpm create @keel/app` with a folder name, it asks nothing. It writes the project, an `AGENTS.md`, and a copy of each Keel skill under the project's `.claude` folder, byte for byte the ones the command line ships. Those skills are short instructions for one job each: pages and forms, server code, data and offline writes, testing, proofs, deploying, personal data and compliance, reading review output, writing a library, errors, motion. There's a first one called "keel" that tells you the shape of an app and which skill to load next. After an upgrade, `keel docs --sync` refreshes them.

HOST: So it's documentation with a different file name.

GUEST: Partly. Three things make it more than that. First, the spec is small enough to load: `keel docs` lists the areas, an area lists its sections, and a section fits in a few thousand tokens. An agent never has to read the whole spec. Second, the diagnostics carry their fixes, and those fixes are tested. The checker's spec says every fix a diagnostic carries is applied to its fixture with `git apply`, and re-checking must report no diagnostic of that code. An agent that applies the fix converges. Third, the structure-changing operations are commands. `keel scaffold` makes a module, route, component, store or service. `keel codemod` renames, moves and places things. Multi-file consistency is never a hand edit, for the agent or for you.

HOST: Does it actually help agents, though? Measured?

GUEST: There's an agent benchmark in the repo. `pnpm eval` runs a task against a spec slice and a skill, loops the agent through check and test, and records whether it converged, the iterations, the tokens and the `unsafe` count. Skills have evals too. What I don't have yet is the head-to-head: an agent building the same app in Keel and in other frameworks, with the results produced by CI. That's on the list, and the rule we wrote for ourselves is that until it exists, the site claims nothing about it. So today I can tell you why I believe it helps. I can't hand you a number.

HOST: I'll hold you to that. Now flip it. Does designing for agents hurt people?

GUEST: That's the persona file's job. Every persona has a human form and an agent form, and a flow passes only when both get through. The agent form is the stricter test of whether the docs and errors are complete. The human form is the stricter test of whether they're short. When they pull in different directions, the decision has to say which persona it fails and why it's still right.

HOST: Give me a case where a person does something the agent can't.

GUEST: Approvals. When a library wants to run code on your machine at check time, or carries `unsafe` calls, a person has to approve it at a terminal, with `keel grants --approve` and the package and version. That writes a digest of every file the code can load into a committed file. The keel skill tells the agent in so many words: show a person `keel grants`; only they approve. An agent can add a library to a manifest. It can't vouch for it.

HOST: And who's this really for? Pick one person.

GUEST: If I pick one, it's the product engineer on a small team who wants an agent to write most of the app and wants to sleep at night. Client and server, sign-in through a library they chose, a database, deployed to one box. Their question is "how many commands and how many concepts from an empty folder to a deployed page?" And right behind them, the enterprise lead, whose question is about two teams not breaking each other and upgrades not breaking anyone. The module boundaries, the frozen spec and the ledger are for that person.

HOST: How did the hands-on reviews go? I assume you made someone try it.

GUEST: Two persona reviews are in, both from the packed kit, an outsider's view. A component library author, and a product engineer adding a third-party library. Both verdicts were "yes, with pain." The product engineer got from an empty folder to a server page with a loader and an action, a library installed and drawing in a browser, in about twenty-five commands and six misreadings of the docs.

HOST: Six misreadings is a lot of misreadings.

GUEST: It's six bugs in the docs, as far as I'm concerned, and they're on the list as paper cuts. The bigger ones: there was no install path for an outsider, because the packages aren't on a registry. That's partly fixed: `pnpm create @keel/app` exists and is green in CI, and the kit README recipe for installing before npm is the piece still being confirmed. A library couldn't ship a look of its own, which is now designed and built: a library ships a tokens object that the app spreads into its own tokens file, with names namespaced by the library's ID. And the review found that a library's tools could run any code at check time with nobody approving anything, which is what led to the grants and approvals I described.

HOST: And Keel itself. Who wrote it?

GUEST: Agents, mostly, the same way I'm asking you to build apps. I set direction, decide and review. A spec section gets written, a conformance writer that can't see the implementation writes its tests, a builder builds it, a red team tries to break anything that guards a boundary, and an integrator lands it. The repo holds the memory: a plan with numbered decisions, a handoff file that says what's true right now, and the ledger. If the framework couldn't be built this way, I'd have no business telling you to build apps this way.

## 7. The edges: plain packages, libraries, host elements and `unsafe` (minutes 52 to 58)

HOST: Here's where I'd push hardest as an architect. I'm not going to rewrite date-fns in Keel style. I'm going to `pnpm add` it, and zod, and some React-only widget my designer loves. What happens?

GUEST: Keel calls those plain packages: code no rule of the checker reads. You can use one, but you declare it, in the topology, under the deployable that uses it, with a reason. The household app declares three for its server: the auth library, PGlite for development and tests, and the `pg` driver, each with a sentence saying why. An undeclared one is E eleven seventy-five.

HOST: And once I've written my little sentence, it's a free-for-all?

GUEST: Once declared, it's fenced, not judged. The checker doesn't pretend to have read it. It can't import Keel's kernel or a Keel library: an import like that, in any literal form, is an error. Every file the build loads is classed as app, library, kernel, plain or built-in, by one resolver used by the check, the builds, the dev server and the tests, and the build refuses a file it neither judged nor fenced. And `keel ships`, and the evidence bundle, list each plain package with its reason. But in the browser, a plain package has the page's rights within the content security policy. On the server, it has the process's rights. The threat model says so.

HOST: The React widget specifically. I can't drop a React component into a Keel page, I assume.

GUEST: Not as a Keel component. There's one element for code that owns its own DOM: `Host`. You give it a schema-typed value and three functions, mount, update and dispose. That's how a chart library, d3, or a standard custom element gets a node to draw into. It's client only, it's opaque to the test harness and to replay, and every host element is counted in the ledger beside `unsafe`. There's an example of a d3 chart being built in a lane, not merged yet. Whether a React-only widget is worth hosting that way is your call. Keel won't stop you, and it won't pretend it can see inside.

HOST: Keel libraries, then. Third-party code written for Keel.

GUEST: A library ships its source and a module manifest, and the app checks and compiles it as its own code. Every rule, the type pass included, runs over the library's files as if they were one of your modules, and nothing turns a rule off there. Personal data, secrets, the security policy, accessibility: all of it. A library that wants a capability, like the network or the clock, needs a grant in the app module that uses it. A library with tools that run at check time, or with `unsafe` calls, needs a grant and a person's approval pinned by digest. Change one byte of an approved escape and the check fails until someone approves it again.

HOST: And the library's own tests? If it says "my parser is proven," does my ledger say proven?

GUEST: No. The app recounts the library's `unsafe` uses and host elements itself, and refuses a library whose shipped ledger states other counts. But the library's rungs are shown as claimed, with its version: the author's word, counted in none of the app's rungs. Verifying a library's evidence from its shipped run report is a later step, not built.

HOST: `unsafe`. Your escape hatch. How many are there in Keel itself?

GUEST: The ledger of the thirtieth of November counts forty-four. Each one lives in an `unsafe` folder, inside an `unsafe` call, with a reason of at least eight words. App code can have them too, under the same rules, and they're counted the same way. The golden apps are held to zero: they're proof vehicles, and each passes check and test with no rule switched off and no file under `unsafe`.

HOST: Forty-four in the framework, zero in the apps. Okay, that's a good ratio to say on air.

GUEST: The framework is where the platform's untyped edges get wrapped, so that's where they belong.

HOST: Now the nasty one. The agent ignores the rule. Not by casting: by weakening the test until it passes. That's what I'd see in real life.

GUEST: That's what `keel review` is for. Over a range of commits, with no network request and no project code run, it lists every opt-in by name and every workaround by its shape. A cast or a suppression in a place the checker doesn't read. A computed module specifier. A dependency override or a patch. An install script. A changed check, type, lint, test or CI configuration. Fewer assertions. Fewer personal data marks, secret declarations or guards than before. Its baseline is read at the start of the range, so a change can't accept its own escapes.

HOST: And what slips past it?

GUEST: The spec lists it. A capability reached through a value from another file or a parameter. An escape inside a dependency's published code. Behaviour that depends on run-time data. And a test that asserts the wrong thing at full strength. If the agent writes a confident, wrong test, `keel review` doesn't know. That's why the conformance tests come from the spec, written by someone who can't see the code. For your app, that someone is a reviewer, and there's a skill for reading review output that's explicitly not allowed to approve anything.

## 8. Security claims: what's verified and what's trusted (minutes 58 to 63)

HOST: You've cited the threat model a dozen times. Let me be the cynic. Every project has a security page. How is yours verified rather than asserted?

GUEST: Three ways, and a fourth thing that isn't verification but matters. First, structure. The threat model names seven trust boundaries: requests into a server, what a deployable sends a browser, calls between deployables and to third parties, native shells, the server's log and storage, the build machine, and libraries. Every protection under them is one testable sentence, with the spec section that makes it and the diagnostic or refusal that enforces it. Second, those spec sections have conformance tests written from the text by an agent that can't see the code, and their clauses sit on the ledger like everything else. Third, any lane that guards a boundary gets a red-team pass that tries to break it with the lane's own command line before it lands.

HOST: And the fourth thing?

GUEST: The limits. Under every protection there's a line that says where it stops, taken from the section itself. A limit that's written down is published on purpose and isn't a finding. A way around a protection that the limits don't describe is a finding. And there's a short section at the end called "not stated in the spec," listing two things that hold in the code but that no section states, so the document doesn't claim them.

HOST: You don't claim things your own code does?

GUEST: Not until a section says it and a test holds it to that. One thing we learned from the red teams: when a review keeps finding one more place a rule missed, the rule works by listing places, and you'll never finish the list. So we restate the claim to what holds by construction, and say the rest out loud as a limit.

HOST: Give me the uncomfortable ones. The build machine.

GUEST: The check imports no app code but packages that are declared, granted and, if they're installed from outside, approved by a person. But an approved library tool runs on your machine at check time with your full rights, and `keel grants` tells you that before you approve. The project's own configuration and its tests run with your rights too, the same trust as running its test suite. The rules a library brings run behind Node's permission model, and Node itself calls that model a seat belt, not a wall against code written to break it. And `keel dev` and `keel test` run judged code with no wall at all. If you open a checkout you don't trust, treat it like any checkout you don't trust.

HOST: Sessions and cookies.

GUEST: Keel's own cookie is a caller cookie, signed with the app's secret, `HttpOnly`, `SameSite=Lax`, and named with the `__Host-` prefix over https. It grants nothing. The threat model says so, and says that whoever holds the app secret can sign a caller, and a user assertion between deployables, that every deployable accepts. Over plain http, a sibling host can plant a cookie. Use https.

HOST: Rate limiting? Denial of service?

GUEST: Out of scope beyond the caps the sections state: a body size cap, a cap on open streams, per-caller channel caps, report and ingest bounds. Keel counts no addresses. Limiting by client address is the proxy's or the platform's job, and the document says that too.

HOST: And for a compliance owner, the auditor type. What do they get?

GUEST: `keel evidence` writes a bundle that holds no app value: IDs, codes, paths, counts and hashes. It's signed with an Ed25519 key read only from an environment variable, and `--verify` checks the key ID, the signature, every file's hash and shape, and that no file was added. The compliance owner's question in the persona file is "can they get the answer from `keel evidence` without reading the code, and can it be wrong?" The first half is built. The second half is exactly what a compliance review persona is going to try, and that review hasn't been run yet.

HOST: Has anyone outside tried to break it?

GUEST: No. Nobody outside has used it at all. The threat model is written for the people who'll try, and it says how to report privately. Until they do, everything I've told you is checked by us, against a written claim, with its limits next to it. That's the honest level.

## 9. The weak spot: it's too slow (minutes 63 to 69)

HOST: Okay. You said "slow" in the first minute. Let's have it.

GUEST: A check of a small app takes several seconds today. Keel's own full verification, every suite, the builds, the ledger, takes around forty minutes. For an app developer saving a file, several seconds is too long. For a library developer it's worse, because every check judges every library from source. And for us, a forty-minute whole run taxes every other piece of work. I think it's unacceptable, and I've put the speed work ahead of every feature lane until it's fixed.

HOST: Why is it slow? You're not doing anything a type checker doesn't do.

GUEST: We're doing a type checker's work and then a lot more. The check runs every rule over your app, and over every Keel library you use as if it were your own code, and many rules ask TypeScript questions. Then the repo's own suites spin up real checks, real builds, real browsers, many times over. The first fix already landed: one parse per file, shared across the compiler, the check and the scaffold, where before several of them parsed the same file again.

HOST: And the easy win is caching. Cache everything.

GUEST: That's where it got interesting. While measuring, a review found that a check run twice in one long-lived process, like `keel dev`, the language server or the MCP server, could keep state from the first check that it shouldn't: trust verdicts kept by folder path, a module judged only at its first load, tool code never compared with the disk again. That can give a green that a fresh process wouldn't give. So before any speed-up goes in, those leaks get fixed, each one reproduced by a test that runs two checks in one process with one byte changed. That's being built now. A second audit found our own repo's test cache could give a wrong green too, because some things the tests read aren't in any hash. That's being fixed before we lean on the cache.

HOST: So making it faster found correctness bugs.

GUEST: It did, and I'd rather find them this way than from a user. A wrong green is the worst thing a gate can do.

HOST: What about the new native TypeScript compiler? Everyone says it's the answer.

GUEST: We measured it. Today, through its tool API, each question our rules ask the compiler costs more than in process, and a check came out slower for us. So Keel stays on TypeScript 5 for now, and we'll measure again once the rules ask far fewer questions.

HOST: So what's the plan? The real one.

GUEST: It's a design under review, not a done thing, so take it as a direction. Two levels of one command. The default, which is what every save, `keel check`, `keel dev` and `keel test` would use, judges your app's own files in full. For each library, it hashes the library's files and checks them against a committed record of what was judged about that exact version: its digest and the facts the rules found. The first time Keel meets a library, after an install or an upgrade, it judges it from source, once, and writes the record. Your teammates and CI then pay only for verifying the digest.

HOST: That sounds like trusting a cache with my security rules.

GUEST: It's the right worry, and it's why the second level exists. A full check re-judges every library and the kernel from source and fails if anything it computes differs from the committed records. The design makes the full level mandatory where code leaves your hands: a production build, packing a library, approving a grant, writing evidence, and every frozen CI run. So a boundary finding can never be deferred past the point where code ships. And the default only trusts a record whose digest matches the bytes on disk.

HOST: Is that approved?

GUEST: No. It's a drafted RFC with an adversarial review running against it, and there are open decisions for me to make: the flag's name, exactly which commands force the full level, whether CI is always full. If the review finds it weakens a guarantee, it changes or it doesn't ship. What I'll commit to is the goal: a fast default loop for the code you're writing, and a full check before anything ships.

HOST: And the forty minutes?

GUEST: Part of that is how the repo runs its own suites: how many workers run at once, what reruns when one file changes, a command-line test suite that nearly every change reruns today. There's an audit of that with a proposal. It's work in the repo, not a design question, and it's next in line behind the check itself.

HOST: I'll say it: it's refreshing to hear a framework author open with "it's slow."

GUEST: It's the first thing you'd notice. I'd rather you hear the plan from me.

## 10. Quick-fire round (minutes 69 to 73)

HOST: Quick-fire. Short answers. Dark mode?

GUEST: Built. An app names one or both colour schemes, and with both, the visitor's system setting or a scheme picker decides. Contrast is judged in each.

HOST: Themes beyond light and dark?

GUEST: On the main line and green: named partial token sets switched by a visitor's choice, high contrast or print. The guide from a design file to a styled app is the piece still owed.

HOST: Motion?

GUEST: Built: motion tokens, enter and exit, page transitions, and reduced motion honoured everywhere. Confirmed in Chromium. A few parts, like cross-document transitions, have never run in a browser, and the docs say so.

HOST: Data tables?

GUEST: Built. The sort and filter live in the route's search, so a sorted page is a URL, and one query function runs in the loader and in the client store, so both compute the same rows.

HOST: Realtime?

GUEST: Built. A write names the channel it changes, and a channel route following the database hears each commit, on every process sharing it. The live package keeps a client store current by re-reading through its loader after each push.

HOST: Conflicts?

GUEST: Built. The conflicts package finds races among rebased offline writes, and the Postgres package returns a conflict error after its reruns.

HOST: Long-running workflows?

GUEST: Built: a state chart per instance in a server store, steps run as jobs, with schedules beside it.

HOST: Internationalization and money?

GUEST: Built on the platform's `Intl`. Locales, number formats, plurals with exact forms, message sets, money parsing and formatting, and ISO date and time values. No polyfills.

HOST: Native mobile?

GUEST: Capacitor for Android and iOS, Tauri for desktop, from the same client build, with the shell supplying storage and network. In the todo app, a recorded session replayed inside the Tauri shell gives the same server state as the simulation. Testing on real phones is still owed, and anything the threat model says needs a device is listed as unproven.

HOST: Talking to services I don't own?

GUEST: Typed service clients, checked against a contract, and an OpenAPI import. A service call follows no redirect, reads a bounded body and never throws.

HOST: Deploying?

GUEST: `keel build` gives a node deployable a `server.mjs`. You set a port, a secret and the origin. There's a health endpoint that answers 503 when an instance should be replaced.

HOST: Recorded user sessions?

GUEST: Exists, and it's being redesigned in a lane, not merged: a write-only ingest with a short-lived signed upload grant, and no way to read recordings back through the app.

HOST: Embedding Keel in one corner of an existing site?

GUEST: A real persona, and an open question. A review of that case is next on the list, and I won't claim it until it's done.

HOST: Node version?

GUEST: Twenty-four. Locally, in CI, and as the supported floor.

HOST: Browser devtools extension?

GUEST: Planned, not built. The runtime is queryable today through the inspect endpoint, MCP and the language server. The extension waits for the freeze.

HOST: Last one. Any naming trouble?

GUEST: One I know of, and it's the binary. Another product already ships a global command called `keel`. In one review it answered instead of ours and printed its own help. Picking the binary name before npm is on my list of things only a person decides.

HOST: That's the most relatable bug of the episode.

## 11. Where it stands, and what's next (minutes 73 to 76)

HOST: Sum it up honestly. Where is Keel today?

GUEST: Pre-zero-point-one. Nothing is stable and nothing is published. Every package is private, and the licence is decided at the public release. The repository has forty-two packages: sixteen in the kernel and twenty-six in the standard library. The kernel spec is provisionally frozen, which means I prefer changing it by RFC over working around it, but no section is marked frozen yet, and none will be until the stages prove it. Most of what we talked about today is built and on the ledger. Some of it is built and needs work, like the simulation replay bug, the no-server app's import, and the paper cuts from the reviews. And some is a goal not yet realised: the fast check, the head-to-head numbers, the device testing, the remaining persona reviews.

HOST: What has to happen before you'd call it public?

GUEST: The bar we wrote is that Keel goes public when a serious engineer, an auditor and a first user can each push on it and it holds. In order: the speed work first. Then a queue of lanes that are built and waiting to land, things like the device work, document heads, images and the sessions redesign. Then the rest of the persona reviews: a static site, a designer re-theming an app, a compliance owner reading the evidence, a tester, a service library, a plain npm package inside an app, a storefront, a multi-tenant product, and the embedded case. Then a docs sweep, a publish dry run with provenance from CI, a clean runner that scaffolds from the packed packages and checks, and a release checklist.

HOST: And nothing gets cut to hit a date?

GUEST: Nothing is cut from the kernel or the standard library to get there. If something isn't ready, the date moves.

HOST: Final question. I'm a senior engineer. Say Keel ships. Why do I try it on a weekend?

GUEST: Because you'll hand an agent a module, and when it's done you won't have to wonder what it broke three files away. The checker will have told it, with the fix. The board in your app will have an invariant that's proven, not hoped for. The offline writes will have been simulated under schedules you'd never think to write by hand. The secret won't be in the bundle, and if you tried to put it there, the build would have said no. And when you want out of a rule, there's a named door, it's counted, and your reviewer sees it. That's the framework I wanted for myself. I'd like to hear where it breaks for you.

HOST: And if it's slow?

GUEST: Then I didn't finish the job I told you about, and you should tell me.

HOST: Deal. Thanks for being a good sport about the eight-word rule.

GUEST: Thanks for asking the questions I'd have dodged on a worse day.
