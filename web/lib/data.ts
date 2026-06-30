// Client-side data layer. Fetches the precomputed JSON artifacts from
// /public/data and caches them in module scope. The app is fully static:
// no server code runs at request time, so it stays online with zero cold start.

import type {
  Artist,
  Genre,
  Meta,
  MethodInfo,
  RecommenderMethod,
  TagTreeNode,
} from "./types";

type Catalog = Record<string, Artist>;
type TagTree = Record<string, TagTreeNode>;
type ArtistsByTag = Record<string, number[]>;
type Related = Record<string, number[]>;

let metaCache: Meta | null = null;
let genresCache: Genre[] | null = null;
let popularCache: number[] | null = null;
let tagTreeCache: TagTree | null = null;
let catalogCache: Catalog | null = null;
let artistsByTagCache: ArtistsByTag | null = null;
let relatedCache: Related | null = null;
let collaborativeRelatedCache: Related | null = null;
let matrixRelatedCache: Related | null = null;
let methodsCache: MethodInfo[] | null = null;

async function getJSON<T>(file: string): Promise<T> {
  const res = await fetch(`/data/${file}`, { cache: "force-cache" });
  if (!res.ok) throw new Error(`Failed to load /data/${file}: ${res.status}`);
  return (await res.json()) as T;
}

// Small artifacts loaded eagerly for the first paint.
export async function loadCore(): Promise<{
  meta: Meta;
  genres: Genre[];
  popular: number[];
}> {
  if (!metaCache) metaCache = await getJSON<Meta>("meta.json");
  if (!genresCache) genresCache = await getJSON<Genre[]>("genres.json");
  if (!popularCache) popularCache = await getJSON<number[]>("popular.json");
  return { meta: metaCache, genres: genresCache, popular: popularCache };
}

// Larger artifacts loaded lazily on first expansion.
async function ensureExpansionData() {
  if (!tagTreeCache) tagTreeCache = await getJSON<TagTree>("tagTree.json");
  if (!catalogCache) catalogCache = await getJSON<Catalog>("artists.json");
  if (!artistsByTagCache)
    artistsByTagCache = await getJSON<ArtistsByTag>("artistsByTag.json");
  if (!relatedCache) relatedCache = await getJSON<Related>("related.json");
  if (!collaborativeRelatedCache)
    collaborativeRelatedCache = await getJSON<Related>(
      "collaborativeRelated.json"
    );
  if (!matrixRelatedCache)
    matrixRelatedCache = await getJSON<Related>("matrixRelated.json");
}

export async function loadMethods(): Promise<MethodInfo[]> {
  if (!methodsCache) methodsCache = await getJSON<MethodInfo[]>("methods.json");
  return methodsCache;
}

export function getArtist(id: number): Artist | undefined {
  return catalogCache?.[String(id)];
}

export function hydrate(ids: number[]): Artist[] {
  if (!catalogCache) return [];
  return ids
    .map((id) => catalogCache![String(id)])
    .filter((a): a is Artist => Boolean(a));
}

// Expand a genre into its sub-genre tags.
export async function expandGenre(
  genreTag: string
): Promise<{ children: { tag: string; label: string }[] }> {
  await ensureExpansionData();
  const node = tagTreeCache![genreTag];
  return { children: node ? node.children : [] };
}

// Expand a tag (genre or sub-genre) into its top artists.
export async function artistsForTag(tag: string): Promise<Artist[]> {
  await ensureExpansionData();
  return hydrate(artistsByTagCache![tag] ?? []);
}

function neighborsForMethod(method: RecommenderMethod): Related {
  if (method === "collaborative") return collaborativeRelatedCache ?? {};
  if (method === "matrix") return matrixRelatedCache ?? {};
  return relatedCache ?? {};
}

// Related artists for a given artist and method.
export async function relatedArtists(
  id: number,
  method: RecommenderMethod = "content"
): Promise<Artist[]> {
  await ensureExpansionData();
  return hydrate(neighborsForMethod(method)[String(id)] ?? []);
}

// Resolve a list of artist ids to full objects (loads catalog if needed).
export async function getArtistsByIds(ids: number[]): Promise<Artist[]> {
  await ensureExpansionData();
  return hydrate(ids);
}

// Non-personalised baseline used for the initial recommendation feed.
export async function popularArtists(n = 12): Promise<Artist[]> {
  await ensureExpansionData();
  if (!popularCache) await loadCore();
  return hydrate(popularCache!.slice(0, n));
}

// Build a personalised feed from the user's liked artists by aggregating the
// content-based neighbours of everything they liked (simple but real).
export async function recommendFromLikes(
  likedIds: number[],
  n = 12,
  method: RecommenderMethod = "content"
): Promise<Artist[]> {
  await ensureExpansionData();
  if (likedIds.length === 0) return popularArtists(n);
  const liked = new Set(likedIds);
  const score = new Map<number, number>();
  const relatedForMethod = neighborsForMethod(method);
  likedIds.forEach((id) => {
    (relatedForMethod[String(id)] ?? []).forEach((nid, rank) => {
      if (liked.has(nid)) return;
      // earlier neighbours weigh more
      score.set(nid, (score.get(nid) ?? 0) + 1 / (rank + 1));
    });
  });
  if (score.size === 0) return popularArtists(n);
  const ranked = [...score.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([id]) => id);
  return hydrate(ranked);
}
