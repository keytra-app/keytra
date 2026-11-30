/** Monogram palette presets. Client-safe: no server imports. */
export const AVATAR_COLORS = ["zinc", "blue", "emerald", "amber", "rose", "violet"] as const;
export type AvatarColor = (typeof AVATAR_COLORS)[number];
