import type { Infer } from "@keel/schema";
import { ConstraintError } from "../../ConstraintError.schema.ts";
import { DatabaseError } from "../../DatabaseError.schema.ts";
import type { Unreachable } from "../../Unreachable.ts";
import { ConstraintName } from "./ConstraintName.schema.ts";
import { Sqlstate } from "./Sqlstate.schema.ts";
import { constraintKind } from "./constraintKind.server.ts";
import { constraintNames } from "./constraintNames.server.ts";
import { errors } from "./errors.server.ts";
import { field } from "./field.server.ts";
import { isAnswer } from "./isAnswer.server.ts";
import { noErrorTakes } from "./noErrorTakes.server.ts";
import { sqlstateOf } from "./sqlstateOf.server.ts";

/**
 * The `expect` of a statement's `attempt` (std.postgres-errors): a constraint violation is `postgres.constraint`, its
 * name held in `constraintNames`, a
 * rerun and a database error a caller acts on `postgres.database` holding the SQLSTATE only, no answer
 * `keel.unreachable`; any other answer of the database (one no error takes, or a name or code no schema here takes) is
 * the defect E2461; a value that is not the database's passes on as thrown.
 */
export function answered(x: unknown): ConstraintError | DatabaseError | Unreachable | undefined {
  // A name or SQLSTATE its schema refuses is none: such an answer falls through to E2461.
  let name: Infer<typeof ConstraintName> | undefined;
  const parsedName = ConstraintName.parse(field(x, "constraint") || field(x, "column"));
  if (parsedName.ok) name = parsedName.value;
  else
    switch (parsedName.error.code) {
      case "schema.invalid":
        name = undefined;
    }
  let sqlstate: Infer<typeof Sqlstate> | undefined;
  const parsedState = Sqlstate.parse(sqlstateOf(field(x, "code")));
  if (parsedState.ok) sqlstate = parsedState.value;
  else
    switch (parsedState.error.code) {
      case "schema.invalid":
        sqlstate = undefined;
    }
  if (name !== undefined && isAnswer(x, "constraint")) {
    const broke = ConstraintError.make({ kind: constraintKind(x) }, "A row breaks a constraint");
    constraintNames.set(broke, name);
    return broke;
  }
  if (sqlstate !== undefined && isAnswer(x, "rerun"))
    return DatabaseError.make({ sqlstate }, "The database ran the statement into a conflict");
  if (sqlstate !== undefined && isAnswer(x, "database"))
    return DatabaseError.make({ sqlstate }, "The database refused the statement");
  if (isAnswer(x, "lost")) return errors.unreachable;
  if (!isAnswer(x, "thrown")) noErrorTakes(field(x, "code"));
  return undefined;
}
