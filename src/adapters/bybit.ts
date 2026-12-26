import { RestClientV5 } from "bybit-api";
import {
  network,
  instrument,
  type Instrument,
  type Catalogs,
  type Loader,
} from "../model.js";

function catalog(category: "spot" | "linear" | "inverse"): Loader {
  return async (options) => {
    const client = new RestClientV5(options, network);
    const rows: Instrument[] = [];
    const seen = new Set<string>();
    let cursor: string | undefined;
    do {
      const { retCode, retMsg, result } = await client.getInstrumentsInfo({
        category,
        cursor,
      });
      if (retCode !== 0) throw new Error(retMsg);
      for (const s of result.list) {
        if (
          s.status !== "Trading" ||
          ("contractType" in s && !s.contractType.endsWith("Perpetual"))
        )
          continue;
        const lot = s.lotSizeFilter;
        rows.push(
          instrument("bybit", s.symbol, s.baseCoin, s.quoteCoin, category, {
            tick: s.priceFilter.tickSize,
            step: "qtyStep" in lot ? lot.qtyStep : lot.basePrecision,
            min: lot.minOrderQty,
            notional:
              "minOrderAmt" in lot ? lot.minOrderAmt : lot.minNotionalValue,
            leverage:
              "leverageFilter" in s ? s.leverageFilter.maxLeverage : undefined,
          }),
        );
      }
      cursor = result.nextPageCursor;
      if (cursor && seen.has(cursor)) throw new Error("Repeated page cursor");
      if (cursor) seen.add(cursor);
    } while (cursor);
    return rows;
  };
}
export const bybit: Catalogs = {
  spot: { spot: catalog("spot") },
  perp: { linear: catalog("linear"), inverse: catalog("inverse") },
};
