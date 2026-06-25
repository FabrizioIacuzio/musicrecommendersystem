"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  useReactFlow,
  type Node,
  type Edge,
} from "@xyflow/react";
import { TreeNode, type TreeNodeData } from "./TreeNode";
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

const nodeTypes = { tree: TreeNode };

const cloneMeta = (entries: [string, MNode][]): Map<string, MNode> =>
  new Map(entries.map(([k, v]) => [k, { ...v, children: [...v.children] }]));

function Experience() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [likedIds, setLikedIds] = useState<number[]>([]);
  const [ready, setReady] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Forest: tab metadata in state (drives the switcher), full snapshots in a ref.
  const [trees, setTrees] = useState<{ id: string; name: string }[]>([]);
  const [activeId, setActiveId] = useState<string>("");

  const metaRef = useRef<Map<string, MNode>>(new Map());
  const snapsRef = useRef<Map<string, TreeSnapshot>>(new Map());
  const counterRef = useRef(0);
  const genresRef = useRef<Genre[]>([]);

  // Mirror live state into refs so we can snapshot without stale closures.
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const likedRef = useRef(likedIds);
  const activeRef = useRef(activeId);
  useEffect(() => void (nodesRef.current = nodes), [nodes]);
  useEffect(() => void (edgesRef.current = edges), [edges]);
  useEffect(() => void (likedRef.current = likedIds), [likedIds]);
  useEffect(() => void (activeRef.current = activeId), [activeId]);

  const { fitView } = useReactFlow();

  const refit = useCallback(() => {
    const isPhone = window.matchMedia("(max-width: 767px)").matches;
    requestAnimationFrame(() =>
      fitView({
        padding: isPhone ? 0.24 : 0.16,
        duration: 520,
        maxZoom: isPhone ? 0.72 : 1.1,
      })
    );
  }, [fitView]);

  const scheduleRefit = useCallback(() => {
    window.setTimeout(refit, 80);
  }, [refit]);

  // Recompute clean radial positions for the whole tree, then relax overlaps.
  const relayout = useCallback(() => {
    const m = metaRef.current;
    const layoutNodes = new Map<string, LayoutNode>();
    const kinds = new Map<string, NodeKind>();
    m.forEach((v, id) => {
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
      setNodes((nds) => [...nds, ...newNodes]);
      setEdges((eds) => [...eds, ...newEdges]);
      relayout();
    },
    [setNodes, setEdges, relayout]
  );

  // Build a fresh root + genre ring into the live canvas.
  const seed = useCallback(
    (genres: { tag: string; label: string }[]) => {
      metaRef.current = new Map();
      metaRef.current.set("root", {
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
      const gNodes: Node[] = [rootNode];
      const gEdges: Edge[] = [];
      const root = metaRef.current.get("root")!;
      genres.forEach((g) => {
        const id = `g:${g.tag}`;
        const hue = hueForGenre(g.tag);
        metaRef.current.set(id, {
          kind: "genre",
          depth: 1,
          parent: "root",
          children: [],
          hue,
          tag: g.tag,
          expanded: false,
        });
        root.children.push(id);
        gNodes.push({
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
        gEdges.push({
          id: `e:root->${id}`,
          source: "root",
          target: id,
          sourceHandle: "s",
          targetHandle: "t",
          animated: true,
          style: { stroke: `hsl(${hue} 70% 60%)`, opacity: 0.6 },
        });
      });
      setNodes(gNodes);
      setEdges(gEdges);
      setLikedIds([]);
      relayout();
      scheduleRefit(); // centre after React Flow receives the laid-out nodes
      setReady(true);
    },
    [setNodes, setEdges, setLikedIds, relayout, scheduleRefit]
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
      const n = ++counterRef.current;
      const id = `tree-${n}`;
      seed(genres);
      setTrees([{ id, name: `Tree ${n}` }]);
      setActiveId(id);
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
      scheduleRefit();
    },
    [setNodes, setEdges, setLikedIds, scheduleRefit]
  );

  // Plant a new tree: keep the current one in memory, start a fresh seed.
  const plantNewTree = useCallback(() => {
    if (activeRef.current) {
      snapsRef.current.set(activeRef.current, captureActive());
    }
    const n = ++counterRef.current;
    const id = `tree-${n}`;
    seed(genresRef.current);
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
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          nodeOrigin={[0.5, 0.5]}
          nodesDraggable={false}
          minZoom={0.1}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
          className="tree-canvas"
          fitView
        >
          <Background gap={28} size={1} color="#2a2a3a" />
          <Controls
            showInteractive={false}
            className="!bottom-16 !border-white/10 !bg-white/5 !text-white md:!bottom-2 [&_button]:!border-white/10 [&_button]:!bg-white/5 [&_button]:!fill-white"
          />
        </ReactFlow>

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
  return (
    <ReactFlowProvider>
      <Experience />
    </ReactFlowProvider>
  );
}
