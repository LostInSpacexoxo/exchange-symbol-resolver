import { CBAdvancedTradeClient } from "coinbase-api";
import { network, instrument, type Catalogs, type Loader } from "../model.js";

function catalog(product_type: "SPOT" | "FUTURE"): Loader {
  return async (options) => {
    const perp = product_type === "FUTURE";
    const { products } = await new CBAdvancedTradeClient(
      options,
      network,
    ).getPublicProducts({
      product_type,
      get_all_products: true,
      ...(perp && { contract_expiry_type: "PERPETUAL" }),
    });
    return products.flatMap((s) => {
      const details = s.future_product_details;
      if (
        s.is_disabled ||
        s.trading_disabled ||
        s.cancel_only ||
        s.status !== "online" ||
        s.product_type !== product_type
      )
        return [];
      if (perp && details?.contract_expiry_type !== "PERPETUAL") return [];
      return instrument(
        "coinbase",
        s.product_id,
        details?.contract_root_unit || s.base_currency_id,
        s.quote_currency_id,
        perp ? "linear" : "spot",
        {
          tick: s.price_increment || s.quote_increment,
          step: s.base_increment,
          min: s.base_min_size,
          notional: s.quote_min_size,
          multiplier: details?.contract_size || 1,
          leverage: details?.perpetual_details?.max_leverage,
        },
      );
    });
  };
}
export const coinbase: Catalogs = {
  spot: { spot: catalog("SPOT") },
  perp: { perpetual: catalog("FUTURE") },
};
