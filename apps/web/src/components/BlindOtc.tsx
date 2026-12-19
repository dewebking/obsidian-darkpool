import { useMemo, useState } from "react";
import { MagneticButton } from "./MagneticButton";
import type { SandboxEngine } from "../lib/sandbox";

type Props = {
  engine: SandboxEngine;
  version: number;
  onChange: () => void;
  onPulse: () => void;
};

export function BlindOtc({ engine, version, onChange, onPulse }: Props) {
  const snap = useMemo(() => engine.snapshot(), [engine, version]);
  const [maxPrice, setMaxPrice] = useState(110);
  const [minPrice, setMinPrice] = useState(90);
  const [size, setSize] = useState(6);
  const [status, setStatus] = useState("Buyer posts an encrypted walk-away. Seller answers in the dark.");
  const open = snap.deals.find((d) => !d.settled);

  return (
    <section id="otc" className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:px-8">
      <p className="text-xs uppercase tracking-[0.32em] text-[#7C5CFF]">Institutional table</p>
      <h2 className="font-display mt-3 text-4xl md:text-5xl">Blind OTC negotiation</h2>
      <p className="mt-4 max-w-2xl text-[#b9b9c2]">
        Buyer locks an encrypted max price. Seller answers with an encrypted min. The contract settles at the
        midpoint only if the ranges cross — neither walk-away number is ever public.
      </p>
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <div className="glass rounded-[28px] p-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm text-[#9a9aa3]">
              Buyer max
              <input
                data-testid="otc-max"
                type="number"
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="mt-2 w-full rounded-2xl border border-white/10 bg-black/40 px-3 py-3 text-white"
              />
            </label>
            <label className="text-sm text-[#9a9aa3]">
              Seller min
              <input
                data-testid="otc-min"
                type="number"
                value={minPrice}
                onChange={(e) => setMinPrice(Number(e.target.value))}
                className="mt-2 w-full rounded-2xl border border-white/10 bg-black/40 px-3 py-3 text-white"
              />
            </label>
            <label className="text-sm text-[#9a9aa3]">
              Size
              <input
                data-testid="otc-size"
                type="number"
                value={size}
                onChange={(e) => setSize(Number(e.target.value))}
                className="mt-2 w-full rounded-2xl border border-white/10 bg-black/40 px-3 py-3 text-white"
              />
            </label>
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <MagneticButton
              data-testid="otc-create"
              onClick={() => {
                const deal = engine.createDeal(maxPrice, size);
                setStatus(`Deal #${deal.id} locked. Max handle ${deal.maxHandle.slice(0, 18)}…`);
                onPulse();
                onChange();
              }}
            >
              Create blind deal
            </MagneticButton>
            <MagneticButton
              tone="ghost"
              data-testid="otc-counter"
              onClick={() => {
                if (!open) return setStatus("Create a deal first.");
                engine.counterDeal(open.id, minPrice);
                setStatus(`Counter sealed for deal #${open.id}.`);
                onPulse();
                onChange();
              }}
            >
              Submit counter
            </MagneticButton>
            <MagneticButton
              tone="emerald"
              data-testid="otc-settle"
              onClick={() => {
                if (!open) return setStatus("No open deal.");
                const settled = engine.settleDeal(open.id);
                setStatus(
                  settled.matched
                    ? `Settled at encrypted midpoint ${settled.clearingPrice}.`
                    : "No cross. Collateral returned. Walk-aways stay sealed.",
                );
                onPulse();
                onChange();
              }}
            >
              Settle in FHE
            </MagneticButton>
          </div>
          <p className="mt-4 font-mono text-xs text-[#9a9aa3]" data-testid="otc-status">
            {status}
          </p>
        </div>
        <div className="glass rounded-[28px] p-6" data-testid="otc-blotter">
          {snap.deals.length === 0 && <p className="text-sm text-[#9a9aa3]">No negotiations yet.</p>}
          {snap.deals.map((d) => (
            <div key={d.id} className="mb-3 rounded-2xl border border-white/8 p-4">
              <div className="flex justify-between text-sm">
                <span>Deal #{d.id}</span>
                <span className={d.settled ? "text-[#10B981]" : "text-[#7C5CFF]"}>
                  {d.settled ? (d.matched ? "SETTLED" : "RETURNED") : "OPEN"}
                </span>
              </div>
              <div className="mt-2 font-mono text-[11px] leading-5 text-[#cfc6ff]">
                max {d.maxHandle.slice(0, 22)}…
                <br />
                min {d.minHandle ? `${d.minHandle.slice(0, 22)}…` : "awaiting seller"}
              </div>
              {d.settled && (
                <div className="mt-2 text-sm">
                  Local decrypt: {d.matched ? `mid ${d.clearingPrice}` : "no match"} · handle{" "}
                  {d.clearingHandle?.slice(0, 16)}…
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
