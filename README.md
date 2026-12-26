# exchange-symbol-resolver

A read-only TypeScript ESM library and CLI for Node.js 20+. Resolve spot and
perpetual instruments, compare trading rules and round limit order sizes.
All market data comes through public Siebly SDK REST methods. No API keys,
telemetry, install hooks or order submission.

## Install and run

From a checkout, run `npm ci --ignore-scripts` and `npm run build`, then use
`node dist/cli.js` in place of `npx exchange-symbol-resolver` below.

```sh
npm install exchange-symbol-resolver@0.1.0
npx exchange-symbol-resolver --help
npx exchange-symbol-resolver resolve BTC/USDT --market spot
npx exchange-symbol-resolver resolve SOL-PERP --exchanges bybit,okx
npx exchange-symbol-resolver matrix --symbols BTC,ETH,SOL --market all
npx exchange-symbol-resolver round BTC/USDT --exchange kucoin --market perp --price 60000.17 --qty 0.0039 --side buy --leverage 2
npx exchange-symbol-resolver export BTC,ETH --format json > rules.json
npx exchange-symbol-resolver export BTC,ETH --format ts > rules.ts
```

A base matches all quotes. A slash pair fixes the quote. Both include spot
and perpetuals unless you select `--market spot|perp|all` or append `-PERP`.
The default selection covers all ten venues. JSON output keeps native IDs
such as Kraken's `XBTUSD` and `PF_XBTUSD`, KuCoin's `XBTUSDTM` and OKX's
`BTC-USDT-SWAP` alongside canonical `BTC`. Wrapped assets such as `UBTC`
retain their own names. Each matrix cell lists matches for one base and venue.
Check `unavailable` for failed catalogs before interpreting an empty cell.

## Library

```js
import {
  createResolver,
  exportSnapshot,
  round,
} from "exchange-symbol-resolver";

const resolver = createResolver({ ttlMs: 60_000, cacheDir: ".rules-cache" });
const data = await resolver.resolve("BTC/USDT", {
  exchanges: ["okx", "kucoin"],
  market: "perp",
});
for (const item of data.instruments) {
  const order = round(item, {
    side: "sell",
    price: "60000.17",
    notional: "250",
    mode: "nearest",
  });
  console.log(item.symbol, order);
}
console.log(data.unavailable);
console.log(await resolver.matrix(["BTC", "ETH"]));
console.log(exportSnapshot(data, "ts"));
```

The named `resolve` and `matrix` exports share a default in-memory cache.
Each catalog expires after five minutes. Set `--ttl-ms` or `ttlMs` to change
that interval, or use zero to disable caching. Disk caching requires
`--cache-dir` or `cacheDir`. Exports sort rows deterministically. The TS
module exports a named `snapshot` checked against the package's `Snapshot` type.

## Units and rounding

- Use decimal strings. Provide one of `--qty` (base), `--notional` (quote)
  or `--contracts` (native units). The matching library fields are `qty`,
  `notional` and `contracts`.
- Conservative pricing rounds buys down and sells up. `--mode aggressive`
  reverses those directions. `--mode nearest` rounds ties up. Hyperliquid
  uses USDC for the default perp catalog here. Its `tickSize` is a lower
  bound and rounding also applies the [fractional price rules](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/tick-and-lot-size).
- `nativeQty` rounds down to `stepSize`. For spot and linear markets,
  `contractMultiplier` is base units per native unit. For inverse contracts
  it is quote value per contract. Divide that value by the rounded price to
  get base units. The output includes `baseQty` and quote `notional`.
- Inspect `valid` and `violations` after rounding. `minQty` uses native
  units and defaults to one step. Checks for `minNotional` and requested
  `--leverage` apply when the public catalog exposes those limits. Account
  restrictions and size-dependent margin tiers can impose tighter limits.

## SDKs

This project uses the Siebly SDKs because they make exchange types, REST
clients and venue-specific conventions easy to use.

| Venue       | npm                                                                              | GitHub                                                                  |
| ----------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Gate.io     | [gateio-api](https://www.npmjs.com/package/gateio-api)                           | [sieblyio/gateio-api](https://github.com/sieblyio/gateio-api)           |
| KuCoin      | [kucoin-api](https://www.npmjs.com/package/kucoin-api)                           | [sieblyio/kucoin-api](https://github.com/sieblyio/kucoin-api)           |
| Coinbase    | [coinbase-api](https://www.npmjs.com/package/coinbase-api)                       | [sieblyio/coinbase-api](https://github.com/sieblyio/coinbase-api)       |
| Hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [sieblyio/hyperliquid-api](https://github.com/sieblyio/hyperliquid-api) |
| Kraken      | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api)           | [sieblyio/kraken-api](https://github.com/sieblyio/kraken-api)           |
| HTX         | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api)                 | [sieblyio/htx-api](https://github.com/sieblyio/htx-api)                 |
| Binance     | [binance](https://www.npmjs.com/package/binance)                                 | [sieblyio/binance](https://github.com/sieblyio/binance)                 |
| Bybit       | [bybit-api](https://www.npmjs.com/package/bybit-api)                             | [sieblyio/bybit-api](https://github.com/sieblyio/bybit-api)             |
| OKX         | [okx-api](https://www.npmjs.com/package/okx-api)                                 | [sieblyio/okx-api](https://github.com/sieblyio/okx-api)                 |
| Bitget      | [bitget-api](https://www.npmjs.com/package/bitget-api)                           | [sieblyio/bitget-api](https://github.com/sieblyio/bitget-api)           |

## Verification

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

Offline tests use the real SDKs with local HTTP fixtures. Package verification
installs the tarball in a temporary directory with scripts disabled.
`npm run test:live` exits 2 unless explicitly enabled. To query BTC and ETH
on all ten public venues, run `SYMBOL_RESOLVER_LIVE_DATA=1 npm run test:live`.

## Sample live output

Verified keyless live output (`node dist/cli.js round BTC/USDT --exchange kucoin --market perp --price 60000.17 --qty 0.0039 --side buy --leverage 2`):

```json
{
  "orders": [
    {
      "exchange": "kucoin",
      "symbol": "XBTUSDTM",
      "market": "perp",
      "base": "BTC",
      "quote": "USDT",
      "side": "buy",
      "mode": "conservative",
      "price": "60000.1",
      "nativeQty": "3",
      "baseQty": "0.003",
      "notional": "180.0003",
      "leverage": "2",
      "valid": true,
      "violations": []
    }
  ],
  "unavailable": []
}
```
