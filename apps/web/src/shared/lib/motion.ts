/** Shared GPU-friendly spring and easing curves for silky, 60fps micro-interactions. */
export const SOFT_EASE = [0.22, 1, 0.36, 1] as const;

export const CINEMATIC_EASE = [0.16, 1, 0.3, 1] as const;

/** Crisp tactile spring for compact indicators (folder tabs, pills, checkmarks). */
export const UI_SPRING = {
  type: 'spring' as const,
  stiffness: 440,
  damping: 36,
  mass: 0.78,
};

export const FOLDER_TAB_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 34,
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

/** Smooth non-overshooting view transition for large tab/panel content (no jitter or subpixel blur). */
export const VIEW_TRANSITION = {
  duration: 0.2,
  ease: SOFT_EASE,
};

export const DIALOG_TRANSITION = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.72,
};
