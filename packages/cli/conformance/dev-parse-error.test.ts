// Spec: k.cli, clause "With `modules/m/Page.tsx` holding `const = 1`, `keel dev` answers a request for its route with 500 and writes one E1000 record at `modules/m/Page.tsx:1:7`; its stdout and stderr hold no absolute path and no line starting with spaces and `at `; a second request writes no second record, and once the file parses a request answers 200."
// Seed 1337 (no generated inputs: one process scenario). Spawns the real `keel dev` over a temp project (evaluating-fixture.ts) on a port the OS just freed; the child's process group is killed in `afterAll`. Waits are bounded retries with a fixed pause, as dev-uncaught.test.ts does.
// ASSUMPTION (spec silent): "one E1000 record" is one output line (either stream) holding `E1000`; "no absolute path" is neither the fixture's real path nor the repository's path anywhere in either stream; "once the file parses" is the file rewritten, then a bounded wait for 200.
import { type ChildProcess, spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import net from "node:net";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { BIN, REPO, childEnv, lines, makeFixture, removeFixture } from "./evaluating-fixture.ts";

const SLOW = testTime(240_000);
const ROUTES = `import { manifest } from "@keel/router";
import { app } from "./app.contract.ts";
import Page from "./Page.tsx";
export const routes = manifest(app, { "m.home": { component: Page } });
`;
const GOOD =
  'import { Text } from "@keel/ui";\nexport default function Page() {\n  return Text({ children: "ok" });\n}\n';

let dir = "";
let child: ChildProcess | undefined;
let out = "";
let port = 0;

const freePort = (): Promise<number> =>
  new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.listen(0, () => {
      const addr = srv.address();
      srv.close(() =>
        typeof addr === "object" && addr !== null ? resolvePort(addr.port) : reject(new Error("no port")),
      );
    });
  });
const statusOf = (): Promise<number> =>
  fetch(`http://127.0.0.1:${String(port)}/`).then(
    (r) => r.status,
    () => 0,
  );
async function untilStatus(want: (s: number) => boolean): Promise<number> {
  let last = 0;
  for (let i = 0; i < 800 && child?.exitCode === null; i++) {
    if (i > 0) await pause(50);
    last = await statusOf();
    if (want(last)) return last;
  }
  return last;
}

beforeAll(async () => {
  dir = makeFixture("node", { "Page.tsx": "const = 1\n", "routes.ts": ROUTES }, "m");
  port = await freePort();
  child = spawn(process.execPath, [BIN, "dev", "--port", String(port)], {
    cwd: dir,
    env: childEnv(),
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  const onData = (d: Buffer): void => {
    out += d.toString();
  };
  child.stdout?.on("data", onData);
  child.stderr?.on("data", onData);
}, SLOW);
afterAll(() => {
  const pid = child?.pid;
  if (pid !== undefined && child?.exitCode === null) {
    try {
      process.kill(-pid, "SIGKILL");
    } catch {
      // the group is gone
    }
  }
  removeFixture(dir);
});

describe("k.cli Dev errors: a module that does not parse is one E1000 record", () => {
  test(
    "`keel dev` answers a request for the route of a `Page.tsx` holding `const = 1` with 500 and writes one E1000 record at `modules/m/Page.tsx:1:7`",
    async () => {
      expect(await untilStatus((s) => s !== 0), out).toBe(500);
      const records = lines(out).filter((l) => l.includes("E1000"));
      expect(records, out).toHaveLength(1);
      expect(records[0]).toContain("modules/m/Page.tsx:1:7");
    },
    SLOW,
  );

  test(
    "its stdout and stderr hold no absolute path and no line starting with spaces and `at `",
    () => {
      expect(out).not.toContain(dir);
      expect(out).not.toContain(REPO);
      expect(lines(out).filter((l) => /^\s+at /.test(l))).toEqual([]);
    },
    SLOW,
  );

  test(
    "a second request writes no second record, and once the file parses a request answers 200",
    async () => {
      expect(await statusOf()).toBe(500);
      await pause(200);
      expect(lines(out).filter((l) => l.includes("E1000"))).toHaveLength(1);
      writeFileSync(join(dir, "modules", "m", "Page.tsx"), GOOD);
      expect(await untilStatus((s) => s === 200), out).toBe(200);
    },
    SLOW,
  );
});
