import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const cwd = await mkdtemp(join(tmpdir(), "symbol-resolver-"));
const run = (file, args) => execFileSync(file, args, { cwd, encoding: "utf8" });
try {
  const [{ filename }] = JSON.parse(
    execFileSync(
      "npm",
      ["pack", "--json", "--ignore-scripts", "--pack-destination", cwd],
      { encoding: "utf8" },
    ),
  );
  await writeFile(
    join(cwd, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    join(cwd, filename),
  ]);
  const help = run(join(cwd, "node_modules/.bin/exchange-symbol-resolver"), [
    "--help",
  ]);
  assert.match(help, /resolve BTC/);
  const source = run(process.execPath, [
    "--input-type=module",
    "-e",
    `
 import assert from "node:assert/strict";
 import {resolve,round,matrix,exportSnapshot,createResolver,exchanges} from "exchange-symbol-resolver";
 for(const fn of [resolve,round,matrix,exportSnapshot,createResolver])assert.equal(typeof fn,"function");
 assert.equal(exchanges.length,10);
 process.stdout.write(exportSnapshot({instruments:[],unavailable:[]},"ts"));
 `,
  ]);
  await writeFile(join(cwd, "snapshot.ts"), source);
  run(process.execPath, [
    resolve("node_modules/typescript/bin/tsc"),
    "--strict",
    "--noEmit",
    "--module",
    "NodeNext",
    "--target",
    "ES2022",
    "snapshot.ts",
  ]);
  console.log("Installed tarball passed CLI, ESM and TypeScript checks.");
} finally {
  await rm(cwd, { recursive: true, force: true });
}
