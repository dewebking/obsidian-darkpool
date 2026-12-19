import { motion } from "motion/react";
import { DarkPoolCore } from "./DarkPoolCore";
import { MagneticButton } from "./MagneticButton";

type Props = {
  pulseKey: number;
  mode: "sandbox" | "live";
};

export function Hero({ pulseKey, mode }: Props) {
  return (
    <section id="top" className="relative min-h-[100svh] overflow-hidden pt-28">
      <DarkPoolCore pulseKey={pulseKey} />
      <div className="relative z-10 mx-auto flex min-h-[calc(100svh-7rem)] max-w-7xl flex-col justify-end px-5 pb-16 md:px-8">
        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-5 text-xs uppercase tracking-[0.38em] text-[#7C5CFF]"
        >
          BNB Privacy Hackathon · Zama Confidential Onchain Finance
        </motion.p>
        <motion.h1
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.7 }}
          className="font-display max-w-5xl text-[14vw] leading-[0.86] tracking-[-0.04em] md:text-[7.4rem]"
        >
          The book
          <br />
          stays dark.
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.18 }}
          className="mt-6 max-w-xl text-base leading-7 text-[#c8c8d0] md:text-lg"
        >
          Obsidian is a trustless on-chain dark pool and encrypted OTC clearinghouse. Prices, sizes, and sides
          settle entirely inside Zama FHE — no operator, no plaintext mempool, no whale tape.
        </motion.p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <MagneticButton onClick={() => document.getElementById("desk")?.scrollIntoView({ behavior: "smooth" })}>
            Enter the desk
          </MagneticButton>
          <MagneticButton tone="ghost" onClick={() => document.getElementById("thesis")?.scrollIntoView({ behavior: "smooth" })}>
            Why FHE dark pools
          </MagneticButton>
          <span className="rounded-full border border-white/10 px-3 py-1 font-mono text-[11px] text-[#9a9aa3]">
            {mode === "sandbox" ? "SANDBOX DESK · NO WALLET REQUIRED" : "LIVE · BNB SMART CHAIN TESTNET"}
          </span>
        </div>
      </div>
    </section>
  );
}
