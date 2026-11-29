import ts from "typescript";

/**
 * The binding an identifier refers to. A shorthand property (`{ r }`) is a reference to the binding `r`, which
 * `getSymbolAtLocation` does not give: it gives the object's property.
 */
export function referencedSymbol(id: ts.Identifier, checker: ts.TypeChecker): ts.Symbol | undefined {
  return ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id
    ? checker.getShorthandAssignmentValueSymbol(id.parent)
    : checker.getSymbolAtLocation(id);
}
