import { prefersReducedMotion } from "./motion";

export type GlassTheme = "light" | "dark";

type ThemeBandModule = {
  turnGlassTheme: (
    next: GlassTheme,
    control: HTMLElement | undefined,
    change: () => void,
    done?: () => void,
  ) => void;
  warmThemeSweep: () => void;
};

const THEME_BAND_URL = "/vendor/liquid-glass-theme-band/theme-turn.mjs";
let modulePromise: Promise<ThemeBandModule> | null = null;

export function loadThemeBand(): Promise<ThemeBandModule> {
  if (!modulePromise) {
    modulePromise = import(/* @vite-ignore */ THEME_BAND_URL)
      .then((loaded: unknown) => {
        const candidate = loaded as Partial<ThemeBandModule>;
        if (
          typeof candidate.turnGlassTheme !== "function" ||
          typeof candidate.warmThemeSweep !== "function"
        ) {
          throw new Error("Invalid liquid-glass theme band module");
        }
        return candidate as ThemeBandModule;
      })
      .catch((error: unknown) => {
        modulePromise = null;
        throw error;
      });
  }
  return modulePromise;
}

export function warmThemeBand(): void {
  if (prefersReducedMotion()) return;
  void loadThemeBand()
    .then((module) => module.warmThemeSweep())
    .catch(() => undefined);
}

export function turnThemeWithBand(
  next: GlassTheme,
  control: HTMLElement | undefined,
  change: () => void,
  onSettled?: () => void,
): void {
  let settled = false;
  const settle = () => {
    if (settled) return;
    settled = true;
    onSettled?.();
  };
  if (!control || prefersReducedMotion() || document.hidden) {
    change();
    settle();
    return;
  }

  let committed = false;
  const commitOnce = () => {
    if (committed) return;
    committed = true;
    change();
  };

  void loadThemeBand().then((module) => {
    try {
      module.turnGlassTheme(next, control, commitOnce, settle);
    } catch {
      commitOnce();
      settle();
    }
  }, () => {
    commitOnce();
    settle();
  });
}
