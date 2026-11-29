// Fixture standing in for Stryker's bin: writes `.stryker-tmp/progress.json` like the Keel reporter does, then
// either never finishes another mutant (default) or finishes one every 100 ms and exits 0 (`--advance`); `--dry <ms>`
// first spends that long in a dry run, writing no progress.
// SIGINT ends it with 130, as Stryker does after saving. Its pid goes to `child.pid` for the test to check.
import fs from "node:fs";

fs.writeFileSync("child.pid", String(process.pid));
const advance = process.argv.includes("--advance");
const at = process.argv.indexOf("--dry");
const dry = at < 0 ? 0 : Number(process.argv[at + 1]);
let tested = 3;
const save = () => fs.writeFileSync(".stryker-tmp/progress.json", JSON.stringify({ total: 8, tested }));
process.on("SIGINT", () => process.exit(130));
setTimeout(() => {
  save();
  setInterval(() => {
    if (!advance) return;
    tested++;
    save();
    if (tested >= 20) process.exit(0);
  }, 100);
}, dry);
