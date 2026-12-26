import { SpotClient, FuturesClient } from "kucoin-api";
import { network, D, instrument, type Catalogs } from "../model.js";
export const kucoin: Catalogs = {
  spot: {
    async spot(options) {
      const { data } = await new SpotClient(options, network).getSymbols();
      return data
        .filter((s) => s.enableTrading)
        .map((s) =>
          instrument(
            "kucoin",
            s.symbol,
            s.baseCurrency,
            s.quoteCurrency,
            "spot",
            {
              tick: s.priceIncrement,
              step: s.baseIncrement,
              min: s.baseMinSize,
              notional: s.minFunds || s.quoteMinSize,
            },
          ),
        );
    },
  },
  perp: {
    async futures(options) {
      const { data } = await new FuturesClient(options, network).getSymbols();
      return data
        .filter((s) => s.status === "Open" && !s.expireDate)
        .map((s) =>
          instrument(
            "kucoin",
            s.symbol,
            s.baseCurrency,
            s.quoteCurrency,
            s.isInverse ? "inverse" : "linear",
            {
              tick: s.tickSize,
              step: s.lotSize,
              multiplier: new D(s.multiplier).abs(),
              leverage: s.maxLeverage,
            },
          ),
        );
    },
  },
};
