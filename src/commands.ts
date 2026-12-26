import { parseArgs } from "node:util";
import {
  createResolver,
  exchanges,
  exportSnapshot,
  round,
  type Exchange,
  type Query,
  type Order,
  type ResolverOptions,
} from "./index.js";
import { validateOrder } from "./round.js";

const help = `exchange-symbol-resolver <command> [symbols] [options]

  resolve BTC/USDT           List native instruments and rules
  matrix --symbols BTC,ETH   Compare all selected venues, including empty cells
  export BTC,ETH             Emit a snapshot (--format json|ts)
  round SOL-PERP             Supply --side buy|sell --price P and exactly one
                             of --qty BASE, --contracts N or --notional QUOTE
                             [--mode conservative|aggressive|nearest] [--leverage L]

Symbols: BTC, XBT/USD, SOL-PERP or BTC/USDT-PERP
  --market spot|perp|all     Default all
  --exchanges LIST           Comma-separated IDs, default all
  --exchange ID              Select one venue
  --cache-dir DIR            Opt in to disk caching
  --ttl-ms MS                Default 300000, zero disables caching
  --help                     Show this help

Venues: ${exchanges.join(", ")}
`;

const string = { type: "string" } as const;
export async function run(args: string[], options: ResolverOptions = {}) {
  const [command, ...rest] = args;
  if (!command || args.includes("--help") || args.includes("-h")) return help;
  if (!["resolve", "matrix", "export", "round"].includes(command))
    throw new Error("Unknown command. See --help");
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      symbols: string,
      symbol: string,
      exchange: string,
      exchanges: string,
      market: string,
      "cache-dir": string,
      "ttl-ms": string,
      ...(command === "export" && { format: string }),
      ...(command === "round" && {
        side: string,
        mode: string,
        price: string,
        qty: string,
        contracts: string,
        notional: string,
        leverage: string,
      }),
    },
  });
  const symbols = [...positionals, values.symbol, values.symbols].flatMap(
    (s) => (s === undefined ? [] : s.split(",")),
  );
  const list = values.exchange ?? values.exchanges;
  if (values.exchange && values.exchanges)
    throw new Error("Use one exchange selector");
  const query: Query = {
    market: values.market as Query["market"],
    exchanges:
      list === undefined || list === "all"
        ? undefined
        : list.split(",").map((x) => x.trim().toLowerCase() as Exchange),
  };
  const resolver = createResolver({
    ...options,
    cacheDir: values["cache-dir"] ?? options.cacheDir,
    ttlMs:
      values["ttl-ms"] === undefined ? options.ttlMs : Number(values["ttl-ms"]),
  });
  const format = values.format ?? "json";
  if (format !== "ts" && format !== "json")
    throw new Error("Specify --format json or ts");
  if (command === "matrix")
    return (
      JSON.stringify(await resolver.matrix(symbols, query), null, 2) + "\n"
    );
  if (command === "round") {
    const order = values as unknown as Order;
    validateOrder(order);
    const { instruments, unavailable } = await resolver.resolve(symbols, query);
    const orders = instruments.map((item) => {
      const { exchange, symbol, market, base, quote } = item;
      const identity = { exchange, symbol, market, base, quote };
      try {
        return { ...identity, ...round(item, order) };
      } catch (error) {
        return {
          ...identity,
          valid: false,
          violations: [
            error instanceof Error ? error.message : "Invalid order",
          ],
        };
      }
    });
    return JSON.stringify({ orders, unavailable }, null, 2) + "\n";
  }
  return exportSnapshot(await resolver.resolve(symbols, query), format);
}
