import { useMemo, useState } from "react";
import { MagneticButton } from "./MagneticButton";
import type { SandboxEngine, Side } from "../lib/sandbox";

type Props = {
  engine: SandboxEngine;
  version: number;
  onChange: () => void;
  onPulse: () => void;
};

export function TradingDesk({ engine, version, onChange, onPulse }: Props) {
  const snap = useMemo(() => engine.snapshot(), [engine, version]);
  const [side, setSide] = useState<Side>("buy");
  const [price, setPrice] = useState(100);
  const [size, setSize] = useState(10);
  const [sealing, setSealing] = useState(false);
  const [status, setStatus] = useState("Desk armed. Plaintext never leaves this panel.");
  const buys = snap.orders.filter((o) => o.side === "buy" && o.active);
  const sells = snap.orders.filter((o) => o.side === "sell" && o.active);

  const seal = async () => {
    setSealing(true);
    setStatus("Encrypting price, size, and side into FHE handles…");
    await new Promise((r) => setTimeout(r, 700));
    const order = engine.submitOrder(side, price, size);
    setSealing(false);
    setStatus(`Order #${order.id} sealed as ${order.priceHandle.slice(0, 22)}…`);
    onPulse();
    onChange();
  };

  const match = () => {
    if (!buys[0] || !sells[0]) {
      setStatus("Need one live buy and one live sell.");
      return;
    }
    const fill = engine.match(buys[0].id, sells[0].id);
    setStatus(
      fill.fillSize > 0
        ? `FHE midpoint fill ${fill.fillSize} @ ${fill.clearingPrice}. Handles only on the tape.`
        : "Prices did not cross. Fill size encrypted as zero.",
    );
    onPulse();
    onChange();
  };

  return (
    <section id="desk" className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-[#7C5CFF]">Encrypted batch engine</p>
          <h2 className="font-display mt-3 text-4xl md:text-5xl">Dark pool desk</h2>
        </div>
        <div className="rounded-full border border-amber-300/20 bg-amber-300/8 px-3 py-1 font-mono text-[11px] text-amber-100">
          SANDBOX MODE · INTERACTIVE FHE SIMULATION
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="glass rounded-[28px] p-5 md:p-6">
          <div className="mb-5 flex gap-2">
            {(["buy", "sell"] as const).map((s) => (
              <button
                key={s}
                data-testid={`side-${s}`}
                onClick={() => setSide(s)}
                className={`rounded-full px-4 py-1.5 text-sm capitalize ${
                  side === s ? (s === "buy" ? "bg-[#10B981] text-black" : "bg-white text-black") : "border border-white/10"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-[#9a9aa3]">
              Limit price
              <input
                data-testid="order-price"
                type="number"
                value={price}
                onChange={(e) => setPrice(Number(e.target.value))}
                className="mt-2 w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none"
              />
            </label>
            <label className="block text-sm text-[#9a9aa3]">
              Size
              <input
                data-testid="order-size"
                type="number"
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="mt-2 w-full rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-white outline-none"
              />
            </label>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <MagneticButton data-testid="seal-order" onClick={seal} disabled={sealing}>
              {sealing ? "Sealing…" : "Seal encrypted order"}
            </MagneticButton>
            <MagneticButton tone="emerald" data-testid="match-orders" onClick={match}>
              Run FHE match
            </MagneticButton>
          </div>
          <p className="mt-4 font-mono text-xs text-[#9a9aa3]" data-testid="desk-status">
            {status}
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl border border-white/8 p-4">
              <div className="text-[#9a9aa3]">Buyer vault USDC</div>
              <div className="mt-1 font-display text-2xl">{snap.vault.buyerUsdc.toLocaleString()}</div>
            </div>
            <div className="rounded-2xl border border-white/8 p-4">
              <div className="text-[#9a9aa3]">Seller inventory</div>
              <div className="mt-1 font-display text-2xl">{snap.vault.sellerAsset}</div>
            </div>
          </div>
        </div>

        <div className="glass rounded-[28px] p-5 md:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-2xl">Sealed blotter</h3>
            <span className="font-mono text-xs text-[#9a9aa3]">{snap.orders.length} handles</span>
          </div>
          <div className="space-y-3" data-testid="blotter">
            {snap.orders.length === 0 && <p className="text-sm text-[#9a9aa3]">No sealed orders yet.</p>}
            {snap.orders.map((o) => (
              <div key={o.id} className="rounded-2xl border border-white/8 bg-black/25 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span>
                    #{o.id} · {o.trader}
                  </span>
                  <span className={o.active ? "text-[#10B981]" : "text-[#9a9aa3]"}>{o.active ? "LIVE" : "CLOSED"}</span>
                </div>
                <div className="mt-2 font-mono text-[11px] leading-5 text-[#cfc6ff]">
                  px {o.priceHandle.slice(0, 22)}…
                  <br />
                  sz {o.sizeHandle.slice(0, 22)}…
                  <br />
                  sd {o.sideHandle.slice(0, 22)}…
                </div>
                {o.active && (
                  <button
                    className="mt-3 text-xs text-[#9a9aa3] underline"
                    onClick={() => {
                      engine.cancel(o.id);
                      onChange();
                    }}
                  >
                    Cancel + refund encrypted collateral
                  </button>
                )}
              </div>
            ))}
          </div>
          {snap.fills[0] && (
            <div className="mt-4 rounded-2xl border border-[#10B981]/30 bg-[#10B981]/8 p-4" data-testid="last-fill">
              <div className="text-xs uppercase tracking-[0.2em] text-[#10B981]">Last FHE clear</div>
              <div className="mt-2 font-mono text-xs text-[#d7d7de]">
                fill {snap.fills[0].fillHandle.slice(0, 24)}…
                <br />
                mid {snap.fills[0].clearingHandle.slice(0, 24)}…
              </div>
              <div className="mt-2 text-sm text-white">
                Local decrypt: {snap.fills[0].fillSize} @ {snap.fills[0].clearingPrice || "—"}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
