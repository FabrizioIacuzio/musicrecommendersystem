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
import {
  loadCore,
  expandGenre,
  artistsForTag,
  relatedArtists,
} from "@/lib/data";
import { placeChildren, hueForGenre, type Placed } from "@/lib/layout";
import type { Artist, Genre, Meta } from "@/lib/types";

type Meta1 = {
  depth: number;
  angle: number;
  x: number;
  y: number;
  hue: number;
  tag?: string;
  artistId?: number;
  expanded: boolean;
};

const nodeTypes = { tree: TreeNode };

function Experience() {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [likedIds, setLikedIds] = useState<number[]>([]);
  const [ready, setReady] = useState(false);

  const metaRef = useRef<Map<string, Meta1>>(new Map());
  const { fitView } = useReactFlow();

  const refit = useCallback(() => {
    requestAnimationFrame(() =>
      fitView({ padding: 0.18, duration: 500, maxZoom: 1.1 })
    );
  }, [fitView]);

  // Add a set of child nodes around a parent, skipping any that already exist.
  const grow = useCallback(
    (
      parentId: string,
      specs: {
        id: string;
        data: TreeNodeData;
        m: Omit<Meta1, "x" | "y" | "angle" | "expanded">;
      }[]
    ) => {
      const parentMeta = metaRef.current.get(parentId);
      if (!parentMeta) return;
      const fresh = specs.filter((s) => !metaRef.current.has(s.id));
      if (fresh.length === 0) return;
      const placed: Placed[] = placeChildren(
        parentMeta,
        parentMeta.depth,
        fresh.length
      );

      const newNodes: Node[] = [];
      const newEdges: Edge[] = [];
      fresh.forEach((s, i) => {
        const p = placed[i];
        metaRef.current.set(s.id, {
          ...s.m,
          x: p.x,
          y: p.y,
          angle: p.angle,
          expanded: false,
        });
        newNodes.push({
          id: s.id,
          type: "tree",
          position: { x: p.x, y: p.y },
          data: s.data as unknown as Record<string, unknown>,
        });
        newEdges.push({
          id: `e:${parentId}->${s.id}`,
          source: parentId,
          target: s.id,
          sourceHandle: "s",
          targetHandle: "t",
          animated: true,
          style: {
            stroke: `hsl(${s.m.hue} 70% 60%)`,
            color: `hsl(${s.m.hue} 70% 60%)`,
            opacity: 0.7,
          },
        });
      });
      setNodes((nds) => [...nds, ...newNodes]);
      setEdges((eds) => [...eds, ...newEdges]);
      refit();
    },
    [setNodes, setEdges, refit]
  );

  // --- Initial load: root + genre ring -----------------------------------
  useEffect(() => {
    let active = true;
    loadCore().then(({ meta, genres }) => {
      if (!active) return;
      setMeta(meta);

      metaRef.current.set("root", {
        depth: 0,
        angle: -Math.PI / 2,
        x: 0,
        y: 0,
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
      setNodes([rootNode]);

      // place genres around the root
      const placed = placeChildren(
        metaRef.current.get("root")!,
        0,
        genres.length
      );
      const gNodes: Node[] = [];
      const gEdges: Edge[] = [];
      genres.forEach((g: Genre, i) => {
        const id = `g:${g.tag}`;
        const hue = hueForGenre(g.tag);
        const p = placed[i];
        metaRef.current.set(id, {
          depth: 1,
          angle: p.angle,
          x: p.x,
          y: p.y,
          hue,
          tag: g.tag,
          expanded: false,
        });
        gNodes.push({
          id,
          type: "tree",
          position: { x: p.x, y: p.y },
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
      setNodes((nds) => [...nds, ...gNodes]);
      setEdges(gEdges);
      setReady(true);
      refit();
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

      // Genre -> sub-genres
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
            m: { depth: 2, hue: m.hue, tag: c.tag },
          }))
        );
        return;
      }

      // Sub-genre tag -> top artists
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
            m: { depth: 3, hue: m.hue, artistId: a.id },
          }))
        );
        return;
      }

      // Artist -> toggle like + grow content-based recommendations
      if (data.kind === "artist") {
        const id = m.artistId!;
        setLikedIds((prev) =>
          prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
        if (!m.expanded) {
          markExpanded(node.id);
          const recs = await relatedArtists(id);
          grow(
            node.id,
            recs.slice(0, 6).map((a: Artist) => ({
              id: `${node.id}>a:${a.id}`,
              data: {
                kind: "artist",
                label: a.name,
                hue: m.hue,
                depth: (m.depth ?? 3) + 1,
                subtitle: a.tags.slice(0, 2).join(" · "),
                recommended: true,
                liked: likedIds.includes(a.id),
              },
              m: { depth: (m.depth ?? 3) + 1, hue: m.hue, artistId: a.id },
            }))
          );
        }
      }
    },
    [grow, likedIds]
  );

  const reset = useCallback(() => {
    metaRef.current = new Map();
    setNodes([]);
    setEdges([]);
    setLikedIds([]);
    setReady(false);
    // re-trigger initial load
    loadCore().then(({ genres }) => {
      metaRef.current.set("root", {
        depth: 0,
        angle: -Math.PI / 2,
        x: 0,
        y: 0,
        hue: 255,
        expanded: true,
      });
      setNodes([
        {
          id: "root",
          type: "tree",
          position: { x: 0, y: 0 },
          data: {
            kind: "root",
            label: "Your\nTaste",
            hue: 255,
            depth: 0,
          } as unknown as Record<string, unknown>,
        },
      ]);
      const placed = placeChildren(metaRef.current.get("root")!, 0, genres.length);
      const gNodes: Node[] = [];
      const gEdges: Edge[] = [];
      genres.forEach((g, i) => {
        const id = `g:${g.tag}`;
        const hue = hueForGenre(g.tag);
        const p = placed[i];
        metaRef.current.set(id, {
          depth: 1,
          angle: p.angle,
          x: p.x,
          y: p.y,
          hue,
          tag: g.tag,
          expanded: false,
        });
        gNodes.push({
          id,
          type: "tree",
          position: { x: p.x, y: p.y },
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
      setNodes((nds) => [...nds, ...gNodes]);
      setEdges(gEdges);
      setReady(true);
      refit();
    });
  }, [setNodes, setEdges, refit]);

  const likedArtists = useMemo(() => likedIds, [likedIds]);

  return (
    <div className="flex h-full w-full">
      <div className="relative flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeClick={onNodeClick}
          nodeTypes={nodeTypes}
          nodeOrigin={[0.5, 0.5]}
          minZoom={0.2}
          maxZoom={2}
          proOptions={{ hideAttribution: true }}
          className="tree-canvas"
          fitView
        >
          <Background gap={28} size={1} color="#2a2a3a" />
          <Controls
            showInteractive={false}
            className="!border-white/10 !bg-white/5 !text-white [&_button]:!border-white/10 [&_button]:!bg-white/5 [&_button]:!fill-white"
          />
        </ReactFlow>

        {/* Header overlay */}
        <header className="pointer-events-none absolute left-5 top-5 z-10 max-w-md">
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-bold tracking-tight text-white">
            Sonus
          </h1>
          <p className="mt-1 text-sm text-white/55">
            Grow your music taste as a living tree. Pick a genre → a style → an
            artist. Every artist you{" "}
            <span className="text-white/80">like</span> sprouts new
            recommendations.
          </p>
        </header>

        {!ready && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#07070b]/80">
            <div className="flex flex-col items-center gap-3 text-white/70">
              <span className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-transparent" />
              <span className="text-sm">growing the seed…</span>
            </div>
          </div>
        )}
      </div>

      <Sidebar
        meta={meta}
        likedIds={likedArtists}
        onUnlike={(id) =>
          setLikedIds((prev) => prev.filter((x) => x !== id))
        }
        onReset={reset}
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
