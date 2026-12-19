import { motion } from "motion/react";

const stats = [
  { k: "40%+", v: "of US equity volume already prints in dark pools — size still leaks on public chains." },
  { k: "0", v: "plaintext prices, sizes, or sides stored by Obsidian matching." },
  { k: "FHE", v: "midpoint clearing: (bid + ask) / 2, computed on ciphertexts." },
];

export function Narrative() {
  return (
    <section id="thesis" className="relative z-10 mx-auto max-w-7xl px-5 py-28 md:px-8">
      <p className="text-xs uppercase tracking-[0.32em] text-[#7C5CFF]">The confidentiality thesis</p>
      <h2 className="font-display mt-4 max-w-4xl text-4xl leading-[0.95] md:text-6xl">
        Wall Street hid the tape.
        <br />
        Public chains put it on a billboard.
      </h2>
      <p className="mt-6 max-w-2xl text-[#b9b9c2] leading-7">
        Transparent AMMs made DeFi legible and predatory. Searchers watch the mempool, reconstruct intent, and
        tax every large order. A dark pool restores size discovery without publishing the blotter. FHE makes
        that possible without a trusted operator.
      </p>
      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {stats.map((s, i) => (
          <motion.article
            key={s.k}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ delay: i * 0.08 }}
            className="glass rounded-3xl p-6"
          >
            <div className="font-display text-4xl text-white">{s.k}</div>
            <p className="mt-3 text-sm leading-6 text-[#a7a7b0]">{s.v}</p>
          </motion.article>
        ))}
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {[
          ["Zero MEV", "Encrypted orders cannot be sandwiched. The mempool sees handles, not intent."],
          ["Zero front-running", "Matching is branchless FHE select. Observers cannot tell a fill from a no-op."],
          ["Zero whale tracking", "Vault balances stay euint64. Only the owner can decrypt with an explicit permit."],
        ].map(([title, body]) => (
          <div key={title} className="rounded-3xl border border-white/8 p-6">
            <h3 className="font-display text-2xl">{title}</h3>
            <p className="mt-2 text-sm leading-6 text-[#9a9aa3]">{body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
