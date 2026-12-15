/**
 * Centralized Snappy-Organic animation presets (`motion/react` `domMax`).
 * Controls stay crisp (~180–240ms spring) without sloppy bounce, while
 * ambient botanical layers breathe smoothly via GPU transforms.
 */
export const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

export const UI_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.75,
};

export const DRAWER_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 36,
  mass: 0.85,
};

export const VIEW_TRANSITION = {
  duration: 0.2,
  ease: SOFT_EASE,
};

export const DIALOG_TRANSITION = {
  duration: 0.18,
  ease: SOFT_EASE,
};
