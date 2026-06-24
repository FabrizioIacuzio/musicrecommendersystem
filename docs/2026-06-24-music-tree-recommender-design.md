# Design — Sonus: a music taste tree

_Date: 2026-06-24 · Esade Recommender Systems individual project (music track)_

## Goal

A music recommender **prototype** with a distinctive UX — the user's taste is a
**living tree** that evolves with each choice — built so it is **online from day
zero** and expanded week-by-week as new recommender techniques are introduced.

Graded: technical methods 50% · evaluation 30% · UX 20%.

## Architecture

Monorepo splitting graded ML (Python) from the distinctive UX (web).

- **`web/`** — Next.js 16 (App Router, TS, Tailwind v4) + React Flow. Fully
  static; deploys to Vercel with preview URLs per branch.
- **`ml/`** — Python (pandas/scikit-learn). EDA, preprocessing, recommender
  methods, evaluation. Exports small JSON artifacts to `web/public/data/`.
- **Data flow:** Last.fm HetRec 2011 → Python preprocessing → artifacts → static
  web app. No Python runs at request time → zero cold start, true day-0 online.
  Live inference can be added later if a week needs it.

### Artifacts (contract between `ml/` and `web/`)

`meta.json`, `genres.json` (tree roots), `tagTree.json` (genre → sub-genres),
`artistsByTag.json` (tag → top artist ids), `artists.json` (catalog metadata),
`popular.json` (non-personalised baseline), `related.json` (content-based tag
similarity neighbours).

## The living tree (hybrid)

Radial growth layout: root → genre ring → sub-genre tags → artists. Each genre
owns a hue; sub-trees inherit it, so the canvas becomes a colour-coded taste map.

- **Browse (choice) branches:** genre → style → artist, derived from real tags.
- **Recommendation branches:** liking an artist sprouts its content-based
  neighbours (`★`), which can themselves be liked — the tree keeps evolving.
- **Sidebar:** running taste profile + a ranked feed that is the
  non-personalised popularity baseline when empty, and content-based when you
  have likes.

## Methods roadmap

Week 1 (this prototype): UI + non-personalised popularity + content-based tag
similarity. Later: EDA, collaborative filtering (kNN), matrix factorisation
(ALS), evaluation (precision@k, diversity, novelty, coverage). Each plugs into
the existing tree as a new branch type / artifact.

## Infra

Private GitHub repo → linked Vercel project → auto-deploy on push, preview URL
per branch. Raw dataset gitignored (non-commercial license); artifacts
committed so the deploy is self-contained.

## Decisions

- **Static-first** over a live Python API: simplest robust path to day-0 online;
  matches the offline/notebook nature of the graded ML work.
- **React Flow** for an interactive, animated node graph (vs. bespoke SVG/d3).
- **Generated genre-coloured avatars** instead of artist images: the dataset's
  2011 image URLs are dead.
- **Catalog capped to top 2,500 artists** by play count to bound artifact size
  while covering the meaningful long head.
