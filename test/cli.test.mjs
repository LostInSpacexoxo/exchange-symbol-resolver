import test from "node:test";
import assert from "node:assert/strict";
import { run } from "../dist/commands.js";
import { loopback } from "./fixtures.mjs";

test("CLI selection, matrix, order output and typed export", async (t) => {
  const mock = await loopback(t);
  const cli = (...args) => run(args, mock);
  const data = JSON.parse(
    await cli("resolve", "BTC/USDT", "--market", "perp", "--exchange", "okx"),
  );
  assert.deepEqual(
    data.instruments.map((x) => x.symbol),
    ["BTC-USDT-SWAP"],
  );
  const { matrix } = JSON.parse(
    await cli("matrix", "--symbols", "BTC,ETH", "--exchanges", "kraken,kucoin"),
  );
  assert.equal(matrix.length, 4);
  assert.equal(matrix[0].instruments.length, 2);
  const { orders } = JSON.parse(
    await cli(
      "round",
      "BTC/USDT",
      "--market",
      "perp",
      "--exchange",
      "kucoin",
      "--side",
      "buy",
      "--price",
      "40000.11",
      "--qty",
      "0.0039",
    ),
  );
  assert.equal(orders[0].nativeQty, "3");
  assert.equal(orders[0].symbol, "XBTUSDTM");
  assert.match(
    await cli(
      "export",
      "BTC",
      "--market",
      "spot",
      "--exchange",
      "kraken",
      "--format",
      "ts",
    ),
    /export const snapshot/,
  );
});

test("bad inputs and help make no requests", async (t) => {
  const mock = await loopback(t);
  assert.match(await run(["--help"], mock), /round/);
  for (const args of [
    ["resolve"],
    ["resolve", "BTC", "--market", "future"],
    ["resolve", "ETH-PERP", "--market", "spot"],
    ["resolve", "BTC", "--exchanges", "unknown"],
    ["resolve", "/USDT"],
    ["export", "BTC", "--format", "xml"],
    ["round", "BTC", "--side", "sell"],
    ["matrix", "--symbols", "BTC", "--ttl-ms", "-1"],
  ])
    await assert.rejects(run(args, mock));
  assert.equal(mock.requests.length, 0);
});
