import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/** What the user chose. "system" follows the phone/computer setting and changes with it. */
export type ThemeChoice = "system" | "light" | "dark";
export type ThemeName = "light" | "dark";
const KEY = "sentra.theme";

interface ThemeCtx { choice: ThemeChoice; theme: ThemeName; setChoice: (c: ThemeChoice) => void }
const Ctx = createContext<ThemeCtx>({ choice: "system", theme: "light", setChoice: () => {} });

const media = () => window.matchMedia?.("(prefers-color-scheme: dark)");

function savedChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch { /* storage blocked */ }
  return "system";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ThemeChoice>(savedChoice);
  const [systemDark, setSystemDark] = useState(() => !!media()?.matches);

  useEffect(() => {
    const m = media();
    if (!m) return;
    const on = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const theme: ThemeName = choice === "system" ? (systemDark ? "dark" : "light") : choice;
  // Set during render (idempotent) so useTokens() reads the new colours in the same render.
  document.documentElement.dataset.theme = theme;

  useEffect(() => { try { localStorage.setItem(KEY, choice); } catch { /* ignore */ } }, [choice]);

  const value = useMemo(() => ({ choice, theme, setChoice }), [choice, theme]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);

/** Resolved token values for libraries that need real colours (charts, map). Re-read on theme change. */
export function useTokens() {
  const { theme } = useTheme();
  return useMemo(() => {
    const css = getComputedStyle(document.documentElement);
    const v = (name: string) => css.getPropertyValue(name).trim();
    return {
      theme,
      text: v("--text"), muted: v("--muted"), faint: v("--faint"), grid: v("--grid-line"), track: v("--track"),
      accent: v("--accent"), accentStrong: v("--accent-strong"), surface: v("--surface-strong"), border: v("--border"),
      ok: v("--ok"), warn: v("--warn"), bad: v("--bad"), info: v("--info"), late: v("--late"),
    };
  }, [theme]);
}

export type Tokens = ReturnType<typeof useTokens>;
