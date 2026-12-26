import { SpotClient, DerivativesClient } from "@siebly/kraken-api";
import { network, D, increment, instrument, type Catalogs } from "../model.js";

function legacy(code: string) {
  return /^[XZ][A-Z]{3}$/.test(code) ? code.slice(1) : code;
}
export const kraken: Catalogs = {
  spot: {
    async spot(options) {
      const { result } = await new SpotClient(options, network).getAssetPairs();
      return Object.values(result)
        .filter((s) => !s.status || s.status === "online")
        .map((s) => {
          const [base, quote] = s.wsname?.split("/") ?? [];
          return instrument(
            "kraken",
            s.altname,
            base || legacy(s.base),
            quote || legacy(s.quote),
            "spot",
            {
              tick: s.tick_size || increment(s.pair_decimals),
              step: increment(s.lot_decimals),
              min: s.ordermin,
              notional: s.costmin,
              leverage: D.max(
                0,
                ...(s.leverage_buy ?? []),
                ...(s.leverage_sell ?? []),
              ),
            },
          );
        });
    },
  },
  perp: {
    async futures(options) {
      const { instruments } = await new DerivativesClient(
        options,
        network,
      ).getInstruments();
      return instruments.flatMap((s) => {
        if (!s.tradeable || !/^P[FI]_/i.test(s.symbol) || !s.tickSize)
          return [];
        const [base, quote] = s.pair?.split(":") ?? [];
        const margin = s.marginLevels?.[0]?.initialMargin;
        return instrument(
          "kraken",
          s.symbol,
          s.base || base!,
          s.quote || quote!,
          s.type === "futures_inverse" ? "inverse" : "linear",
          {
            tick: s.tickSize,
            step: increment(s.contractValueTradePrecision ?? 0),
            multiplier: s.contractSize,
            leverage: margin ? new D(1).div(margin) : undefined,
          },
        );
      });
    },
  },
};
