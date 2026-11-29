import { defect } from "@keel/schema";
import { AppLocale } from "./AppLocale.schema.ts";

/** The served locales, in declaration order, read from `AppLocale` itself. */
export const servedLocales: readonly AppLocale[] =
  AppLocale.node.kind === "enum"
    ? AppLocale.node.values.flatMap((v) => {
        const r = AppLocale.parse(v);
        if (!r.ok) defect("AppLocale refused one of its own values", { cause: r.error });
        return [r.value];
      })
    : [];
