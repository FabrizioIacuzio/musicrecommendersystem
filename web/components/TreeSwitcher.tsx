"use client";

// Tab bar of saved trees. The active tree is highlighted; "Plant a new tree"
// keeps the current one in memory and starts a fresh seed. Trees persist for
// the session so the user can develop several in parallel and compare them.

export function TreeSwitcher({
  trees,
  activeId,
  likeCountFor,
  onSelect,
  onNew,
}: {
  trees: { id: string; name: string }[];
  activeId: string;
  likeCountFor: (id: string) => number;
  onSelect: (id: string) => void;
  onNew: () => void;
}) {
  if (trees.length === 0) return null;

  return (
    <div className="absolute bottom-3 left-3 right-3 z-10 flex min-w-0 items-center gap-1.5 rounded-2xl border border-white/10 bg-white/[0.05] p-1.5 backdrop-blur-md md:left-1/2 md:right-auto md:top-5 md:bottom-auto md:max-w-[60%] md:-translate-x-1/2">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto thin-scroll">
        {trees.map((t) => {
          const active = t.id === activeId;
          const likes = likeCountFor(t.id);
          return (
            <button
              key={t.id}
              onClick={() => onSelect(t.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-white/90 text-black"
                  : "text-white/70 hover:bg-white/10 hover:text-white"
              }`}
              title={`${t.name} — ${likes} liked`}
            >
              <span aria-hidden>🌳</span>
              <span className="max-w-24 truncate">{t.name}</span>
              {likes > 0 && (
                <span
                  className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                    active ? "bg-black/15 text-black" : "bg-white/15 text-white/80"
                  }`}
                >
                  {likes}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <button
        onClick={onNew}
        title="Plant a new tree (keeps this one)"
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-white/10 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        +
      </button>
    </div>
  );
}
