import { createServer } from "node:http";
import { once } from "node:events";

// Wire formats returned to the installed SDKs, including their response envelopes.
function fixture(path, query, body, headers) {
  const spot = { symbol: "BTCUSDT", baseCoin: "BTC", quoteCoin: "USDT" };
  switch (path) {
    case "/spot/currency_pairs":
      return [
        {
          id: "BTC_USDT",
          base: "BTC",
          quote: "USDT",
          precision: 2,
          amount_precision: 5,
          min_quote_amount: "3",
          trade_status: "tradable",
        },
      ];
    case "/futures/usdt/contracts":
    case "/futures/btc/contracts": {
      const inverse = path.includes("/btc/");
      return [
        {
          name: inverse ? "BTC_USD" : "BTC_USDT",
          type: inverse ? "inverse" : "direct",
          quanto_multiplier: inverse ? "100" : "0.0001",
          order_price_round: "0.1",
          enable_decimal: !inverse,
          order_size_min: inverse
            ? "1"
            : headers["x-gate-size-decimal"] === "1"
              ? "0.1"
              : 0,
          leverage_max: "100",
        },
      ];
    }
    case "/api/v2/symbols":
      return {
        code: "200000",
        data: [
          {
            symbol: "BTC-USDT",
            baseCurrency: "BTC",
            quoteCurrency: "USDT",
            baseMinSize: "0.001",
            baseIncrement: "0.0001",
            priceIncrement: "0.1",
            minFunds: "5",
            enableTrading: true,
          },
        ],
      };
    case "/api/v1/contracts/active":
      return {
        code: "200000",
        data: [
          {
            symbol: "XBTUSDTM",
            baseCurrency: "XBT",
            quoteCurrency: "USDT",
            lotSize: 1,
            tickSize: 0.1,
            multiplier: 0.001,
            status: "Open",
            isInverse: false,
            maxLeverage: 50,
            expireDate: null,
          },
        ],
      };
    case "/api/v3/brokerage/market/products": {
      const perp = query.get("product_type") === "FUTURE";
      return {
        num_products: 1,
        products: [
          {
            product_id: perp ? "BTC-PERP-INTX" : "BTC-USD",
            base_currency_id: "BTC",
            quote_currency_id: perp ? "USDC" : "USD",
            product_type: perp ? "FUTURE" : "SPOT",
            status: "online",
            price_increment: "0.01",
            base_increment: "0.000001",
            quote_min_size: "1",
            future_product_details: perp
              ? {
                  contract_expiry_type: "PERPETUAL",
                  contract_root_unit: "BTC",
                  contract_size: "1",
                  perpetual_details: { max_leverage: "10" },
                }
              : undefined,
          },
        ],
      };
    }
    case "/info":
      if (body.type === "spotMeta")
        return {
          tokens: [
            { name: "USDC", index: 0, szDecimals: 2 },
            { name: "UBTC", index: 4, szDecimals: 5 },
          ],
          universe: [{ name: "@3", tokens: [4, 0], index: 3 }],
        };
      if (body.type === "meta")
        return {
          universe: [
            { name: "BTC", szDecimals: 5, maxLeverage: 40 },
            { name: "ETH", szDecimals: 4, maxLeverage: 25, isDelisted: true },
          ],
        };
      break;
    case "/0/public/AssetPairs":
      return {
        error: [],
        result: {
          XXBTZUSD: {
            altname: "XBTUSD",
            leverage_buy: [2, 3, 5],
            leverage_sell: [2, 3, 5],
            wsname: "XBT/USD",
            base: "XXBT",
            quote: "ZUSD",
            tick_size: "0.10",
            lot_decimals: 8,
            ordermin: "0.0001",
            costmin: "0.5",
          },
        },
      };
    case "/derivatives/api/v3/instruments":
      return {
        result: "success",
        instruments: [
          {
            symbol: "PF_XBTUSD",
            pair: "XBT:USD",
            type: "flexible_futures",
            tradeable: true,
            tickSize: 0.5,
            contractValueTradePrecision: 4,
            contractSize: 1,
            marginLevels: [{ initialMargin: 0.02 }],
          },
        ],
      };
    case "/v1/settings/common/market-symbols":
      return {
        status: "ok",
        data: [
          {
            symbol: "btcusdt",
            bc: "btc",
            qc: "usdt",
            state: "online",
            pp: 2,
            ap: 6,
            minoa: "0.0002",
            minov: 5,
          },
        ],
      };
    case "/linear-swap-api/v1/swap_contract_info":
    case "/swap-api/v1/swap_contract_info": {
      const linear = path.startsWith("/linear");
      return {
        status: "ok",
        data: [
          {
            symbol: "BTC",
            contract_code: linear ? "BTC-USDT" : "BTC-USD",
            contract_size: linear ? 0.001 : 100,
            contract_status: 1,
            price_tick: 0.1,
          },
        ],
      };
    }
    case "/api/v3/exchangeInfo":
    case "/fapi/v1/exchangeInfo":
    case "/dapi/v1/exchangeInfo": {
      const coin = path.startsWith("/dapi"),
        future = !path.startsWith("/api");
      const symbol = {
        symbol: coin ? "BTCUSD_PERP" : "BTCUSDT",
        baseAsset: "BTC",
        quoteAsset: coin ? "USD" : "USDT",
        [coin ? "contractStatus" : "status"]: "TRADING",
        contractType: future ? "PERPETUAL" : undefined,
        contractSize: coin ? 100 : undefined,
        filters: [
          { filterType: "PRICE_FILTER", tickSize: "0.01000000" },
          {
            filterType: "LOT_SIZE",
            stepSize: coin ? "1" : "0.001",
            minQty: coin ? "1" : "0.002",
          },
          future
            ? { filterType: "MIN_NOTIONAL", notional: "5" }
            : { filterType: "NOTIONAL", minNotional: "10" },
        ],
      };
      return {
        symbols: future
          ? [
              symbol,
              { ...symbol, symbol: "DATED", contractType: "CURRENT_QUARTER" },
            ]
          : [symbol],
      };
    }
    case "/v5/market/instruments-info": {
      const category = query.get("category"),
        inverse = category === "inverse",
        second = query.has("cursor");
      const item = {
        ...spot,
        status: "Trading",
        priceFilter: { tickSize: "0.5" },
        lotSizeFilter: {
          minOrderQty: "0.001",
          basePrecision: "0.0001",
          minOrderAmt: "5",
        },
      };
      if (category !== "spot")
        Object.assign(item, {
          contractType: inverse ? "InversePerpetual" : "LinearPerpetual",
          symbol: inverse ? "BTCUSD" : "BTCUSDT",
          quoteCoin: inverse ? "USD" : "USDT",
          lotSizeFilter: {
            qtyStep: inverse ? "1" : "0.001",
            minOrderQty: inverse ? "1" : "0.001",
            minNotionalValue: "5",
          },
          leverageFilter: { maxLeverage: "100" },
        });
      if (second) Object.assign(item, { baseCoin: "SOL", symbol: "SOLUSDT" });
      return {
        retCode: 0,
        retMsg: "OK",
        result: {
          category,
          list: [item],
          nextPageCursor: category === "linear" && !second ? "next" : "",
        },
      };
    }
    case "/api/v5/public/instruments": {
      const swap = query.get("instType") === "SWAP";
      return {
        code: "0",
        msg: "",
        data: [
          {
            instType: swap ? "SWAP" : "SPOT",
            state: "live",
            instId: swap ? "BTC-USDT-SWAP" : "BTC-USDT",
            baseCcy: swap ? "" : "BTC",
            quoteCcy: swap ? "" : "USDT",
            ctType: swap ? "linear" : "",
            ctVal: swap ? "0.01" : "",
            ctMult: swap ? "1" : "",
            tickSz: "0.05",
            lotSz: swap ? "0.1" : "0.00001",
            minSz: swap ? "0.2" : "0.0001",
            lever: "20",
          },
        ],
      };
    }
    case "/api/v3/market/instruments": {
      const category = query.get("category"),
        inverse = category === "COIN-FUTURES";
      const item = {
        ...spot,
        category,
        status: "online",
        pricePrecision: "2",
        quantityPrecision: "5",
        minOrderAmount: "5",
        minOrderQty: "0.001",
      };
      if (category !== "SPOT")
        Object.assign(item, {
          type: "perpetual",
          priceMultiplier: "0.25",
          quantityMultiplier: inverse ? "1" : "0.001",
          maxLeverage: "75",
          symbol: inverse ? "BTCUSD" : "BTC" + category.split("-")[0],
          quoteCoin: inverse ? "USD" : category.split("-")[0],
        });
      return { code: "00000", msg: "success", data: [item] };
    }
  }
}

export async function loopback(t, { fail } = {}) {
  const requests = [],
    unexpected = [];
  const server = createServer(async (req, res) => {
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    requests.push(req.url);
    let body = "";
    for await (const chunk of req) body += chunk;
    const payload = fixture(
      pathname,
      searchParams,
      body && JSON.parse(body),
      req.headers,
    );
    if (!payload) unexpected.push(req.url);
    const failed = fail?.(pathname);
    res.writeHead(failed ? 503 : payload ? 200 : 404, {
      "Content-Type": "application/json",
    });
    res.end(
      JSON.stringify(failed ? { message: "maintenance" } : (payload ?? {})),
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return {
    baseUrl: "http://127.0.0.1:" + server.address().port,
    requests,
    unexpected,
  };
}
