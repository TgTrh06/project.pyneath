/** Shared easing and timing in seconds. */
export const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

export const UI_SPRING = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.75,
};

export const DRAWER_TRANSITION = {
  duration: 0.2,
  ease: SOFT_EASE,
};

export const OVERLAY_TRANSITION = {
  duration: 0.16,
  ease: SOFT_EASE,
};

export const VIEW_TRANSITION = {
  duration: 0.2,
  ease: SOFT_EASE,
};

export const DIALOG_TRANSITION = {
  duration: 0.18,
  ease: SOFT_EASE,
};
