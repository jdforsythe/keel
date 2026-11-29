import { reveal } from "@keel/schema";
import { SecretText } from "./SecretText.schema.ts";

/** A presented token's text: the package's one `reveal`; `""` for a value that is not a `Secret` string, so it is no token. */
export function textOf(secret: unknown): string {
  // A plain string would parse into a new Secret: only a Secret the caller holds is a presented token.
  if (typeof secret === "string") return "";
  const parsed = SecretText.parse(secret);
  if (!parsed.ok)
    switch (parsed.error.code) {
      // A value that is no `Secret` string is no token.
      case "schema.invalid":
        return "";
    }
  return reveal(parsed.value);
}
