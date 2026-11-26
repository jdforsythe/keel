import { SERVER_ONLY_NAME } from "@keel/compiler/internal";
import ts from "typescript";
import { evaluatedCalls } from "./evaluatedCalls.ts";

/** Whether `sym`, through aliases, re-exports and `const t = task` chains, is `@keel/reactive`'s `task`. */
function isTask(sym: ts.Symbol | undefined, checker: ts.TypeChecker): boolean {
  let s = sym;
  for (let i = 0; i < 16 && s !== undefined; i++) {
    if ((s.flags & ts.SymbolFlags.Alias) !== 0) {
      s = checker.getAliasedSymbol(s);
      continue;
    }
    const d = s.valueDeclaration;
    if (
      d !== undefined &&
      ts.isVariableDeclaration(d) &&
      d.initializer !== undefined &&
      ts.isIdentifier(d.initializer)
    ) {
      s = checker.getSymbolAtLocation(d.initializer);
      continue;
    }
    break;
  }
  return (
    s?.declarations?.some(
      (d) =>
        ts.isFunctionDeclaration(d) &&
        d.name?.text === "task" &&
        /(?:^|[/\\])reactive[/\\](?:dist[/\\])?src[/\\]task\.(?:d\.)?ts$/.test(d.getSourceFile().fileName),
    ) === true
  );
}

/** A value import's or re-export's target in `files`; a type-only one (`import type`, every specifier a type) is none. */
function valueTarget(
  st: ts.Statement,
  checker: ts.TypeChecker,
  files: ReadonlyMap<string, ts.SourceFile>,
): string | undefined {
  if (ts.isImportDeclaration(st)) {
    const c = st.importClause;
    if (c?.isTypeOnly === true) return undefined;
    const named = c?.namedBindings;
    if (
      c !== undefined &&
      c.name === undefined &&
      named !== undefined &&
      ts.isNamedImports(named) &&
      named.elements.length > 0 &&
      named.elements.every((e) => e.isTypeOnly)
    )
      return undefined;
  } else if (ts.isExportDeclaration(st)) {
    if (st.isTypeOnly) return undefined;
  } else return undefined;
  const spec = st.moduleSpecifier;
  if (spec === undefined) return undefined;
  const target = checker.getSymbolAtLocation(spec)?.valueDeclaration?.getSourceFile().fileName;
  return target !== undefined && files.has(target) ? target : undefined;
}

/** Each file's value imports among `files`. */
function importGraph(files: ReadonlyMap<string, ts.SourceFile>, checker: ts.TypeChecker): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const [name, sf] of files)
    for (const st of sf.statements) {
      const t = valueTarget(st, checker, files);
      if (t !== undefined && t !== name) out.set(name, (out.get(name) ?? new Set()).add(t));
    }
  return out;
}

/**
 * The files that run only on a server (a server-only name, or every value importer one, to a fixpoint), and the
 * files a server evaluates: everything a server entry (those and `entries`, such as a `node` deployable's
 * `routes.ts`) reaches through value imports.
 */
function serverReach(
  files: ReadonlyMap<string, ts.SourceFile>,
  paths: ReadonlyMap<string, string>,
  checker: ts.TypeChecker,
  entry: (path: string) => boolean,
): { readonly only: Set<string>; readonly reached: Set<string> } {
  const imports = importGraph(files, checker);
  const importers = new Map<string, Set<string>>();
  for (const [from, tos] of imports)
    for (const to of tos) importers.set(to, (importers.get(to) ?? new Set()).add(from));
  const only = new Set([...files.keys()].filter((n) => SERVER_ONLY_NAME.test(paths.get(n) ?? n)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const name of files.keys()) {
      if (only.has(name)) continue;
      const by = importers.get(name);
      if (by !== undefined && by.size > 0 && [...by].every((i) => only.has(i))) {
        only.add(name);
        changed = true;
      }
    }
  }
  const reached = new Set<string>();
  const queue = [...files.keys()].filter((n) => only.has(n) || entry(paths.get(n) ?? n));
  for (let n = queue.pop(); n !== undefined; n = queue.pop()) {
    if (reached.has(n)) continue;
    reached.add(n);
    for (const t of imports.get(n) ?? []) queue.push(t);
  }
  return { only, reached };
}

/** One E1209 site: its offset and whether the file is shared (also evaluated in a browser). */
type Site = { readonly at: number; readonly shared: boolean };

/**
 * E1209 (k.task): each `task` call, by symbol, in a file that runs only on a server, and each one that runs as a module
 * evaluates (`evaluatedCalls`) from a file a build evaluates (`entry`: a deployable's `routes.ts`, beyond the server-only
 * files), through every import but a type-only one.
 */
export function tasksOnServer(
  files: ReadonlyMap<string, ts.SourceFile>,
  paths: ReadonlyMap<string, string>,
  checker: ts.TypeChecker,
  entry: (path: string) => boolean = () => false,
): Map<string, Site[]> {
  const out = new Map<string, Site[]>();
  const { only, reached } = serverReach(files, paths, checker, entry);
  const roots = [...reached].filter((n) => !only.has(n)).flatMap((n) => files.get(n) ?? []);
  const evaluated = evaluatedCalls(roots, files, checker);
  for (const [name, sf] of files) {
    const serverOnly = only.has(name);
    if (!serverOnly && !reached.has(name) && ![...evaluated].some((c) => c.getSourceFile() === sf)) continue;
    const at: Site[] = [];
    const visit = (n: ts.Node): void => {
      if (
        ts.isCallExpression(n) &&
        (serverOnly || evaluated.has(n)) &&
        isTask(checker.getSymbolAtLocation(n.expression), checker)
      )
        at.push({ at: n.expression.getStart(sf), shared: !serverOnly });
      ts.forEachChild(n, visit);
    };
    visit(sf);
    if (at.length > 0) out.set(name, at);
  }
  return out;
}
