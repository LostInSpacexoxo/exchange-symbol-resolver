import { SpotClient, FuturesClient } from "@siebly/htx-api";
import {
  network,
  increment,
  instrument,
  type Catalogs,
  type Loader,
} from "../model.js";

function swaps(type: "linear" | "inverse"): Loader {
  return async (options) => {
    const client = new FuturesClient(options, network);
    const { data } =
      type === "linear"
        ? await client.getLinearSwapContractInfo()
        : await client.getCoinMPerpContractInfo();
    return data.flatMap((s) => {
      if (
        s.contract_status !== 1 ||
        ("business_type" in s && s.business_type === "futures")
      )
        return [];
      const [base, quote] = s.contract_code.split("-");
      return instrument(
        "htx",
        s.contract_code,
        s.symbol || base!,
        quote!,
        type,
        { tick: s.price_tick, step: 1, multiplier: s.contract_size },
      );
    });
  };
}
export const htx: Catalogs = {
  spot: {
    async spot(options) {
      const { data } = await new SpotClient(
        options,
        network,
      ).getMarketSymbolsSettings();
      return data.flatMap((s) => {
        if (
          s.state !== "online" ||
          !s.bc ||
          !s.qc ||
          s.ap == null ||
          s.pp == null
        )
          return [];
        return instrument("htx", s.symbol, s.bc, s.qc, "spot", {
          tick: increment(s.pp),
          step: increment(s.ap),
          min: s.lominoa ?? s.minoa,
          notional: s.minov,
        });
      });
    },
  },
  perp: { linear: swaps("linear"), inverse: swaps("inverse") },
};
