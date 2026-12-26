import { D, positive, type Instrument } from "./model.js";
export interface Order {
  price: string;
  side: "buy" | "sell";
  mode?: "conservative" | "aggressive" | "nearest";
  qty?: string;
  contracts?: string;
  notional?: string;
  leverage?: string;
}

export function validateOrder(order: Order) {
  if (order.side !== "buy" && order.side !== "sell")
    throw new Error("Specify --side buy or sell");
  if (
    !["conservative", "aggressive", "nearest"].includes(
      order.mode ?? "conservative",
    )
  )
    throw new Error("Invalid rounding mode");
  const sizes = [order.qty, order.notional, order.contracts].filter(
    (x) => x !== undefined,
  );
  if (sizes.length !== 1)
    throw new Error("Specify exactly one of --qty, --notional or --contracts");
  if (!order.price) throw new Error("Specify --price");
  return {
    price: positive(order.price, "price"),
    size: positive(sizes[0]!, "quantity"),
    leverage:
      order.leverage === undefined
        ? undefined
        : positive(order.leverage, "leverage"),
  };
}

export function round(item: Instrument, order: Order) {
  const { price: input, size, leverage } = validateOrder(order);
  const mode = order.mode ?? "conservative";
  const up = (order.side === "buy") === (mode === "aggressive");
  const direction =
    mode === "nearest" ? D.ROUND_HALF_UP : up ? D.ROUND_CEIL : D.ROUND_FLOOR;
  let tick = positive(item.tickSize, "tick");
  if (item.priceSignificantDigits) {
    // Every integer is allowed even above the fractional significant digit limit.
    const significantTick = D.pow(
      10,
      new D(input.e).plus(1).minus(item.priceSignificantDigits),
    );
    tick = D.max(tick, D.min(1, significantTick));
  }
  const price = input.div(tick).toDecimalPlaces(0, direction).mul(tick);
  if (price.isZero()) throw new Error("Price rounds to zero");
  const step = positive(item.stepSize, "step");
  const multiplier = positive(item.contractMultiplier, "multiplier");
  const inverse = item.multiplierUnit === "quote";
  // Use a single integer division so a repeating base/quote conversion
  // cannot lose an entire lot at an exact boundary.
  const quotePerUnit = inverse ? multiplier : multiplier.mul(price);
  const lots =
    order.contracts !== undefined
      ? size.divToInt(step)
      : (order.qty !== undefined ? size.mul(price) : size).divToInt(
          quotePerUnit.mul(step),
        );
  const nativeQty = lots.mul(step);
  const notional = nativeQty.mul(quotePerUnit);
  const baseQty = inverse ? notional.div(price) : nativeQty.mul(multiplier);
  const violations: string[] = [];
  if (nativeQty.lt(item.minQty)) violations.push("minQty");
  if (item.minNotional && notional.lt(item.minNotional))
    violations.push("minNotional");
  if (leverage && item.maxLeverage && leverage.gt(item.maxLeverage))
    violations.push("maxLeverage");
  return {
    side: order.side,
    mode,
    price: price.toFixed(),
    nativeQty: nativeQty.toFixed(),
    baseQty: baseQty.toFixed(),
    notional: notional.toFixed(),
    ...(leverage && { leverage: leverage.toFixed() }),
    valid: !violations.length,
    violations,
  };
}
