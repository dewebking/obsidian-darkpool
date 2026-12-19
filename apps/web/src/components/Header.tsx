import { MagneticButton } from "./MagneticButton";

type Props = {
  mode: "sandbox" | "live";
  onMode: (mode: "sandbox" | "live") => void;
  walletLabel: string;
  onConnect: () => void;
};

export function Header({ mode, onMode, walletLabel, onConnect }: Props) {
  return (
    <header className="fixed inset-x-0 top-0 z-30 px-3 py-3 md:px-8 md:py-4">
      <div className="glass mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-full px-3 py-2 md:px-5 md:py-2.5">
        <a href="#top" className="flex min-w-0 items-center gap-2 md:gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/15 bg-black/40">
            <span className="h-2.5 w-2.5 rounded-full bg-[#7C5CFF] shadow-[0_0_16px_#7C5CFF]" />
          </span>
          <span className="font-display text-sm tracking-[0.14em] sm:text-base md:text-lg md:tracking-[0.18em]">
            OBSIDIAN
          </span>
        </a>
        <nav className="hidden items-center gap-6 text-sm text-[#9a9aa3] md:flex">
          <a href="#thesis" className="hover:text-white">
            Thesis
          </a>
          <a href="#desk" className="hover:text-white">
            Desk
          </a>
          <a href="#spy" className="hover:text-white">
            MEV Spy
          </a>
          <a href="#otc" className="hover:text-white">
            Blind OTC
          </a>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <div className="flex rounded-full border border-white/10 p-1">
            <button
              className={`rounded-full px-2.5 py-1 text-[11px] md:px-3 md:text-xs ${mode === "sandbox" ? "bg-white text-black" : "text-[#9a9aa3]"}`}
              onClick={() => onMode("sandbox")}
              data-testid="mode-sandbox"
            >
              Sandbox
            </button>
            <button
              className={`rounded-full px-2.5 py-1 text-[11px] md:px-3 md:text-xs ${mode === "live" ? "bg-[#7C5CFF] text-white" : "text-[#9a9aa3]"}`}
              onClick={() => onMode("live")}
              data-testid="mode-live"
            >
              Live
            </button>
          </div>
          <MagneticButton
            tone="ghost"
            onClick={onConnect}
            data-testid="connect-wallet"
            className="hidden px-4 py-2 text-xs sm:inline-flex"
          >
            {walletLabel}
          </MagneticButton>
        </div>
      </div>
    </header>
  );
}
