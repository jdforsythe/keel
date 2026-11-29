/** A motion prop's literal fields: strings, numbers and lists of strings, as written (k.aria Motion). */
export type MotionLiteral = Readonly<Record<string, string | number | readonly string[]>>;
