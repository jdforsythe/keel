import { SERVER_ONLY_NAME } from "@keel/compiler/internal";
import ts from "typescript";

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

/**
 * The code files that run only on a server (k.reactive Tasks, k.boundary): a server-only name (`*.server.*`,
 * `*.guard.*`), or a file every importer of which is one (at least one importer, followed to a fixpoint).
 */
function serverOnly(
  files: ReadonlyMap<string, ts.SourceFile>,
  paths: ReadonlyMap<string, string>,
  checker: ts.TypeChecker,
): Set<string> {
  const importers = new Map<string, Set<string>>();
  for (const [name, sf] of files)
    for (const st of sf.statements) {
      const spec =
        (ts.isImportDeclaration(st) || ts.isExportDeclaration(st)) && st.moduleSpecifier !== undefined
          ? st.moduleSpecifier
          : undefined;
      if (spec === undefined) continue;
      const target = checker.getSymbolAtLocation(spec)?.valueDeclaration?.getSourceFile().fileName;
      if (target === undefined || !files.has(target) || target === name) continue;
      importers.set(target, (importers.get(target) ?? new Set()).add(name));
    }
  const out = new Set([...files.keys()].filter((n) => SERVER_ONLY_NAME.test(paths.get(n) ?? n)));
  for (let changed = true; changed; ) {
    changed = false;
    for (const name of files.keys()) {
      if (out.has(name)) continue;
      const by = importers.get(name);
      if (by !== undefined && by.size > 0 && [...by].every((i) => out.has(i))) {
        out.add(name);
        changed = true;
      }
    }
  }
  return out;
}

/** E1209 (k.reactive Tasks): the offset of each `task` call, by symbol, in a file that runs only on a server. */
export function tasksOnServer(
  files: ReadonlyMap<string, ts.SourceFile>,
  paths: ReadonlyMap<string, string>,
  checker: ts.TypeChecker,
): Map<string, number[]> {
  const out = new Map<string, number[]>();
  for (const name of serverOnly(files, paths, checker)) {
    const sf = files.get(name);
    if (sf === undefined) continue;
    const at: number[] = [];
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && isTask(checker.getSymbolAtLocation(n.expression), checker))
        at.push(n.expression.getStart(sf));
      ts.forEachChild(n, visit);
    };
    visit(sf);
    if (at.length > 0) out.set(name, at);
  }
  return out;
}
