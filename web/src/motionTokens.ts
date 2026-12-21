export const MOTION_PRESET = "linear" as const;

export const MOTION_TOKENS = {
  preset: MOTION_PRESET,
  spring: { stiffness: 360, damping: 23, mass: 0.9 },
  microSpring: { stiffness: 440, damping: 20, mass: 0.85 },
  // motion-kit.js hover-pill derives its glide spring from preset.spring + 80 / + 4.
  hoverSpring: { stiffness: 440, damping: 27 },
  staggerMs: 26,
  travelY: 22,
} as const;
