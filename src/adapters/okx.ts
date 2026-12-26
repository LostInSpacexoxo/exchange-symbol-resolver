import { RestClient } from "okx-api";
import {
  network,
  D,
  instrument,
  type Catalogs,
  type Loader,
} from "../model.js";

function catalog(instType: "SPOT" | "SWAP"): Loader {
  return async (options) => {
    const data = await new RestClient(options, network).getInstruments({
      instType,
    });
    return data
      .filter((s) => s.state === "live")
      .map((s) => {
        const [base, quote] = s.instId.split("-");
        const spot = instType === "SPOT";
        return instrument(
          "okx",
          s.instId,
          s.baseCcy || base!,
          s.quoteCcy || quote!,
          spot ? "spot" : s.ctType === "inverse" ? "inverse" : "linear",
          {
            tick: s.tickSz,
            step: s.lotSz,
            min: s.minSz,
            leverage: s.lever,
            multiplier: spot ? 1 : new D(s.ctVal).mul(s.ctMult || 1),
          },
        );
      });
  };
}
export const okx: Catalogs = {
  spot: { spot: catalog("SPOT") },
  perp: { swap: catalog("SWAP") },
};
