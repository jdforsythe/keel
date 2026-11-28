/** E1609 (k.sim Entry): a sim ctx made in a realm where `@keel/ctx/sim` was never evaluated. */
export function E1609(): Error {
  return Object.assign(new Error("E1609 sim ctx without its entry: import '@keel/ctx/sim'"), {
    code: "E1609",
    see: "k.sim",
  });
}
