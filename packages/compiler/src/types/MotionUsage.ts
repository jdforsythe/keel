/**
 * A motion prop's literal value in a style usage (k.aria Motion): `transition={{ props: ['bg'], duration: 'fast',
 * ease: 'out' }}`, `animate`, `enter` or `exit`, its fields as written; `compileStyles` judges them.
 */
export type MotionUsage = Readonly<Record<string, string | number | readonly string[]>>;
