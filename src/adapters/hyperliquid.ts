import { RestClient } from "@siebly/hyperliquid-api";
import { network, D, increment, instrument, type Catalogs } from "../model.js";

// The tick is a lower bound. Fractional prices also have a significant digit limit.
function precision(sizeDecimals: number, maximum: number) {
  return {
    step: increment(sizeDecimals),
    tick: increment(new D(maximum).minus(sizeDecimals)),
    digits: 5,
  };
}
export const hyperliquid: Catalogs = {
  spot: {
    async spot(options) {
      const { tokens, universe } = await new RestClient(
        options,
        network,
      ).getSpotMetadata();
      const byIndex = new Map(tokens.map((s) => [s.index, s]));
      return universe.flatMap((s) => {
        const base = byIndex.get(s.tokens[0]),
          quote = byIndex.get(s.tokens[1]);
        if (!base || !quote) return [];
        return instrument(
          "hyperliquid",
          s.name,
          base.name,
          quote.name,
          "spot",
          precision(base.szDecimals, 8),
        );
      });
    },
  },
  perp: {
    async perp(options) {
      const { universe } = await new RestClient(
        options,
        network,
      ).getPerpMetadata();
      return universe
        .filter((s) => !s.isDelisted)
        .map((s) =>
          instrument("hyperliquid", s.name, s.name, "USDC", "linear", {
            ...precision(s.szDecimals, 6),
            leverage: s.maxLeverage,
          }),
        );
    },
  },
};
