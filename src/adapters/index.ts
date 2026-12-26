import { binance } from "./binance.js";
import { bitget } from "./bitget.js";
import { bybit } from "./bybit.js";
import { coinbase } from "./coinbase.js";
import { gateio } from "./gateio.js";
import { htx } from "./htx.js";
import { hyperliquid } from "./hyperliquid.js";
import { kraken } from "./kraken.js";
import { kucoin } from "./kucoin.js";
import { okx } from "./okx.js";
import type { Exchange, Catalogs } from "../model.js";
export const catalogs: Record<Exchange, Catalogs> = {
  binance,
  bitget,
  bybit,
  coinbase,
  gateio,
  htx,
  hyperliquid,
  kraken,
  kucoin,
  okx,
};
