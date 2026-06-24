// Global radial tree layout. Instead of placing each branch relative only to
// its own parent (which lets sibling subtrees collide), we recompute the whole
// tree on every expansion: each subtree gets a disjoint angular wedge sized by
// how many leaves it contains, so branches can never cross into each other.
// A final collision-relaxation pass nudges apart the wide artist cards.

import type { NodeKind } from "./types";

export type Placed = { x: number; y: number; angle: number };

// A minimal description of the tree, built from the canvas state.
export type LayoutNode = {
  id: string;
  parent: string | null;
  children: string[];
  kind: NodeKind;
  depth: number;
};

// Distance of each depth ring from the centre. Deeper rings are further out so
// the available arc length per node grows with depth.
const DEPTH_RADIUS = [0, 380, 760, 1180, 1560, 1920];
function radiusForDepth(d: number): number {
  if (d < DEPTH_RADIUS.length) return DEPTH_RADIUS[d];
  return DEPTH_RADIUS[DEPTH_RADIUS.length - 1] + (d - DEPTH_RADIUS.length + 1) * 340;
}

// Approximate collision radius per node kind. Artist cards are wide, so they
// get a generous radius to keep them clear of one another.
const COLLISION_R: Record<NodeKind, number> = {
  root: 56,
  genre: 62,
  tag: 50,
  artist: 104,
};
const COLLISION_PAD = 18;

// Compute clean radial positions: every subtree occupies a disjoint wedge whose
// width is proportional to its leaf count.
export function computeRadialPositions(
  nodes: Map<string, LayoutNode>,
  rootId = "root"
): Map<string, Placed> {
  const leaves = new Map<string, number>();
  const countLeaves = (id: string): number => {
    const n = nodes.get(id);
    if (!n) return 1;
    if (n.children.length === 0) {
      leaves.set(id, 1);
      return 1;
    }
    let sum = 0;
    for (const c of n.children) sum += countLeaves(c);
    leaves.set(id, sum);
    return sum;
  };
  countLeaves(rootId);

  const pos = new Map<string, Placed>();
  pos.set(rootId, { x: 0, y: 0, angle: -Math.PI / 2 });

  const assign = (id: string, a0: number, a1: number) => {
    const n = nodes.get(id);
    if (!n) return;
    const mid = (a0 + a1) / 2;
    if (id !== rootId) {
      const r = radiusForDepth(n.depth);
      pos.set(id, { x: Math.cos(mid) * r, y: Math.sin(mid) * r, angle: mid });
    }
    const total = leaves.get(id) || 1;
    let cursor = a0;
    for (const c of n.children) {
      const frac = (leaves.get(c) || 1) / total;
      const span = (a1 - a0) * frac;
      assign(c, cursor, cursor + span);
      cursor += span;
    }
  };
  // Start at the top of the circle and sweep the full ring.
  assign(rootId, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);
  return pos;
}

// Push apart any nodes whose bounding circles overlap. The root stays pinned.
export function resolveCollisions(
  pos: Map<string, Placed>,
  kinds: Map<string, NodeKind>,
  rootId = "root",
  iterations = 120
): void {
  const ids = [...pos.keys()];
  for (let it = 0; it < iterations; it++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const A = pos.get(ids[i])!;
        const B = pos.get(ids[j])!;
        const ra = COLLISION_R[kinds.get(ids[i]) ?? "tag"];
        const rb = COLLISION_R[kinds.get(ids[j]) ?? "tag"];
        const dx = B.x - A.x;
        const dy = B.y - A.y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const min = ra + rb + COLLISION_PAD;
        if (dist < min) {
          const push = (min - dist) / 2;
          const ux = dx / dist;
          const uy = dy / dist;
          if (ids[i] !== rootId) {
            A.x -= ux * push;
            A.y -= uy * push;
          }
          if (ids[j] !== rootId) {
            B.x += ux * push;
            B.y += uy * push;
          }
          moved = true;
        }
      }
    }
    if (!moved) break;
  }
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
