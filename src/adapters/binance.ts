import { MainClient, USDMClient, CoinMClient } from "binance";
import { network, instrument, type Catalogs, type Loader } from "../model.js";

function catalog(type: "spot" | "linear" | "inverse"): Loader {
  return async (options) => {
    const settings = { ...options, disableTimeSync: true };
    const client =
      type === "spot"
        ? new MainClient(settings, network)
        : type === "linear"
          ? new USDMClient(settings, network)
          : new CoinMClient(settings, network);
    const { symbols } = await client.getExchangeInfo();
    return symbols.flatMap((s) => {
      const status = "contractStatus" in s ? s.contractStatus : s.status;
      if (
        status !== "TRADING" ||
        ("contractType" in s && s.contractType !== "PERPETUAL")
      )
        return [];
      const price = s.filters.find((f) => f.filterType === "PRICE_FILTER");
      const lot = s.filters.find((f) => f.filterType === "LOT_SIZE");
      const min = s.filters.find(
        (f) => f.filterType === "NOTIONAL" || f.filterType === "MIN_NOTIONAL",
      );
      if (!price || !lot) return [];
      return instrument("binance", s.symbol, s.baseAsset, s.quoteAsset, type, {
        tick: price.tickSize,
        step: lot.stepSize,
        min: lot.minQty,
        notional: min && ("notional" in min ? min.notional : min.minNotional),
        multiplier: "contractSize" in s ? s.contractSize : 1,
      });
    });
  };
}
export const binance: Catalogs = {
  spot: { spot: catalog("spot") },
  perp: { linear: catalog("linear"), inverse: catalog("inverse") },
};
