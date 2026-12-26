import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loopback } from "./fixtures.mjs";
import { createResolver, exchanges, exportSnapshot } from "../dist/index.js";

test("every SDK resolves spot and perpetual metadata over loopback", async (t) => {
  const mock = await loopback(t);
  const resolver = createResolver(mock);
  const result = await resolver.resolve(["BTC", "UBTC", "SOL", "ETH"]);
  assert.deepEqual(mock.unexpected, []);
  assert.deepEqual(result.unavailable, []);
  const rows = result.instruments;
  assert.equal(exchanges.length, 10);
  for (const exchange of exchanges) {
    for (const market of ["spot", "perp"])
      assert.ok(
        rows.some((x) => x.exchange === exchange && x.market === market),
        exchange + " " + market,
      );
  }
  const get = (exchange, symbol, market = "perp") =>
    rows.find(
      (x) =>
        x.exchange === exchange && x.symbol === symbol && x.market === market,
    );
  assert.equal(get("gateio", "BTC_USDT").contractMultiplier, "0.0001");
  assert.equal(get("gateio", "BTC_USDT").stepSize, "0.1");
  assert.equal(get("kraken", "XBTUSD", "spot").maxLeverage, "5");
  assert.equal(get("kucoin", "XBTUSDTM").base, "BTC");
  assert.equal(get("coinbase", "BTC-PERP-INTX").maxLeverage, "10");
  assert.equal(get("hyperliquid", "@3", "spot").base, "UBTC");
  assert.equal(get("kraken", "XBTUSD", "spot").quote, "USD");
  assert.equal(get("kraken", "PF_XBTUSD").stepSize, "0.0001");
  assert.equal(get("kraken", "PF_XBTUSD").maxLeverage, "50");
  assert.equal(get("htx", "btcusdt", "spot").minNotional, "5");
  assert.equal(get("htx", "BTC-USD").contractType, "inverse");
  assert.equal(get("binance", "BTCUSDT", "spot").minNotional, "10");
  assert.equal(get("binance", "BTCUSDT").minNotional, "5");
  assert.equal(get("bybit", "SOLUSDT").maxLeverage, "100");
  assert.equal(get("okx", "BTC-USDT-SWAP").contractMultiplier, "0.01");
  assert.equal(get("bitget", "BTCUSDC").tickSize, "0.25");
  assert.ok(!rows.some((x) => x.symbol === "DATED" || x.base === "ETH"));
  const count = mock.requests.length;
  assert.deepEqual(
    (
      await resolver.resolve("XBT/USD", {
        market: "spot",
        exchanges: ["kraken"],
      })
    ).instruments.map((x) => x.symbol),
    ["XBTUSD"],
  );
  assert.deepEqual(
    (await resolver.resolve("sol-perp")).instruments.map((x) => x.symbol),
    ["SOLUSDT"],
  );
  const { matrix } = await resolver.matrix(["BTC", "ETH", "SOL"]);
  assert.equal(matrix.length, 30);
  assert.deepEqual(
    matrix.find((x) => x.base === "ETH" && x.exchange === "okx").instruments,
    [],
  );
  assert.equal(mock.requests.length, count);
});
test("a failed catalog preserves other venues and markets and allows retries", async (t) => {
  const mock = await loopback(t, { fail: (p) => p === "/api/v2/symbols" });
  const resolver = createResolver(mock);
  const opts = { exchanges: ["kucoin", "okx"] };
  const data = await resolver.resolve("BTC/USDT", opts);
  assert.equal(data.instruments.length, 3);
  assert.equal(data.unavailable.length, 1);
  assert.equal(data.unavailable[0].exchange, "kucoin");
  assert.ok(data.unavailable[0].reason);
  await resolver.resolve("BTC", opts);
  assert.equal(mock.requests.length, 5);
});
test("shared requests, disk reuse, TTL bypass and deterministic exports", async (t) => {
  const mock = await loopback(t);
  const cacheDir = await mkdtemp(join(tmpdir(), "resolver-"));
  t.after(() => rm(cacheDir, { recursive: true, force: true }));
  const opts = { ...mock, cacheDir };
  const resolver = createResolver(opts);
  const query = { exchanges: ["kraken", "okx"], market: "spot" };
  const [a] = await Promise.all([
    resolver.resolve("BTC", query),
    resolver.resolve("ETH", query),
  ]);
  const b = await createResolver(opts).resolve("BTC", {
    ...query,
    exchanges: ["okx", "kraken"],
  });
  assert.equal(mock.requests.length, 2);
  for (const fmt of ["json", "ts"])
    assert.equal(
      exportSnapshot(a, fmt),
      exportSnapshot({ ...b, instruments: b.instruments.toReversed() }, fmt),
    );
  assert.deepEqual(JSON.parse(exportSnapshot(a)), a);
  assert.match(exportSnapshot(a, "ts"), /as const/);
  await createResolver({ ...opts, ttlMs: 0 }).resolve("BTC", query);
  assert.equal(mock.requests.length, 4);
});
