import { Moon, Sun } from "lucide-react";
import { usePanelTheme } from "@/hooks/usePanelTheme";

export function ThemeToggle({ className = "" }: { className?: string }) {
  const { isDark, toggleTheme } = usePanelTheme();
  const label = isDark ? "Ativar tema institucional" : "Ativar modo escuro";
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`panel-theme-toggle inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.035] px-2 py-1.5 text-white/65 transition-colors hover:bg-white/[0.08] ${className}`}
    >
      <Sun className="theme-sun h-4 w-4" aria-hidden="true" />
      <Moon className="theme-moon h-4 w-4" aria-hidden="true" />
    </button>
  );
}
