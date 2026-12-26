import { RestClientV3 } from "bitget-api";
import {
  network,
  increment,
  instrument,
  type Catalogs,
  type Loader,
} from "../model.js";

function catalog(
  category: "SPOT" | "USDT-FUTURES" | "USDC-FUTURES" | "COIN-FUTURES",
): Loader {
  return async (options) => {
    const { data, code, msg } = await new RestClientV3(
      options,
      network,
    ).getInstruments({ category });
    if (code !== "00000") throw new Error(msg);
    const type =
      category === "SPOT"
        ? "spot"
        : category === "COIN-FUTURES"
          ? "inverse"
          : "linear";
    return data
      .filter((s) => s.status === "online" && s.type !== "delivery")
      .map((s) =>
        instrument("bitget", s.symbol, s.baseCoin, s.quoteCoin, type, {
          tick: s.priceMultiplier || increment(s.pricePrecision),
          step: s.quantityMultiplier || increment(s.quantityPrecision),
          min: s.minOrderQty,
          notional: s.minOrderAmount,
          leverage: s.maxLeverage,
        }),
      );
  };
}
export const bitget: Catalogs = {
  spot: { spot: catalog("SPOT") },
  perp: {
    usdt: catalog("USDT-FUTURES"),
    usdc: catalog("USDC-FUTURES"),
    coin: catalog("COIN-FUTURES"),
  },
};
