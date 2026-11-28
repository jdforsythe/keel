import type { Ctx } from "@keel/ctx";
import { defect } from "@keel/schema";
import { sql } from "@keel/std-postgres";
import { tokens } from "@keel/std-tokens/server";
import { ApiToken } from "./ApiToken.schema.ts";
import { BearerToken } from "./BearerToken.schema.ts";
import { accountsDb } from "./accountsDb.server.ts";

/** `Bearer <token>`, the token as k.server reads an API route's `bearer`. */
const BEARER = /^Bearer ([A-Za-z0-9\-._~+/]{1,4096}=*)$/i;

/**
 * The user an `authorization` header's API token acts for: the token's id (`idOf`) picks its row in `api_tokens`,
 * then `check` compares the token with that row's digest and expiry. `''` for another scheme, an unknown token, a
 * tampered one, an expired one or a database that did not answer.
 */
export async function bearerUser(header: string, ctx: Ctx): Promise<string> {
  const text = BEARER.exec(header)?.[1];
  const token = BearerToken.parse(text);
  if (!token.ok)
    switch (token.error.code) {
      // Another scheme, or no header.
      case "schema.invalid":
        return "";
    }
  const id = tokens(ctx).idOf(token.value);
  if (!id.ok)
    switch (id.error.code) {
      case "credentials.mismatch":
        return "";
    }
  const rows = await accountsDb(ctx).query(
    sql(ApiToken)`select id, digest, user_id as "userId" from api_tokens where id = ${id.value}`,
  );
  if (!rows.ok)
    switch (rows.error.code) {
      case "keel.unreachable":
        return "";
      // A select by id breaks no constraint, takes no conflict and answers its own columns: any other answer is a bug.
      case "keel.conflict":
      case "postgres.constraint":
      case "postgres.database":
      case "postgres.result":
        return defect("the api token lookup failed", { cause: rows.error });
    }
  const found = tokens(ctx).check(token.value, () => rows.value[0]);
  if (found.ok) return found.value.userId;
  switch (found.error.code) {
    case "credentials.mismatch":
    case "credentials.expired":
    case "credentials.malformed":
      return "";
  }
}
