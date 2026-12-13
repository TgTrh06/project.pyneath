export const productEventNames = [
    "seed_created",
    "seed_resumed",
    "solo_session_started",
    "session_checked_out",
    "assistance_requested",
    "assistance_fallback",
    "assistance_result",
    "assistance_viewed",
    "assistance_selected",
    "assistance_edited",
    "assistance_discarded"
] as const;

export type ProductEventName = (typeof productEventNames)[number];
