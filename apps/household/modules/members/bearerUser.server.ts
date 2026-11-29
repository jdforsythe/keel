import type { Ctx } from "@keel/ctx";
import { defect } from "@keel/schema";
import { sql } from "@keel/std-postgres";
import { tokens } from "@keel/std-tokens/server";
import { BearerToken } from "./BearerToken.schema.ts";
import { TokenRow } from "./TokenRow.schema.ts";
import { membersDb } from "./membersDb.server.ts";

/** `Bearer <token>`, the token as an API route's `bearer` reads it. */
const BEARER = /^Bearer ([A-Za-z0-9\-._~+/]{1,4096}=*)$/i;

/**
 * The member an `authorization` header's API token acts for: the token's id (`idOf`) picks its row in `api_tokens`,
 * then `check` compares the token with that row's digest and expiry. `''` for another scheme, an unknown, revoked,
 * tampered or expired token, or a database that did not answer.
 */
export async function bearerUser(header: string, ctx: Ctx): Promise<string> {
  const token = BearerToken.parse(BEARER.exec(header)?.[1]);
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
  const rows = await membersDb(ctx).query(
    sql(TokenRow)`select id, digest, user_id as "userId" from api_tokens where id = ${id.value}`,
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
