import { useEffect, useMemo, useState } from "react";
import Lenis from "lenis";
import { useAccount, useConnect } from "wagmi";
import { Header } from "./components/Header";
import { Hero } from "./components/Hero";
import { Narrative } from "./components/Narrative";
import { TradingDesk } from "./components/TradingDesk";
import { MevSpy } from "./components/MevSpy";
import { BlindOtc } from "./components/BlindOtc";
import { LiveDesk } from "./components/LiveDesk";
import { createSandbox } from "./lib/sandbox";

export default function App() {
  const engine = useMemo(() => createSandbox(), []);
  const [version, setVersion] = useState(0);
  const [pulseKey, setPulseKey] = useState(0);
  const [mode, setMode] = useState<"sandbox" | "live">("sandbox");
  const [spy, setSpy] = useState(true);
  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const snap = engine.snapshot();

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, []);

  const refresh = () => setVersion((v) => v + 1);
  const pulse = () => setPulseKey((v) => v + 1);

  return (
    <div className="relative min-h-screen">
      <div className="grain" />
      <Header
        mode={mode}
        onMode={setMode}
        walletLabel={isConnected && address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Connect wallet"}
        onConnect={() => {
          const c = connectors[0];
          if (c) connect({ connector: c });
        }}
      />
      <Hero pulseKey={pulseKey} mode={mode} />
      <Narrative />
      {mode === "sandbox" ? (
        <TradingDesk engine={engine} version={version} onChange={refresh} onPulse={pulse} />
      ) : (
        <LiveDesk />
      )}
      <MevSpy events={snap.spy} enabled={spy} onToggle={() => setSpy((v) => !v)} />
      <BlindOtc engine={engine} version={version} onChange={refresh} onPulse={pulse} />
      <footer className="relative z-10 mx-auto max-w-7xl px-5 py-16 text-sm text-[#9a9aa3] md:px-8">
        <div className="glass rounded-[28px] p-6">
          <div className="font-display text-2xl text-white">Confidentiality model</div>
          <p className="mt-3 max-w-3xl leading-7">
            Order price, size, side, vault balances, fill size, and OTC walk-away prices remain FHE handles.
            Traders decrypt only their own values after an explicit EIP-712 permit. Public ERC-20 deposits and
            finalized withdrawals reveal the cash-in/cash-out amount; matching itself does not. Nobody — not
            the matcher, not a mempool bot, not Obsidian — can read the book.
          </p>
        </div>
      </footer>
    </div>
  );
}
