"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import type { NodeKind } from "@/lib/types";
import { genreColor, initials } from "@/lib/layout";

export type TreeNodeData = {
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

const centeredHandle: React.CSSProperties = {
  left: "50%",
  top: "50%",
  transform: "translate(-50%, -50%)",
  width: 1,
  height: 1,
};

function Spinner() {
  return (
    <span className="ml-1 inline-block h-3 w-3 animate-spin rounded-full border border-white/40 border-t-transparent" />
  );
}

function TreeNodeInner({ data }: NodeProps) {
  const d = data as TreeNodeData;
  const color = genreColor(d.hue, 62);
  const soft = genreColor(d.hue, 62, 30);

  const handles = (
    <>
      <Handle
        type="target"
        position={Position.Top}
        id="t"
        className="rf-handle"
        style={centeredHandle}
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="s"
        className="rf-handle"
        style={centeredHandle}
      />
    </>
  );

  // --- Root ---------------------------------------------------------------
  if (d.kind === "root") {
    return (
      <div className="node-grow flex flex-col items-center">
        <div
          className="flex h-24 w-24 items-center justify-center rounded-full text-center font-[family-name:var(--font-display)] text-sm font-semibold tracking-wide text-white"
          style={{
            background:
              "radial-gradient(circle at 35% 30%, rgba(150,140,255,0.95), rgba(90,70,180,0.85) 55%, rgba(40,30,90,0.9))",
            boxShadow:
              "0 0 50px 6px rgba(120,100,240,0.55), inset 0 0 20px rgba(255,255,255,0.25)",
          }}
        >
          {d.label}
        </div>
        {handles}
      </div>
    );
  }

  // --- Genre --------------------------------------------------------------
  if (d.kind === "genre") {
    return (
      <button
        className="node-grow group flex items-center gap-2 rounded-full px-5 py-3 font-[family-name:var(--font-display)] text-base font-semibold capitalize text-white transition-transform hover:scale-105"
        style={{
          background: `linear-gradient(135deg, ${color}, ${soft})`,
          boxShadow: `0 0 26px -2px ${color}, inset 0 0 14px rgba(255,255,255,0.12)`,
          border: `1px solid ${color}`,
        }}
      >
        {d.label}
        {d.loading && <Spinner />}
        {handles}
      </button>
    );
  }

  // --- Tag (sub-genre) ----------------------------------------------------
  if (d.kind === "tag") {
    return (
      <button
        className="node-grow flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium capitalize text-white/90 backdrop-blur-sm transition-transform hover:scale-105"
        style={{
          background: `${genreColor(d.hue, 55, 16)}`,
          borderColor: color,
          boxShadow: `0 0 16px -4px ${color}`,
        }}
      >
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ background: color }}
        />
        {d.label}
        {d.loading && <Spinner />}
        {handles}
      </button>
    );
  }

  // --- Artist -------------------------------------------------------------
  const ring = d.liked
    ? color
    : d.recommended
      ? genreColor(d.hue, 70, 50)
      : "rgba(255,255,255,0.12)";
  return (
    <button
      className={`node-grow relative flex w-44 items-center gap-3 rounded-2xl border bg-white/[0.04] px-3 py-2.5 text-left backdrop-blur-md transition-transform hover:scale-[1.04] ${
        d.liked ? "pulse-once" : ""
      }`}
      style={{
        borderColor: ring,
        boxShadow: d.liked
          ? `0 0 22px -4px ${color}`
          : d.recommended
            ? `0 0 18px -6px ${genreColor(d.hue, 70, 55)}`
            : "0 6px 18px -10px rgba(0,0,0,0.8)",
      }}
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
        style={{
          background: `linear-gradient(135deg, ${color}, ${soft})`,
        }}
      >
        {initials(d.label)}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-white">
          {d.label}
        </span>
        {d.subtitle && (
          <span className="block truncate text-[11px] text-white/45">
            {d.subtitle}
          </span>
        )}
      </span>
      {d.recommended && !d.liked && (
        <span
          className="absolute -right-1.5 -top-1.5 rounded-full px-1.5 py-0.5 text-[9px] font-bold text-black"
          style={{ background: genreColor(d.hue, 72, 60) }}
        >
          ★
        </span>
      )}
      {d.liked && (
        <span
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-black"
          style={{ background: color }}
        >
          ✓
        </span>
      )}
      {d.loading && <Spinner />}
      {handles}
    </button>
  );
}

export const TreeNode = memo(TreeNodeInner);
