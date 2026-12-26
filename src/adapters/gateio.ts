import { RestClient } from "gateio-api";
import {
  network,
  increment,
  instrument,
  type Catalogs,
  type Loader,
} from "../model.js";
function futures(settle: "btc" | "usdt"): Loader {
  return async (options) => {
    const data = await new RestClient(options, {
      ...network,
      // Without this header fractional minima are truncated to zero.
      // Gate's SDK replaces constructor headers, so set it on the final GET.
      transformRequest(data, headers) {
        headers.set("X-Gate-Size-Decimal", "1");
        return data;
      },
    }).getFuturesContracts({ settle });
    return data.flatMap((s) => {
      if (
        s.in_delisting ||
        (s.status && s.status !== "trading") ||
        !s.name ||
        !s.order_price_round ||
        !s.quanto_multiplier
      )
        return [];
      const [base, quote] = s.name.split("_");
      return instrument(
        "gateio",
        s.name,
        base!,
        quote!,
        s.type === "inverse" ? "inverse" : "linear",
        {
          tick: s.order_price_round,
          step: s.enable_decimal ? (s.order_size_min ?? 1) : 1,
          min: s.order_size_min,
          multiplier:
            s.type === "inverse" && Number(s.quanto_multiplier) === 0
              ? "1"
              : s.quanto_multiplier,
          leverage: s.leverage_max,
        },
      );
    });
  };
}
export const gateio: Catalogs = {
  spot: {
    async spot(options) {
      const data = await new RestClient(
        options,
        network,
      ).getSpotCurrencyPairs();
      return data.flatMap((s) => {
        if (
          s.trade_status !== "tradable" ||
          !s.id ||
          !s.base ||
          !s.quote ||
          s.precision == null ||
          s.amount_precision == null
        )
          return [];
        return instrument("gateio", s.id, s.base, s.quote, "spot", {
          tick: increment(s.precision),
          step: increment(s.amount_precision),
          min: s.min_base_amount,
          notional: s.min_quote_amount,
        });
      });
    },
  },
  perp: { usdt: futures("usdt"), btc: futures("btc") },
};
