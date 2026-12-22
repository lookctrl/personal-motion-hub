import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { prefersReducedMotion } from "./motion";
import { turnThemeWithBand, type GlassTheme } from "./themeBand";

export type ThemeMode = "light" | "dark" | "system";

type ThemeContextValue = {
  mode: ThemeMode;
  resolved: GlassTheme;
  switching: boolean;
  setMode: (mode: ThemeMode, control?: HTMLElement) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const STORAGE_KEY = "pmh-theme-mode";
const SWEEP_FREEZE_ATTR = "data-theme-sweep";

function systemPrefersDark(): boolean {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function applyResolvedTheme(next: GlassTheme): void {
  const root = document.documentElement;
  root.dataset.theme = next;
  root.style.colorScheme = next;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", next === "dark" ? "#0c0d0f" : "#f3f4f6");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
  });
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  const [switching, setSwitching] = useState(false);
  const resolvedRef = useRef<GlassTheme | null>(null);
  const modeRef = useRef(mode);
  const systemDarkRef = useRef(systemDark);
  const commitIdRef = useRef(0);
  const freezeTokenRef = useRef(0);
  const switchingRef = useRef(false);
  const switchWatchdogRef = useRef<number | null>(null);
  modeRef.current = mode;
  systemDarkRef.current = systemDark;

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  useEffect(() => () => {
    if (switchWatchdogRef.current !== null) window.clearTimeout(switchWatchdogRef.current);
  }, []);

  const resolved: GlassTheme = mode === "system" ? (systemDark ? "dark" : "light") : mode;

  useLayoutEffect(() => {
    if (resolvedRef.current === resolved) return;
    resolvedRef.current = resolved;
    applyResolvedTheme(resolved);
  }, [resolved]);

  const releaseSweepFreeze = useCallback((token: number) => {
    const root = document.documentElement;
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        if (freezeTokenRef.current === token) root.removeAttribute(SWEEP_FREEZE_ATTR);
      });
    });
  }, []);

  const setMode = useCallback((next: ThemeMode, control?: HTMLElement) => {
    // One theme sweep at a time: clicks while the last turn is still playing are ignored.
    if (switchingRef.current) return;
    const nextResolved: GlassTheme = next === "system"
      ? (systemDarkRef.current ? "dark" : "light")
      : next;
    const currentResolved: GlassTheme = resolvedRef.current
      ?? (modeRef.current === "system" ? (systemDarkRef.current ? "dark" : "light") : modeRef.current);
    const requestId = ++commitIdRef.current;

    if (nextResolved === currentResolved) {
      localStorage.setItem(STORAGE_KEY, next);
      flushSync(() => setModeState(next));
      return;
    }

    const commit = (freezeForSweep: boolean) => {
      if (requestId !== commitIdRef.current) return;
      const root = document.documentElement;
      const freezeToken = ++freezeTokenRef.current;
      localStorage.setItem(STORAGE_KEY, next);
      if (freezeForSweep) root.setAttribute(SWEEP_FREEZE_ATTR, "");
      try {
        flushSync(() => {
          setModeState(next);
          resolvedRef.current = nextResolved;
          applyResolvedTheme(nextResolved);
        });
      } finally {
        if (freezeForSweep) releaseSweepFreeze(freezeToken);
      }
    };

    if (!control || prefersReducedMotion() || document.hidden) {
      commit(false);
      return;
    }

    switchingRef.current = true;
    setSwitching(true);
    let unlocked = false;
    const unlock = () => {
      if (unlocked) return;
      unlocked = true;
      if (switchWatchdogRef.current !== null) {
        window.clearTimeout(switchWatchdogRef.current);
        switchWatchdogRef.current = null;
      }
      switchingRef.current = false;
      setSwitching(false);
    };
    // Safety net: an unexpected engine failure must never leave the switch permanently disabled.
    switchWatchdogRef.current = window.setTimeout(unlock, 8000);
    turnThemeWithBand(nextResolved, control, () => commit(true), unlock);
  }, [releaseSweepFreeze]);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolved, switching, setMode }),
    [mode, resolved, switching, setMode],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside ThemeProvider");
  return ctx;
}
