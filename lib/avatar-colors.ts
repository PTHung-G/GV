/**
 * Shared avatar accent swatches for user profiles.
 * Kept in `lib/` as domain data (user-selectable profile badges, not UI chrome tokens).
 */
export const AVATAR_SWATCHES = [
  { hex: '#3358f4', label: 'Xanh dương' },
  { hex: '#0f7b6c', label: 'Xanh ngọc' },
  { hex: '#d9730d', label: 'Cam đất' },
  { hex: '#6940a5', label: 'Tím than' },
  { hex: '#c14c8a', label: 'Hồng mận' },
  { hex: '#b03a2e', label: 'Đỏ son' },
  { hex: '#1f2937', label: 'Than chì' },
] as const;

export const ALLOWED_AVATAR_COLORS = new Set<string>(AVATAR_SWATCHES.map((s) => s.hex));
