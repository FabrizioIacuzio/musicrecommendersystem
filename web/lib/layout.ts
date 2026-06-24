// Radial "growth" layout. When a node is expanded, its children are placed on
// an arc that fans outward in the direction away from the parent, giving the
// tree an organic, branch-like growth as the user explores.

export type Placed = { x: number; y: number; angle: number };

// Distance from a parent to its children, by depth of the parent.
// Deeper levels push further out and fan wider so the wider artist cards
// do not overlap each other.
const RADIUS: Record<number, number> = {
  0: 340, // root -> genres
  1: 300, // genre -> sub-genres
  2: 430, // sub-genre -> artists (cards are wide)
  3: 340, // artist -> related
};

const SPREAD: Record<number, number> = {
  0: Math.PI * 2, // genres ring the root fully
  1: Math.PI * 0.95,
  2: Math.PI * 1.15,
  3: Math.PI * 1.0,
};

export function placeChildren(
  parent: Placed,
  parentDepth: number,
  count: number
): Placed[] {
  const radius = RADIUS[parentDepth] ?? 180;
  const spread = SPREAD[parentDepth] ?? Math.PI * 0.8;

  // The root fans children all the way around; deeper nodes fan outward,
  // centred on the parent's own outward angle.
  const center = parentDepth === 0 ? -Math.PI / 2 : parent.angle;
  const start = center - spread / 2;
  const step = count > 1 ? spread / (count - 1) : 0;

  return Array.from({ length: count }, (_, i) => {
    const angle = count === 1 ? center : start + step * i;
    return {
      x: parent.x + Math.cos(angle) * radius,
      y: parent.y + Math.sin(angle) * radius,
      angle,
    };
  });
}

// Distinct hue per genre so each sub-tree carries its parent's colour.
const GENRE_HUE: Record<string, number> = {
  rock: 0,
  alternative: 28,
  pop: 330,
  indie: 52,
  electronic: 190,
  dance: 290,
  metal: 220,
  folk: 95,
  ambient: 160,
  punk: 12,
  "hip-hop": 265,
  rnb: 310,
};

let fallbackHue = 0;
const dynamicHues: Record<string, number> = {};

export function hueForGenre(genreTag: string): number {
  if (GENRE_HUE[genreTag] != null) return GENRE_HUE[genreTag];
  if (dynamicHues[genreTag] == null) {
    fallbackHue = (fallbackHue + 67) % 360;
    dynamicHues[genreTag] = fallbackHue;
  }
  return dynamicHues[genreTag];
}

export function genreColor(hue: number, light = 62, sat = 70): string {
  return `hsl(${hue} ${sat}% ${light}%)`;
}

// Initials for the generated artist avatars (the 2011 image URLs are dead).
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
