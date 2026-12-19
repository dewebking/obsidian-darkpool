import { useRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  tone?: "violet" | "ghost" | "emerald";
};

export function MagneticButton({ children, tone = "violet", className = "", ...props }: Props) {
  const ref = useRef<HTMLButtonElement>(null);

  return (
    <button
      ref={ref}
      className={`magnetic items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium tracking-wide disabled:opacity-40 ${
        className.includes("hidden") ? "" : "inline-flex"
      } ${
        tone === "violet"
          ? "bg-[#7C5CFF] text-white shadow-[0_0_40px_rgba(124,92,255,0.28)]"
          : tone === "emerald"
            ? "bg-[#10B981] text-[#04110c]"
            : "border border-white/12 bg-white/4 text-[#F4F4F6] hover:bg-white/8"
      } ${className}`}
      onMouseMove={(e) => {
        const el = ref.current;
        if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        el.style.transform = `translate(${x * 0.18}px, ${y * 0.22}px)`;
      }}
      onMouseLeave={() => {
        if (ref.current) ref.current.style.transform = "translate(0,0)";
      }}
      {...props}
    >
      {children}
    </button>
  );
}
