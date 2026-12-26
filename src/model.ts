import { Decimal } from "decimal.js";

export const D = Decimal.clone({ precision: 100 });
export const exchanges = [
  "binance",
  "bitget",
  "bybit",
  "coinbase",
  "gateio",
  "htx",
  "hyperliquid",
  "kraken",
  "kucoin",
  "okx",
] as const;
export type Exchange = (typeof exchanges)[number];
export type Market = "spot" | "perp";
export interface Instrument {
  exchange: Exchange;
  symbol: string;
  base: string;
  quote: string;
  market: Market;
  contractType: "spot" | "linear" | "inverse";
  contractMultiplier: string;
  multiplierUnit: "base" | "quote";
  tickSize: string;
  /** Hyperliquid applies a significant-figure cap to fractional prices. */
  priceSignificantDigits?: number;
  stepSize: string;
  minQty: string;
  minNotional?: string;
  maxLeverage?: string;
}
export interface Snapshot {
  instruments: readonly Instrument[];
  unavailable: readonly {
    exchange: Exchange;
    market: Market;
    reason: string;
  }[];
}

export function asset(value: string) {
  const name = value.toUpperCase();
  return name === "XBT" ? "BTC" : name;
}

type Numeric = Decimal.Value;
export function increment(places: Numeric) {
  return D.pow(10, new D(places).neg());
}
export function positive(value: Numeric, field: string) {
  const n = new D(value);
  if (!n.isFinite() || n.lte(0)) throw new Error(`${field} must be positive`);
  return n;
}
function optional(value?: Numeric) {
  return value && new D(value).gt(0)
    ? positive(value, "limit").toFixed()
    : undefined;
}
interface Rules {
  tick: Numeric;
  step: Numeric;
  min?: Numeric;
  notional?: Numeric;
  leverage?: Numeric;
  multiplier?: Numeric;
  digits?: number;
}
export function instrument(
  exchange: Exchange,
  symbol: string,
  base: string,
  quote: string,
  contractType: Instrument["contractType"],
  rules: Rules,
): Instrument {
  if (!symbol || !base || !quote)
    throw new Error("Missing instrument ID or asset");
  const stepSize = positive(rules.step, "step").toFixed();
  const minNotional = optional(rules.notional),
    maxLeverage = optional(rules.leverage);
  return {
    exchange,
    symbol,
    base: asset(base),
    quote: asset(quote),
    market: contractType === "spot" ? "spot" : "perp",
    contractType,
    contractMultiplier: positive(rules.multiplier ?? 1, "multiplier").toFixed(),
    multiplierUnit: contractType === "inverse" ? "quote" : "base",
    tickSize: positive(rules.tick, "tick").toFixed(),
    ...(rules.digits && { priceSignificantDigits: rules.digits }),
    stepSize,
    minQty: optional(rules.min) ?? stepSize,
    ...(minNotional && { minNotional }),
    ...(maxLeverage && { maxLeverage }),
  };
}

export type Loader = (options: { baseUrl?: string }) => Promise<Instrument[]>;
export type Catalogs = Record<Market, Record<string, Loader>>;

// Some SDK defaults wait several minutes for a single public request.
export const network = { timeout: 10000 };
