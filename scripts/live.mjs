import { execFileSync } from "node:child_process";

if (process.env.SYMBOL_RESOLVER_LIVE_DATA !== "1") {
  console.error(
    "Live data disabled. Set SYMBOL_RESOLVER_LIVE_DATA=1 to opt in.",
  );
  process.exit(2);
}
execFileSync("npm", ["run", "build"], { stdio: "inherit" });
const { createResolver, exchanges, exportSnapshot } =
  await import("../dist/index.js");
const symbols = ["BTC", "ETH"];
const snapshot = await createResolver({ ttlMs: 0 }).resolve(symbols, {
  exchanges,
  market: "all",
});
process.stdout.write(exportSnapshot(snapshot));
if (snapshot.unavailable.length) process.exitCode = 1;
for (const exchange of exchanges) {
  for (const base of symbols) {
    if (
      !snapshot.instruments.some(
        (x) => x.exchange === exchange && x.base === base,
      )
    ) {
      console.error(`No ${base} instruments returned by ${exchange}`);
      process.exitCode = 1;
    }
  }
}
