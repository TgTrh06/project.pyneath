/** Shared spring and easing curves for tactile, professional micro-interactions. */
export const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

export const UI_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 30,
  mass: 0.72,
};

export const DRAWER_TRANSITION = {
  duration: 0.22,
  ease: SOFT_EASE,
};

export const OVERLAY_TRANSITION = {
  duration: 0.16,
  ease: SOFT_EASE,
};

export const VIEW_TRANSITION = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 32,
  mass: 0.75,
};

export const DIALOG_TRANSITION = {
  type: 'spring' as const,
  stiffness: 480,
  damping: 30,
  mass: 0.68,
};
