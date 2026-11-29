/**
 * A `keyframes` token (k.values): 1 to 12 frames keyed `from`, `to` or `<1-99>%`, each setting `opacity`, `shift`,
 * `scale`, `rotate`, `bg`, `fg` or `shadow` to a token name, and `reduced`, the keyframes it plays under reduced
 * motion (`none`, the default, plays nothing). A reduced form moves nothing: it holds no `shift`, `scale` or
 * `rotate`. `TokenSchema` judges the keys and names (E1807).
 */
export type Keyframes = Readonly<Record<string, string | Readonly<Record<string, string>>>>;
