"use client";

import { useEffect, useState } from "react";
import { getArtistsByIds, loadMethods, recommendFromLikes } from "@/lib/data";
import { hueForGenre, genreColor, initials } from "@/lib/layout";
import type {
  Artist,
  Meta,
  MethodInfo,
  RecommenderMethod,
} from "@/lib/types";

function hueFor(a: Artist): number {
  return hueForGenre(a.tags[0] ?? "");
}

function Avatar({ a }: { a: Artist }) {
  const hue = hueFor(a);
  return (
    <span
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
      style={{
        background: `linear-gradient(135deg, ${genreColor(hue, 62)}, ${genreColor(
          hue,
          62,
          28
        )})`,
      }}
    >
      {initials(a.name)}
    </span>
  );
}

const METHOD_FALLBACK: MethodInfo[] = [
  {
    id: "content",
    label: "Content-based",
    shortLabel: "Tags",
    description: "Tag TF-IDF cosine similarity between artists.",
  },
  {
    id: "collaborative",
    label: "Collaborative item-kNN",
    shortLabel: "Collaborative",
    description: "Artists similar by shared listener behaviour.",
  },
  {
    id: "matrix",
    label: "Matrix factorisation SVD",
    shortLabel: "Matrix",
    description: "Artists close in a latent factor space.",
  },
];

export function Sidebar({
  meta,
  likedIds,
  onUnlike,
  onNewTree,
  open,
  onClose,
}: {
  meta: Meta | null;
  likedIds: number[];
  onUnlike: (id: number) => void;
  onNewTree: () => void;
  open: boolean;
  onClose: () => void;
}) {
  const [liked, setLiked] = useState<Artist[]>([]);
  const [recs, setRecs] = useState<Artist[]>([]);
  const [method, setMethod] = useState<RecommenderMethod>("content");
  const [methods, setMethods] = useState<MethodInfo[]>(METHOD_FALLBACK);

  useEffect(() => {
    let active = true;
    loadMethods()
      .then((m) => active && setMethods(m))
      .catch(() => active && setMethods(METHOD_FALLBACK));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    getArtistsByIds(likedIds).then((a) => active && setLiked(a));
    recommendFromLikes(likedIds, 10, method).then(
      (a) => active && setRecs(a)
    );
    return () => {
      active = false;
    };
  }, [likedIds, method]);

  const personalised = likedIds.length > 0;
  const activeMethod = methods.find((m) => m.id === method);

  return (
    <aside
      id="taste-profile-sidebar"
      className={`fixed inset-y-0 right-0 z-40 flex h-dvh min-h-0 w-full max-w-[430px] shrink-0 flex-col border-l border-white/10 bg-[#0b0b12]/95 shadow-[-24px_0_70px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-transform duration-300 md:static md:h-full md:w-[340px] md:max-w-none md:translate-x-0 md:shadow-none ${
        open ? "translate-x-0" : "translate-x-full"
      }`}
    >
      <div className="border-b border-white/10 px-4 py-3 md:px-5 md:py-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-white">
              Your taste profile
            </h2>
            <p className="mt-0.5 text-xs text-white/45">
              {likedIds.length === 0
                ? "Like artists in the tree to build your profile."
                : `${likedIds.length} liked ${
                    likedIds.length === 1 ? "artist" : "artists"
                  }`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/5 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white md:hidden"
            aria-label="Hide taste profile"
          >
            ×
          </button>
        </div>
        {liked.length > 0 && (
          // Cap the liked-artist chips so a long profile scrolls inside its own
          // box instead of growing and pushing "Recommended" off-screen.
          <div className="mt-3 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto thin-scroll pr-1">
            {liked.map((a) => (
              <button
                key={a.id}
                onClick={() => onUnlike(a.id)}
                className="group flex items-center gap-1 rounded-full border border-white/15 bg-white/5 py-1 pl-1 pr-2 text-xs text-white/85 transition-colors hover:border-white/30 hover:bg-white/10"
                title="Remove from profile"
              >
                <Avatar a={a} />
                <span className="max-w-[120px] truncate">{a.name}</span>
                <span className="text-white/40 group-hover:text-white/80">
                  ×
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto thin-scroll px-4 py-3 md:px-5 md:py-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Recommended</h3>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{
              background: personalised
                ? "rgba(120,200,140,0.15)"
                : "rgba(150,150,170,0.15)",
              color: personalised ? "#8fe0a6" : "#b8b8c8",
            }}
          >
            {personalised
              ? (activeMethod?.shortLabel ?? "content-based")
              : "non-personalised"}
          </span>
        </div>
        <p className="mb-3 text-[11px] leading-relaxed text-white/40">
          {personalised
            ? (activeMethod?.description ??
              "Ranked from neighbours of the artists you liked.")
            : "Most-played artists overall in the dataset — the popularity baseline shown before you pick anything."}
        </p>

        {personalised && methods.length > 0 && (
          <div
            aria-label="Recommendation method"
            className="mb-3 grid grid-cols-3 rounded-lg border border-white/10 bg-white/[0.03] p-1"
          >
            {/* method selector */}
            {methods.map((m) => {
              const selected = m.id === method;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.label}
                  onClick={() => setMethod(m.id)}
                  className={`min-w-0 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                    selected
                      ? "bg-white/15 text-white"
                      : "text-white/45 hover:bg-white/8 hover:text-white/80"
                  }`}
                >
                  <span className="block truncate">{m.shortLabel}</span>
                </button>
              );
            })}
          </div>
        )}

        <ul className="flex flex-col gap-1.5">
          {recs.map((a, i) => (
            <li
              key={a.id}
              className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] px-2.5 py-2"
            >
              <span className="w-4 text-right text-xs tabular-nums text-white/30">
                {i + 1}
              </span>
              <Avatar a={a} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-white">
                  {a.name}
                </span>
                <span className="block truncate text-[11px] capitalize text-white/40">
                  {a.tags.slice(0, 3).join(" · ")}
                </span>
              </span>
              <span className="shrink-0 text-[10px] tabular-nums text-white/30">
                {(a.plays / 1000).toFixed(0)}k
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-white/10 px-4 py-2 md:px-5 md:py-3">
        <button
          onClick={onNewTree}
          title="Saves this tree and starts a fresh one — switch between them up top"
          className="mb-3 w-full rounded-lg border border-white/15 bg-white/5 py-2 text-xs font-medium text-white/80 transition-colors hover:bg-white/10"
        >
          🌱 Plant a new tree
        </button>
        {meta && (
          <div className="space-y-0.5 text-[10px] leading-relaxed text-white/35">
            <p>
              <span className="text-white/55">Dataset:</span> {meta.dataset}
            </p>
            <p>
              <span className="text-white/55">Catalog:</span>{" "}
              {meta.stats.artistsInCatalog.toLocaleString()} artists ·{" "}
              {meta.stats.users.toLocaleString()} users ·{" "}
              {meta.stats.tagsTotal.toLocaleString()} tags
            </p>
            <p>
              <span className="text-white/55">Methods:</span> {meta.method}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}
