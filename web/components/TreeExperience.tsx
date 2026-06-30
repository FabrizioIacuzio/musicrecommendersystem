"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Sidebar } from "./Sidebar";
import { TreeSwitcher } from "./TreeSwitcher";
import {
  loadCore,
  expandGenre,
  artistsForTag,
  relatedArtists,
} from "@/lib/data";
import {
  computeRadialPositions,
  resolveCollisions,
  hueForGenre,
  type LayoutNode,
} from "@/lib/layout";
import type { Artist, Genre, Meta, NodeKind } from "@/lib/types";

// Structural info we keep per node so we can recompute the whole layout.
type MNode = {
  kind: NodeKind;
  depth: number;
  parent: string | null;
  children: string[];
  hue: number;
  tag?: string;
  artistId?: number;
  expanded: boolean;
};

// A full point-in-time capture of one tree, so inactive trees survive in memory.
type TreeSnapshot = {
  nodes: Node[];
  edges: Edge[];
  meta: [string, MNode][];
  likedIds: number[];
};

type Node = {
  id: string;
  type: "tree";
  position: { x: number; y: number };
  data: Record<string, unknown>;
};

type Edge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  animated?: boolean;
  style?: {
    stroke?: string;
    opacity?: number;
  };
};

type TreeNodeData = {
  kind: NodeKind;
  label: string;
  hue: number;
  depth: number;
  subtitle?: string;
  liked?: boolean;
  recommended?: boolean;
  expanded?: boolean;
  loading?: boolean;
  canExpand?: boolean;
};

const fallbackGenres: Genre[] = [
  { tag: "rock", label: "rock", artistCount: 1040 },
  { tag: "alternative", label: "alternative", artistCount: 864 },
  { tag: "pop", label: "pop", artistCount: 755 },
  { tag: "indie", label: "indie", artistCount: 639 },
  { tag: "electronic", label: "electronic", artistCount: 567 },
  { tag: "dance", label: "dance", artistCount: 455 },
  { tag: "metal", label: "metal", artistCount: 295 },
  { tag: "folk", label: "folk", artistCount: 233 },
  { tag: "ambient", label: "ambient", artistCount: 225 },
  { tag: "punk", label: "punk", artistCount: 223 },
  { tag: "hip-hop", label: "hip-hop", artistCount: 201 },
  { tag: "rnb", label: "rnb", artistCount: 190 },
];

type SeedState = {
  nodes: Node[];
  edges: Edge[];
  meta: Map<string, MNode>;
};

function computeTreePositions(meta: Map<string, MNode>) {
  const layoutNodes = new Map<string, LayoutNode>();
  const kinds = new Map<string, NodeKind>();
  meta.forEach((v, id) => {
    layoutNodes.set(id, {
      id,
      parent: v.parent,
      children: v.children,
      kind: v.kind,
      depth: v.depth,
    });
    kinds.set(id, v.kind);
  });

  const pos = computeRadialPositions(layoutNodes, "root");
  resolveCollisions(pos, kinds, "root");
  const root = pos.get("root");
  const dx = 720 - (root?.x ?? 0);
  const dy = 420 - (root?.y ?? 0);
  pos.forEach((p) => {
    p.x += dx;
    p.y += dy;
  });

  return pos;
}

function buildSeedState(genres: { tag: string; label: string }[]): SeedState {
  const meta = new Map<string, MNode>();
  meta.set("root", {
    kind: "root",
    depth: 0,
    parent: null,
    children: [],
    hue: 255,
    expanded: true,
  });

  const rootNode: Node = {
    id: "root",
    type: "tree",
    position: { x: 0, y: 0 },
    data: {
      kind: "root",
      label: "Your\nTaste",
      hue: 255,
      depth: 0,
    } as unknown as Record<string, unknown>,
  };

  const nodes: Node[] = [rootNode];
  const edges: Edge[] = [];
  const root = meta.get("root")!;

  genres.forEach((g) => {
    const id = `g:${g.tag}`;
    const hue = hueForGenre(g.tag);
    meta.set(id, {
      kind: "genre",
      depth: 1,
      parent: "root",
      children: [],
      hue,
      tag: g.tag,
      expanded: false,
    });
    root.children.push(id);
    nodes.push({
      id,
      type: "tree",
      position: { x: 0, y: 0 },
      data: {
        kind: "genre",
        label: g.label,
        hue,
        depth: 1,
        canExpand: true,
      } as unknown as Record<string, unknown>,
    });
    edges.push({
      id: `e:root->${id}`,
      source: "root",
      target: id,
      sourceHandle: "s",
      targetHandle: "t",
      animated: true,
      style: { stroke: `hsl(${hue} 70% 60%)`, opacity: 0.6 },
    });
  });

  const pos = computeTreePositions(meta);
  const positionedNodes = nodes.map((n) => {
    const p = pos.get(n.id);
    return p ? { ...n, position: { x: p.x, y: p.y } } : n;
  });

  return { nodes: positionedNodes, edges, meta };
}

const initialSeed = buildSeedState(fallbackGenres);

const cloneMeta = (entries: [string, MNode][]): Map<string, MNode> =>
  new Map(entries.map(([k, v]) => [k, { ...v, children: [...v.children] }]));

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function CanvasTreeNode({
  node,
  onClick,
}: {
  node: Node;
  onClick: (event: React.MouseEvent, node: Node) => void;
}) {
  const data = node.data as unknown as TreeNodeData;
  const color = `hsl(${data.hue} 70% 62%)`;
  const soft = `hsl(${data.hue} 30% 62%)`;
  const activate = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onClick(event, node);
  };

  if (data.kind === "root") {
    return (
      <button
        type="button"
        data-tree-control="true"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={activate}
        className="flex h-24 w-24 cursor-pointer items-center justify-center rounded-full text-center font-[family-name:var(--font-display)] text-sm font-semibold tracking-wide text-white"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, rgba(150,140,255,0.95), rgba(90,70,180,0.85) 55%, rgba(40,30,90,0.9))",
          boxShadow:
            "0 0 50px 6px rgba(120,100,240,0.55), inset 0 0 20px rgba(255,255,255,0.25)",
        }}
      >
        {data.label}
      </button>
    );
  }

  if (data.kind === "genre") {
    return (
      <button
        type="button"
        data-tree-control="true"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={activate}
        className="flex cursor-pointer items-center gap-2 rounded-full px-5 py-3 font-[family-name:var(--font-display)] text-base font-semibold capitalize text-white transition-transform hover:scale-105 active:scale-95"
        style={{
          background: `linear-gradient(135deg, ${color}, ${soft})`,
          boxShadow: `0 0 26px -2px ${color}, inset 0 0 14px rgba(255,255,255,0.12)`,
          border: `1px solid ${color}`,
        }}
      >
        {data.label}
      </button>
    );
  }

  if (data.kind === "tag") {
    return (
      <button
        type="button"
        data-tree-control="true"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onClick={activate}
        className="flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium capitalize text-white/90 backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
        style={{
          background: `hsl(${data.hue} 16% 55%)`,
          borderColor: color,
          boxShadow: `0 0 16px -4px ${color}`,
        }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
        {data.label}
      </button>
    );
  }

  const ring = data.liked
    ? color
    : data.recommended
      ? `hsl(${data.hue} 50% 70%)`
      : "rgba(255,255,255,0.12)";

  return (
    <button
      type="button"
      data-tree-control="true"
      onMouseDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      onClick={activate}
      className="relative flex w-44 cursor-pointer items-center gap-3 rounded-2xl border bg-white/[0.04] px-3 py-2.5 text-left backdrop-blur-md transition-transform hover:scale-[1.04] active:scale-95"
      style={{
        borderColor: ring,
        boxShadow: data.liked
          ? `0 0 22px -4px ${color}`
          : data.recommended
            ? `0 0 18px -6px hsl(${data.hue} 55% 70%)`
            : "0 6px 18px -10px rgba(0,0,0,0.8)",
      }}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
        style={{ background: `linear-gradient(135deg, ${color}, ${soft})` }}
      >
        {data.label
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-white">
          {data.label}
        </span>
        {data.subtitle && (
          <span className="block truncate text-[11px] text-white/45">
            {data.subtitle}
          </span>
        )}
      </span>
    </button>
  );
}

function TreeCanvasLayer({
  nodes,
  edges,
  onNodeClick,
}: {
  nodes: Node[];
  edges: Edge[];
  onNodeClick: (event: React.MouseEvent, node: Node) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 1100, height: 700 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () =>
      setSize({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const view = useMemo(() => {
    if (nodes.length === 0 || size.width === 0 || size.height === 0) return null;
    const xs = nodes.map((node) => node.position.x);
    const ys = nodes.map((node) => node.position.y);
    const minX = Math.min(...xs) - 130;
    const maxX = Math.max(...xs) + 130;
    const minY = Math.min(...ys) - 110;
    const maxY = Math.max(...ys) + 110;
    const graphWidth = Math.max(1, maxX - minX);
    const graphHeight = Math.max(1, maxY - minY);
    const reservedTop = size.width >= 768 ? 132 : 78;
    const reservedBottom = size.width >= 768 ? 78 : 96;
    const availableWidth = Math.max(240, size.width - 72);
    const availableHeight = Math.max(220, size.height - reservedTop - reservedBottom);
    const scale = clamp(
      Math.min(availableWidth / graphWidth, availableHeight / graphHeight),
      0.18,
      1
    );
    const offsetX = (size.width - graphWidth * scale) / 2;
    const offsetY =
      reservedTop + Math.max(0, (availableHeight - graphHeight * scale) / 2);

    const base = {
      scale,
      toScreen: (position: { x: number; y: number }) => ({
        x: offsetX + (position.x - minX) * scale,
        y: offsetY + (position.y - minY) * scale,
      }),
    };
    return {
      scale: base.scale * zoom,
      toScreen: (position: { x: number; y: number }) => {
        const point = base.toScreen(position);
        const centerX = size.width / 2;
        const centerY = size.height / 2;
        return {
          x: centerX + (point.x - centerX) * zoom + pan.x,
          y: centerY + (point.y - centerY) * zoom + pan.y,
        };
      },
    };
  }, [nodes, pan, size, zoom]);

  const nodeById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes]
  );

  const zoomBy = useCallback((factor: number) => {
    setZoom((value) => clamp(value * factor, 0.45, 2.4));
  }, []);

  const resetView = useCallback(() => {
    setPan({ x: 0, y: 0 });
    setZoom(1);
  }, []);

  useEffect(() => {
    const handleMouseMove = (event: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      event.preventDefault();
      setPan({
        x: drag.panX + event.clientX - drag.startX,
        y: drag.panY + event.clientY - drag.startY,
      });
    };

    const stopDragging = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", stopDragging);
    window.addEventListener("mouseleave", stopDragging);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", stopDragging);
      window.removeEventListener("mouseleave", stopDragging);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`tree-map-layer absolute inset-0 z-[8] touch-none ${isDragging ? "is-panning cursor-grabbing" : "cursor-grab"}`}
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        if ((event.target as HTMLElement).closest("[data-tree-control]")) return;
        event.preventDefault();
        dragRef.current = {
          startX: event.clientX,
          startY: event.clientY,
          panX: pan.x,
          panY: pan.y,
        };
        setIsDragging(true);
      }}
      onTouchStart={(event) => {
        if ((event.target as HTMLElement).closest("[data-tree-control]")) return;
        const touch = event.touches[0];
        if (!touch) return;
        dragRef.current = {
          startX: touch.clientX,
          startY: touch.clientY,
          panX: pan.x,
          panY: pan.y,
        };
        setIsDragging(true);
      }}
      onTouchMove={(event) => {
        const drag = dragRef.current;
        const touch = event.touches[0];
        if (!drag || !touch) return;
        event.preventDefault();
        setPan({
          x: drag.panX + touch.clientX - drag.startX,
          y: drag.panY + touch.clientY - drag.startY,
        });
      }}
      onTouchEnd={() => {
        if (dragRef.current) {
          dragRef.current = null;
          setIsDragging(false);
        }
      }}
      onTouchCancel={() => {
        dragRef.current = null;
        setIsDragging(false);
      }}
      onWheel={(event) => {
        event.preventDefault();
        zoomBy(event.deltaY < 0 ? 1.08 : 0.92);
      }}
    >
      {view && (
        <>
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            {edges.map((edge) => {
              const source = nodeById.get(edge.source);
              const target = nodeById.get(edge.target);
              if (!source || !target) return null;
              const a = view.toScreen(source.position);
              const b = view.toScreen(target.position);
              return (
                <line
                  key={edge.id}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={(edge.style?.stroke as string) ?? "rgba(255,255,255,0.28)"}
                  strokeOpacity="0.55"
                  strokeWidth={Math.max(1, 2 * view.scale)}
                />
              );
            })}
          </svg>

          {nodes.map((node, index) => {
            const position = view.toScreen(node.position);
            const data = node.data as unknown as TreeNodeData;
            const delay = Math.min(360, data.depth * 80 + index * 12);
            return (
              <div
                key={node.id}
                className="tree-node-position absolute cursor-auto"
                style={{
                  left: position.x,
                  top: position.y,
                  transform: `translate(-50%, -50%) scale(${view.scale})`,
                  transformOrigin: "center",
                }}
              >
                <div className="node-grow" style={{ animationDelay: `${delay}ms` }}>
                  <CanvasTreeNode node={node} onClick={onNodeClick} />
                </div>
              </div>
            );
          })}
        </>
      )}
      <div
        data-tree-control="true"
        className="absolute bottom-16 left-5 flex flex-col overflow-hidden border border-white/10 bg-white/5 text-white shadow-lg shadow-black/20 md:bottom-5"
        onMouseDown={(event) => event.stopPropagation()}
        onTouchStart={(event) => event.stopPropagation()}
        onWheel={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center border-b border-white/10 bg-white/5 text-lg leading-none transition-colors hover:bg-white/10"
          aria-label="Zoom in"
          onClick={() => zoomBy(1.15)}
        >
          +
        </button>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center border-b border-white/10 bg-white/5 text-lg leading-none transition-colors hover:bg-white/10"
          aria-label="Zoom out"
          onClick={() => zoomBy(0.85)}
        >
          -
        </button>
        <button
          type="button"
          className="flex h-8 w-8 items-center justify-center bg-white/5 text-xs leading-none transition-colors hover:bg-white/10"
          aria-label="Reset view"
          onClick={resetView}
        >
          ⛶
        </button>
      </div>
    </div>
  );
}

function Experience() {
  const [nodes, setNodes] = useState<Node[]>(initialSeed.nodes);
  const [edges, setEdges] = useState<Edge[]>(initialSeed.edges);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [likedIds, setLikedIds] = useState<number[]>([]);
  const [ready] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);

  // Forest: tab metadata in state (drives the switcher), full snapshots in a ref.
  const [trees, setTrees] = useState<{ id: string; name: string }[]>([
    { id: "tree-1", name: "Tree 1" },
  ]);
  const [activeId, setActiveId] = useState<string>("tree-1");

  const metaRef = useRef<Map<string, MNode>>(initialSeed.meta);
  const snapsRef = useRef<Map<string, TreeSnapshot>>(new Map());
  const counterRef = useRef(1);
  const genresRef = useRef<Genre[]>(fallbackGenres);

  // Mirror live state into refs so we can snapshot without stale closures.
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const likedRef = useRef(likedIds);
  const activeRef = useRef(activeId);
  useEffect(() => void (nodesRef.current = nodes), [nodes]);
  useEffect(() => void (edgesRef.current = edges), [edges]);
  useEffect(() => void (likedRef.current = likedIds), [likedIds]);
  useEffect(() => void (activeRef.current = activeId), [activeId]);

  // Recompute clean radial positions for the whole tree, then relax overlaps.
  const relayout = useCallback(() => {
    const pos = computeTreePositions(metaRef.current);
    setNodes((nds) =>
      nds.map((n) => {
        const p = pos.get(n.id);
        return p ? { ...n, position: { x: p.x, y: p.y } } : n;
      })
    );
    // Note: intentionally no auto-fit here. Expanding a branch re-balances the
    // tree but must NOT move the camera — that re-zoom was jarring. We only fit
    // on initial seed and when switching trees.
  }, [setNodes]);

  // Add child nodes under a parent (structure + canvas), then relayout.
  const grow = useCallback(
    (
      parentId: string,
      specs: {
        id: string;
        data: TreeNodeData;
        m: {
          kind: NodeKind;
          depth: number;
          hue: number;
          tag?: string;
          artistId?: number;
        };
      }[]
    ) => {
      const parent = metaRef.current.get(parentId);
      if (!parent) return;
      const fresh = specs.filter((s) => !metaRef.current.has(s.id));
      if (fresh.length === 0) return;

      const newNodes: Node[] = [];
      const newEdges: Edge[] = [];
      fresh.forEach((s) => {
        metaRef.current.set(s.id, {
          kind: s.m.kind,
          depth: s.m.depth,
          parent: parentId,
          children: [],
          hue: s.m.hue,
          tag: s.m.tag,
          artistId: s.m.artistId,
          expanded: false,
        });
        parent.children.push(s.id);
        newNodes.push({
          id: s.id,
          type: "tree",
          position: { x: 0, y: 0 },
          data: s.data as unknown as Record<string, unknown>,
        });
        newEdges.push({
          id: `e:${parentId}->${s.id}`,
          source: parentId,
          target: s.id,
          sourceHandle: "s",
          targetHandle: "t",
          animated: true,
          style: { stroke: `hsl(${s.m.hue} 70% 60%)`, opacity: 0.7 },
        });
      });
      const pos = computeTreePositions(metaRef.current);
      setNodes((nds) =>
        [...nds, ...newNodes].map((n) => {
          const p = pos.get(n.id);
          return p ? { ...n, position: { x: p.x, y: p.y } } : n;
        })
      );
      setEdges((eds) => [...eds, ...newEdges]);
    },
    [setNodes, setEdges]
  );

  // Build a fresh root + genre ring into the live canvas.
  const seed = useCallback(
    (genres: { tag: string; label: string }[]) => {
      const fresh = buildSeedState(genres);
      metaRef.current = fresh.meta;
      setNodes(fresh.nodes);
      setEdges(fresh.edges);
      setLikedIds([]);
    },
    [setNodes, setEdges, setLikedIds]
  );

  // Capture the live (active) tree so it survives while another is developed.
  const captureActive = useCallback(
    (): TreeSnapshot => ({
      nodes: nodesRef.current,
      edges: edgesRef.current,
      meta: [...metaRef.current.entries()].map(([k, v]) => [
        k,
        { ...v, children: [...v.children] },
      ]),
      likedIds: likedRef.current,
    }),
    []
  );

  // --- Initial load ------------------------------------------------------
  useEffect(() => {
    let active = true;
    loadCore().then(({ meta, genres }) => {
      if (!active) return;
      setMeta(meta);
      genresRef.current = genres;
      seed(genres);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep artist nodes' liked flag in sync with likedIds.
  useEffect(() => {
    const liked = new Set(likedIds);
    setNodes((nds) =>
      nds.map((n) => {
        const m = metaRef.current.get(n.id);
        if (m?.artistId == null) return n;
        const isLiked = liked.has(m.artistId);
        if ((n.data as unknown as TreeNodeData).liked === isLiked) return n;
        return { ...n, data: { ...n.data, liked: isLiked } };
      })
    );
  }, [likedIds, setNodes]);

  const markExpanded = (id: string) => {
    const m = metaRef.current.get(id);
    if (m) m.expanded = true;
  };

  const onNodeClick = useCallback(
    async (_e: React.MouseEvent, node: Node) => {
      const m = metaRef.current.get(node.id);
      if (!m) return;
      const data = node.data as unknown as TreeNodeData;

      if (data.kind === "genre") {
        if (m.expanded) return;
        markExpanded(node.id);
        const { children } = await expandGenre(m.tag!);
        grow(
          node.id,
          children.map((c) => ({
            id: `t:${m.tag}:${c.tag}`,
            data: {
              kind: "tag",
              label: c.label,
              hue: m.hue,
              depth: 2,
              canExpand: true,
            },
            m: { kind: "tag", depth: 2, hue: m.hue, tag: c.tag },
          }))
        );
        return;
      }

      if (data.kind === "tag") {
        if (m.expanded) return;
        markExpanded(node.id);
        const artists = (await artistsForTag(m.tag!)).slice(0, 8);
        grow(
          node.id,
          artists.map((a: Artist) => ({
            id: `${node.id}>a:${a.id}`,
            data: {
              kind: "artist",
              label: a.name,
              hue: m.hue,
              depth: 3,
              subtitle: a.tags.slice(0, 2).join(" · "),
              liked: likedIds.includes(a.id),
            },
            m: { kind: "artist", depth: 3, hue: m.hue, artistId: a.id },
          }))
        );
        return;
      }

      if (data.kind === "artist") {
        const id = m.artistId!;
        setLikedIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
        if (!m.expanded) {
          markExpanded(node.id);
          const recs = (await relatedArtists(id)).slice(0, 6);
          grow(
            node.id,
            recs.map((a: Artist) => ({
              id: `${node.id}>a:${a.id}`,
              data: {
                kind: "artist",
                label: a.name,
                hue: m.hue,
                depth: m.depth + 1,
                subtitle: a.tags.slice(0, 2).join(" · "),
                recommended: true,
                liked: likedIds.includes(a.id),
              },
              m: {
                kind: "artist",
                depth: m.depth + 1,
                hue: m.hue,
                artistId: a.id,
              },
            }))
          );
        }
      }
    },
    [grow, likedIds]
  );

  // Load a previously captured tree into the live canvas.
  const loadSnapshot = useCallback(
    (snap: TreeSnapshot) => {
      metaRef.current = cloneMeta(snap.meta);
      setNodes(snap.nodes);
      setEdges(snap.edges);
      setLikedIds(snap.likedIds);
    },
    [setNodes, setEdges, setLikedIds]
  );

  // Plant a new tree: keep the current one in memory, start a fresh seed.
  const plantNewTree = useCallback(() => {
    if (activeRef.current) {
      snapsRef.current.set(activeRef.current, captureActive());
    }
    const n = ++counterRef.current;
    const id = `tree-${n}`;
    seed(genresRef.current.length > 0 ? genresRef.current : fallbackGenres);
    setTrees((prev) => [...prev, { id, name: `Tree ${n}` }]);
    setActiveId(id);
  }, [captureActive, seed]);

  // Switch which tree the user is developing.
  const switchTree = useCallback(
    (id: string) => {
      if (id === activeRef.current) return;
      snapsRef.current.set(activeRef.current, captureActive());
      const snap = snapsRef.current.get(id);
      if (!snap) return;
      loadSnapshot(snap);
      setActiveId(id);
    },
    [captureActive, loadSnapshot]
  );

  const likeCountFor = useCallback(
    (id: string) =>
      id === activeId
        ? likedIds.length
        : snapsRef.current.get(id)?.likedIds.length ?? 0,
    [activeId, likedIds]
  );

  const likedArtists = useMemo(() => likedIds, [likedIds]);

  return (
    <div className="relative h-full w-full overflow-hidden md:flex md:flex-row">
      <div className="relative h-full min-h-0 w-full md:h-full md:flex-1">
        <div className="tree-canvas absolute inset-0" />

        <TreeCanvasLayer
          nodes={nodes}
          edges={edges}
          onNodeClick={onNodeClick}
        />

        <header className="pointer-events-none absolute left-3 top-3 z-10 max-w-[calc(100%-8.75rem)] md:left-5 md:top-5 md:max-w-sm">
          <h1 className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-white md:text-2xl">
            Sonus
          </h1>
          <p className="mt-1 hidden text-sm text-white/55 md:block">
            Grow your taste as a living tree. Pick a genre → a style → an
            artist. Each artist you{" "}
            <span className="text-white/80">like</span> sprouts new
            recommendations.
          </p>
        </header>

        <button
          type="button"
          onClick={() => setProfileOpen((open) => !open)}
          className="absolute right-3 top-3 z-20 flex h-10 items-center gap-2 rounded-full border border-white/12 bg-[#10101a]/85 px-3 text-xs font-semibold text-white/85 shadow-lg shadow-black/20 backdrop-blur-md transition-colors hover:bg-white/10 md:hidden"
          aria-controls="taste-profile-sidebar"
          aria-expanded={profileOpen}
        >
          <span className="flex h-2 w-2 rounded-full bg-[#8fe0a6]" />
          Profile
          {likedIds.length > 0 && (
            <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] tabular-nums text-white/80">
              {likedIds.length}
            </span>
          )}
        </button>

        <TreeSwitcher
          trees={trees}
          activeId={activeId}
          likeCountFor={likeCountFor}
          onSelect={switchTree}
          onNew={plantNewTree}
        />

        {!ready && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#07070b]/80">
            <div className="flex flex-col items-center gap-3 text-white/70">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-transparent" />
              <span className="text-sm">growing the seed…</span>
            </div>
          </div>
        )}
      </div>

      {profileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[2px] md:hidden"
          aria-label="Hide taste profile"
          onClick={() => setProfileOpen(false)}
        />
      )}

      <Sidebar
        meta={meta}
        likedIds={likedArtists}
        onUnlike={(id) => setLikedIds((prev) => prev.filter((x) => x !== id))}
        onNewTree={plantNewTree}
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
      />
    </div>
  );
}

export default function TreeExperience() {
  return <Experience />;
}
