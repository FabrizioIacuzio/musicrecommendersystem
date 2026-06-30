// Shared types for the music recommender prototype.
// These mirror the JSON artifacts emitted by ml/src/build_artifacts.py.

export type Artist = {
  id: number;
  name: string;
  url: string | null;
  img: string | null;
  listeners: number;
  plays: number;
  tags: string[];
};

export type Genre = {
  tag: string;
  label: string;
  artistCount: number;
};

export type TagChild = {
  tag: string;
  label: string;
};

export type TagTreeNode = {
  label: string;
  children: TagChild[];
};

export type Meta = {
  dataset: string;
  source: string;
  citation: string;
  license: string;
  generatedAt: string;
  stats: {
    users: number;
    artistsTotal: number;
    artistsInCatalog: number;
    tagsTotal: number;
    genres: number;
  };
  method: string;
};

export type RecommenderMethod = "content" | "collaborative" | "matrix";

export type MethodInfo = {
  id: RecommenderMethod;
  label: string;
  shortLabel: string;
  description: string;
};

// Kinds of nodes that can live on the canvas.
export type NodeKind = "root" | "genre" | "tag" | "artist";
