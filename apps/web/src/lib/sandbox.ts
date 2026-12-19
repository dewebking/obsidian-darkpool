export type Side = "buy" | "sell";

export type SandboxOrder = {
  id: number;
  trader: string;
  side: Side;
  price: number;
  size: number;
  remaining: number;
  priceHandle: string;
  sizeHandle: string;
  sideHandle: string;
  active: boolean;
};

export type SandboxFill = {
  buyId: number;
  sellId: number;
  clearingPrice: number;
  fillSize: number;
  clearingHandle: string;
  fillHandle: string;
  crossed: boolean;
};

export type BlindDeal = {
  id: number;
  buyer: string;
  seller?: string;
  maxPrice: number;
  minPrice?: number;
  size: number;
  maxHandle: string;
  minHandle?: string;
  sizeHandle: string;
  settled: boolean;
  matched?: boolean;
  clearingPrice?: number;
  clearingHandle?: string;
};

export type SpyEvent = {
  id: string;
  at: number;
  label: string;
  plaintext: string;
  ciphertext: string;
  leaked: boolean;
};

function handle(seed: string): string {
  const bytes = new Uint8Array(32);
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  for (let i = 0; i < 32; i += 1) {
    h ^= i * 97 + seed.length;
    h = Math.imul(h, 16777619);
    bytes[i] = h & 0xff;
  }
  return `0x${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export function createSandbox() {
  let nextOrderId = 1;
  let nextDealId = 1;
  const orders: SandboxOrder[] = [];
  const deals: BlindDeal[] = [];
  const fills: SandboxFill[] = [];
  const spy: SpyEvent[] = [];
  const vault = {
    buyerUsdc: 250_000,
    buyerAsset: 0,
    sellerUsdc: 0,
    sellerAsset: 180,
  };

  const pushSpy = (label: string, plaintext: string, ciphertext: string) => {
    spy.unshift({
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      at: Date.now(),
      label,
      plaintext,
      ciphertext,
      leaked: false,
    });
  };

  return {
    snapshot() {
      return {
        orders: [...orders],
        deals: [...deals],
        fills: [...fills],
        spy: [...spy],
        vault: { ...vault },
      };
    },
    submitOrder(side: Side, price: number, size: number) {
      const id = nextOrderId++;
      const trader = side === "buy" ? "Sandbox Buyer" : "Sandbox Seller";
      const order: SandboxOrder = {
        id,
        trader,
        side,
        price,
        size,
        remaining: size,
        priceHandle: handle(`px-${id}-${price}-${Date.now()}`),
        sizeHandle: handle(`sz-${id}-${size}-${Date.now()}`),
        sideHandle: handle(`sd-${id}-${side}-${Date.now()}`),
        active: true,
      };
      if (side === "buy") vault.buyerUsdc -= price * size;
      else vault.sellerAsset -= size;
      orders.unshift(order);
      pushSpy(
        `Order #${id} sealed`,
        `${side.toUpperCase()} ${size} @ ${price}`,
        `${order.priceHandle.slice(0, 18)}…`,
      );
      return order;
    },
    match(buyId: number, sellId: number) {
      const buy = orders.find((o) => o.id === buyId && o.side === "buy" && o.active);
      const sell = orders.find((o) => o.id === sellId && o.side === "sell" && o.active);
      if (!buy || !sell) throw new Error("Need a live buy and sell order");
      const crossed = buy.price >= sell.price;
      const fillSize = crossed ? Math.min(buy.remaining, sell.remaining) : 0;
      const clearingPrice = Math.floor((buy.price + sell.price) / 2);
      if (fillSize > 0) {
        buy.remaining -= fillSize;
        sell.remaining -= fillSize;
        vault.buyerAsset += fillSize;
        vault.sellerUsdc += clearingPrice * fillSize;
        vault.buyerUsdc += (buy.price - clearingPrice) * fillSize;
        if (buy.remaining === 0) buy.active = false;
        if (sell.remaining === 0) sell.active = false;
      }
      const fill: SandboxFill = {
        buyId,
        sellId,
        clearingPrice: fillSize > 0 ? clearingPrice : 0,
        fillSize,
        clearingHandle: handle(`clr-${buyId}-${sellId}-${clearingPrice}`),
        fillHandle: handle(`fill-${buyId}-${sellId}-${fillSize}`),
        crossed,
      };
      fills.unshift(fill);
      pushSpy(
        `matchOrders(${buyId}, ${sellId})`,
        fillSize > 0 ? `FILL ${fillSize} @ ${clearingPrice}` : "NO CROSS",
        fill.fillHandle.slice(0, 18) + "…",
      );
      return fill;
    },
    cancel(orderId: number) {
      const order = orders.find((o) => o.id === orderId);
      if (!order || !order.active) throw new Error("Order not cancellable");
      if (order.side === "buy") vault.buyerUsdc += order.price * order.remaining;
      else vault.sellerAsset += order.remaining;
      order.active = false;
      order.remaining = 0;
      pushSpy(`cancelOrder(${orderId})`, "REFUND COLLATERAL", order.sizeHandle.slice(0, 18) + "…");
    },
    createDeal(maxPrice: number, size: number) {
      const id = nextDealId++;
      const deal: BlindDeal = {
        id,
        buyer: "Institution A",
        maxPrice,
        size,
        maxHandle: handle(`max-${id}-${maxPrice}`),
        sizeHandle: handle(`dsz-${id}-${size}`),
        settled: false,
      };
      vault.buyerUsdc -= maxPrice * size;
      deals.unshift(deal);
      pushSpy(`createBlindDeal #${id}`, `MAX ${maxPrice} × ${size}`, deal.maxHandle.slice(0, 18) + "…");
      return deal;
    },
    counterDeal(dealId: number, minPrice: number) {
      const deal = deals.find((d) => d.id === dealId);
      if (!deal || deal.settled) throw new Error("Deal unavailable");
      deal.seller = "Institution B";
      deal.minPrice = minPrice;
      deal.minHandle = handle(`min-${dealId}-${minPrice}`);
      vault.sellerAsset -= deal.size;
      pushSpy(`submitCounterOffer #${dealId}`, `MIN ${minPrice}`, deal.minHandle.slice(0, 18) + "…");
      return deal;
    },
    settleDeal(dealId: number) {
      const deal = deals.find((d) => d.id === dealId);
      if (!deal || deal.minPrice === undefined) throw new Error("Need both sides");
      const matched = deal.maxPrice >= deal.minPrice;
      const clearing = Math.floor((deal.maxPrice + deal.minPrice) / 2);
      deal.settled = true;
      deal.matched = matched;
      deal.clearingPrice = matched ? clearing : 0;
      deal.clearingHandle = handle(`otc-${dealId}-${clearing}-${matched}`);
      if (matched) {
        vault.buyerAsset += deal.size;
        vault.sellerUsdc += clearing * deal.size;
        vault.buyerUsdc += (deal.maxPrice - clearing) * deal.size;
      } else {
        vault.buyerUsdc += deal.maxPrice * deal.size;
        vault.sellerAsset += deal.size;
      }
      pushSpy(
        `settleBlindDeal #${dealId}`,
        matched ? `MID ${clearing}` : "WALK AWAY",
        deal.clearingHandle.slice(0, 18) + "…",
      );
      return deal;
    },
  };
}

export type SandboxEngine = ReturnType<typeof createSandbox>;
