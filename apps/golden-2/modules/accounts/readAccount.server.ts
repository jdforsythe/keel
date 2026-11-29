import type { Ctx } from "@keel/ctx";
import { defect, ok } from "@keel/schema";
import type { AccountsParams } from "./AccountsParams.schema.ts";
import { AccountsText } from "./AccountsText.schema.ts";
import { accountsApi } from "./accountsApi.ts";

/**
 * An account page's copy in its locale and the email the request is signed in as, asked of `/api/me` so the page
 * works wherever it is placed: on a `node` deployable the call carries `user`; in a browser `user` is `''` and the
 * call carries the browser's own cookie.
 */
export async function readAccount(params: AccountsParams, user: string, ctx: Ctx) {
  const text = await AccountsText.load(params.locale);
  const me = await accountsApi.me(user === "" ? {} : { user }, ctx);
  if (me.ok) return ok({ text, email: me.value.email });
  switch (me.error.code) {
    // Signed out, or the api did not answer: the page shows no email.
    case "api.status":
    case "api.network":
    case "api.timeout":
      return ok({ text });
    // The call takes no input of its own and the api answers its contract: either is a bug.
    case "api.input":
    case "api.decode":
      return defect("the accounts me call failed", { cause: me.error });
  }
}
