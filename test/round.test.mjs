import test from "node:test";
import assert from "node:assert/strict";
import { createResolver, round } from "../dist/index.js";
import { loopback } from "./fixtures.mjs";

async function lookup(t, exchange, symbol, market = "perp") {
  const resolver = createResolver(await loopback(t));
  const { instruments, unavailable } = await resolver.resolve(symbol, {
    exchanges: [exchange],
    market,
  });
  assert.deepEqual(unavailable, []);
  assert.equal(instruments.length, 1);
  return instruments[0];
}

test("side-aware price rounding and fractional contract lots stay decimal", async (t) => {
  const item = await lookup(t, "okx", "BTC/USDT");
  const input = {
    price: "100.025",
    qty: "0.00299999999999999999999999",
    side: "buy",
  };
  for (const [side, mode, price] of [
    ["buy", "conservative", "100"],
    ["sell", "aggressive", "100"],
    ["sell", "conservative", "100.05"],
    ["buy", "aggressive", "100.05"],
    ["buy", "nearest", "100.05"],
  ]) {
    const result = round(item, { ...input, side, mode });
    assert.equal(result.price, price);
    assert.equal(result.nativeQty, "0.2");
    assert.equal(result.baseQty, "0.002");
    assert.equal(result.valid, true);
  }
  assert.equal(
    round(item, { ...input, price: "100.05", qty: "0.003" }).nativeQty,
    "0.3",
  );
  assert.equal(round(item, { ...input, qty: "0.001" }).valid, false);
});

test("notional and native inputs convert at the rounded price for both contract units", async (t) => {
  const inverse = await lookup(t, "binance", "BTC/USD");
  const linear = await lookup(t, "kucoin", "BTC/USDT");
  const order = { side: "buy", price: "50000.009" };
  for (const input of [
    { qty: "0.004001" },
    { notional: "200" },
    { contracts: "2.9" },
  ]) {
    const result = round(inverse, { ...order, ...input });
    assert.equal(result.nativeQty, "2");
    assert.equal(result.baseQty, "0.004");
    assert.equal(result.notional, "200");
  }
  assert.equal(round(linear, { ...order, notional: "200" }).nativeQty, "4");
  assert.equal(round(linear, { ...order, contracts: "4" }).baseQty, "0.004");
  assert.deepEqual(
    round(linear, { ...order, contracts: "1", leverage: "51" }).violations,
    ["maxLeverage"],
  );
});
test("minimums are checked after rounding and malformed orders fail early", async (t) => {
  const item = await lookup(t, "binance", "BTC/USDT", "spot");
  const input = { side: "sell", price: "5000", qty: "0.00199" };
  assert.deepEqual(round(item, input).violations, ["minQty", "minNotional"]);
  assert.equal(round(item, { ...input, qty: "0.002" }).valid, true);
  for (const invalid of [
    { qty: "0" },
    { price: "NaN" },
    { side: "bad" },
    { mode: "bad" },
    { notional: "10" },
    { qty: undefined },
    { price: "0.001", side: "buy" },
  ])
    assert.throws(() => round(item, { ...input, ...invalid }));
});
test("Hyperliquid applies significant digits to fractional prices and accepts integers", async (t) => {
  const item = await lookup(t, "hyperliquid", "BTC");
  for (const [price, expected] of [
    ["123456.78", "123456"],
    ["12345.6", "12345"],
    ["1234.56", "1234.5"],
    ["123.456", "123.4"],
  ]) {
    assert.equal(
      round(item, { price, qty: "0.1", side: "buy" }).price,
      expected,
    );
  }
});
