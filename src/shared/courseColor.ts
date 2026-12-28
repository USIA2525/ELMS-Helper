/**
 * Deterministic accessible accent colors for course tags.
 */
const COURSE_PALETTE = [
  '#0e7490', // cyan-teal
  '#2563eb', // blue
  '#7c3aed', // violet
  '#be185d', // pink-rose
  '#c2410c', // orange
  '#0f766e', // teal
  '#4f46e5', // indigo
  '#15803d', // green
];

export function getCourseColor(courseName: string): string {
  const name = courseName.trim();
  if (!name) return COURSE_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return COURSE_PALETTE[hash % COURSE_PALETTE.length];
}
