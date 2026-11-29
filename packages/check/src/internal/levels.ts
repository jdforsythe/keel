import type ts from "typescript";

/** The levels of one declaration a walk over types goes into (k.stored Keeps). */
const DEEPEST = 5;

/**
 * The bound of one walk over types: how many object types of each declaration (its alias, else its symbol) the walk is
 * inside. A generic type that grows as it expands (Playwright's `expect`: `resolves` holds the matchers of a promise of
 * the value) is a new type at every level, so no set of types seen closes the walk; past `DEEPEST` levels of one
 * declaration `enter` refuses, and the walk sees nothing deeper. `leave` follows each `enter` that was let in.
 */
export function levels(): { readonly enter: (t: ts.Type) => boolean; readonly leave: (t: ts.Type) => void } {
  const open = new Map<ts.Symbol, number>();
  return {
    enter: (t) => {
      const decl = t.aliasSymbol ?? t.getSymbol();
      if (decl === undefined) return true;
      const depth = open.get(decl) ?? 0;
      if (depth >= DEEPEST) return false;
      open.set(decl, depth + 1);
      return true;
    },
    leave: (t) => {
      const decl = t.aliasSymbol ?? t.getSymbol();
      const depth = decl === undefined ? undefined : open.get(decl);
      if (decl === undefined || depth === undefined) return;
      if (depth <= 1) open.delete(decl);
      else open.set(decl, depth - 1);
    },
  };
}
