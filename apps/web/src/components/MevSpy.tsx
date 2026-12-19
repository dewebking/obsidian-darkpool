import type { SpyEvent } from "../lib/sandbox";

type Props = {
  events: SpyEvent[];
  enabled: boolean;
  onToggle: () => void;
};

export function MevSpy({ events, enabled, onToggle }: Props) {
  return (
    <section id="spy" className="relative z-10 mx-auto max-w-7xl px-5 py-16 md:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.32em] text-[#7C5CFF]">Adversarial telemetry</p>
          <h2 className="font-display mt-3 text-4xl md:text-5xl">MEV Spy View vs FHE Core</h2>
        </div>
        <button
          data-testid="toggle-spy"
          onClick={onToggle}
          className="rounded-full border border-white/12 px-4 py-2 text-sm"
        >
          {enabled ? "Hide spy overlay" : "Reveal spy overlay"}
        </button>
      </div>
      <div className={`grid gap-4 ${enabled ? "md:grid-cols-2" : ""}`}>
        {enabled && (
          <div className="rounded-3xl border border-red-400/20 bg-[#14090c] p-5" data-testid="spy-panel">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-mono text-xs tracking-[0.2em] text-red-300">MEMPOOL SPY BOT</span>
              <span className="text-xs text-red-200/70">searching plaintext</span>
            </div>
            <div className="space-y-3">
              {events.length === 0 && <p className="text-sm text-[#9a9aa3]">No orders yet. Seal one on the desk.</p>}
              {events.map((e) => (
                <div key={e.id} className="rounded-2xl border border-white/8 bg-black/30 p-3">
                  <div className="text-xs text-[#9a9aa3]">{e.label}</div>
                  <div className="mt-1 font-mono text-sm text-red-200">LEAK ATTEMPT → {e.ciphertext}</div>
                  <div className="mt-1 text-xs text-[#7d7d86]">decoded size/price: ∅ &nbsp; sandwich: aborted</div>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="glass rounded-3xl p-5" data-testid="fhe-core-panel">
          <div className="mb-4 flex items-center justify-between">
            <span className="font-mono text-xs tracking-[0.2em] text-[#7C5CFF]">FHE CORE</span>
            <span className="text-xs text-[#10B981]">handles only</span>
          </div>
          <div className="space-y-3">
            {events.length === 0 && <p className="text-sm text-[#9a9aa3]">Ciphertext stream idle.</p>}
            {events.map((e) => (
              <div key={e.id} className="rounded-2xl border border-white/8 bg-black/25 p-3">
                <div className="text-xs text-[#9a9aa3]">{e.label}</div>
                <div className="seal-shimmer mt-1 font-mono text-sm">{e.ciphertext}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
