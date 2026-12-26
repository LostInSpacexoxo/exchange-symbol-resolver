import { catalogs } from "./adapters/index.js";
import { catalogCache, type ResolverOptions } from "./cache.js";
import {
  asset,
  exchanges,
  type Instrument,
  type Exchange,
  type Market,
  type Snapshot,
} from "./model.js";
export { exchanges };
export type { ResolverOptions, Exchange, Market, Snapshot };
export type { Instrument } from "./model.js";

export interface Query {
  exchanges?: readonly Exchange[];
  market?: Market | "all";
}
type Symbols = string | readonly string[];
function parse(symbols: Symbols) {
  const pairs = (typeof symbols === "string" ? [symbols] : symbols).map((s) => {
    const match = /^([A-Z0-9._]+)(?:\/([A-Z0-9._]+))?(-PERP)?$/.exec(
      s.trim().toUpperCase(),
    );
    if (!match) throw new Error(`Invalid symbol ${s}`);
    return {
      base: asset(match[1]!),
      quote: match[2] && asset(match[2]),
      perp: !!match[3],
    };
  });
  if (!pairs.length) throw new Error("Specify at least one symbol");
  return pairs;
}
function venues(query: Query) {
  const list = [...new Set(query.exchanges ?? exchanges)].sort();
  if (!list.length || list.some((e) => !exchanges.includes(e)))
    throw new Error("Invalid exchange selection");
  return list;
}
function sorted(data: Snapshot) {
  return {
    instruments: [...data.instruments].sort((a, b) =>
      compare(
        [a.exchange, a.base, a.market, a.quote, a.symbol],
        [b.exchange, b.base, b.market, b.quote, b.symbol],
      ),
    ),
    unavailable: [...data.unavailable].sort((a, b) =>
      compare(
        [a.exchange, a.market, a.reason],
        [b.exchange, b.market, b.reason],
      ),
    ),
  };
}
function compare(a: string[], b: string[]) {
  const x = a.join("\0"),
    y = b.join("\0");
  return x < y ? -1 : x > y ? 1 : 0;
}
function reason(error: unknown) {
  if (typeof error === "object" && error) {
    if ("status" in error && typeof error.status === "number")
      return "HTTP " + error.status;
    if ("message" in error && typeof error.message === "string")
      return error.message.split("\n")[0]!.slice(0, 120);
  }
  return "Public catalog unavailable";
}

export function createResolver(options: ResolverOptions = {}) {
  const get = catalogCache(options);
  async function resolve(
    symbols: Symbols,
    query: Query = {},
  ): Promise<Snapshot> {
    const pairs = parse(symbols);
    const { market = "all" } = query;
    if (
      !["spot", "perp", "all"].includes(market) ||
      (market === "spot" && pairs.some((p) => p.perp))
    )
      throw new Error("Invalid or conflicting market");
    const markets: Market[] =
      market !== "all"
        ? [market]
        : pairs.every((p) => p.perp)
          ? ["perp"]
          : ["spot", "perp"];
    const output = {
      instruments: [] as Instrument[],
      unavailable: [] as Snapshot["unavailable"][number][],
    };
    await Promise.all(
      venues(query).flatMap((exchange) =>
        markets.flatMap((market) =>
          Object.entries(catalogs[exchange][market]).map(
            async ([name, loader]) => {
              try {
                const rows = await get(
                  [exchange, market, name].join("-"),
                  loader,
                );
                for (const row of rows) {
                  if (
                    pairs.some(
                      (p) =>
                        p.base === row.base &&
                        (!p.quote || p.quote === row.quote) &&
                        (!p.perp || market === "perp"),
                    )
                  )
                    output.instruments.push({ ...row });
                }
              } catch (error) {
                output.unavailable.push({
                  exchange,
                  market,
                  reason: name + ": " + reason(error),
                });
              }
            },
          ),
        ),
      ),
    );
    return sorted(output);
  }
  async function matrix(symbols: Symbols, query: Query = {}) {
    const bases = [...new Set(parse(symbols).map((p) => p.base))].sort();
    const { instruments, unavailable } = await resolve(symbols, query);
    return {
      matrix: bases.flatMap((base) =>
        venues(query).map((exchange) => ({
          base,
          exchange,
          instruments: instruments.filter(
            (x) => x.base === base && x.exchange === exchange,
          ),
        })),
      ),
      unavailable,
    };
  }
  return { resolve, matrix };
}
export const { resolve, matrix } = createResolver();

export function exportSnapshot(data: Snapshot, format: "json" | "ts" = "json") {
  const json = JSON.stringify(sorted(data), null, 2);
  if (format === "json") return json + "\n";
  if (format === "ts")
    return `import type { Snapshot } from "exchange-symbol-resolver";\n\nexport const snapshot = ${json} as const satisfies Snapshot;\n`;
  throw new Error("Expected json or ts");
}

export { round, type Order } from "./round.js";
