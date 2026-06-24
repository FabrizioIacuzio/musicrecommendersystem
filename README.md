# Sonus — a music taste tree 🌳🎵

A music recommender prototype with a distinctive UX: instead of a flat list, your
taste **grows as a living tree**. You start at a seed, branch into a genre, then a
style, then artists — and every artist you *like* sprouts new, recommended
branches. The tree *is* the recommendation surface.

Built for the **Esade Recommender Systems** individual project (music track),
expanded week-by-week as new techniques are introduced.

> **Live:** https://musicrecommendersystem.vercel.app/
> **Dataset:** [Last.fm HetRec 2011](https://grouplens.org/datasets/hetrec-2011/)
> (1,892 users · 17,632 artists · 11,946 tags). Non-commercial use.

---

## How it works

The project is a monorepo with a clean split between the **graded ML work**
(Python) and the **distinctive UX** (web):

```
musicrecommendersystem/
├── web/                  Next.js 16 + React Flow — the living-tree UI (Vercel)
│   ├── app/              page + theme
│   ├── components/       TreeExperience, TreeNode, Sidebar
│   ├── lib/              data layer, radial-growth layout
│   └── public/data/      precomputed JSON artifacts (committed)
├── ml/                   Python — EDA, preprocessing, recommenders, evaluation
│   ├── src/              build_artifacts.py (+ method modules, week by week)
│   └── requirements.txt
├── data/                 raw Last.fm dataset (gitignored — see below)
└── docs/                 design spec + slide-deck notes
```

**Why this shape:** all recommender computation happens **offline in Python**
(which is the graded notebook/EDA work) and is exported to small JSON artifacts.
The web app reads those artifacts statically, so the site is **fully static,
CDN-cached, and online with zero cold start** — yet the heavy lifting stays in
the Python data-science stack where it belongs.

---

## Run it locally

### 1. Build the data artifacts (Python)

```bash
# from repo root — download the dataset once:
mkdir -p data && cd data
curl -L -o lastfm.zip https://files.grouplens.org/datasets/hetrec2011/hetrec2011-lastfm-2k.zip
unzip lastfm.zip -d hetrec2011-lastfm-2k && cd ..

# create the env and generate web/public/data/*.json:
cd ml
python -m venv .venv
# Windows:  .venv\Scripts\activate     macOS/Linux:  source .venv/bin/activate
pip install -r requirements.txt
python src/build_artifacts.py

# Week 2 EDA/preprocessing checkpoint:
python src/week2_eda_preprocessing.py
```

### 2. Run the web app

```bash
cd web
npm install
npm run dev      # http://localhost:3000
```

---

## Methods (week-by-week roadmap)

The tree is the constant; each week plugs a new recommender into it.

| Week | Method | Status | Where it shows up |
|------|--------|--------|-------------------|
| 1 | **Prototype UI + non-personalised baseline** | ✅ done | popularity feed; genre/tag browse tree |
| 1 | **Content-based (tag TF-IDF cosine)** | ✅ done | "★ recommended" branches when you like an artist |
| 2 | Setup + EDA + preprocessing | ✅ done | `ml/src/week2_eda_preprocessing.py`; `ml/export/week2_eda_preprocessing_summary.md` |
| 3 | Collaborative filtering (item/user kNN) | ⬜ | new branch type |
| 4 | Matrix factorisation (implicit ALS) | ⬜ | new branch type |
| 5 | Evaluation (precision@k, diversity, novelty, coverage) | ⬜ | method comparison |

## Dataset & citation

Cantador, Brusilovsky, Kuflik. *2nd Workshop on Information Heterogeneity and
Fusion in Recommender Systems (HetRec 2011)* at RecSys 2011. Last.fm data,
non-commercial use. The raw `data/` directory is **not** committed; rebuild
artifacts with `ml/src/build_artifacts.py`.

## Week 2 checkpoint

`ml/src/week2_eda_preprocessing.py` computes the real-data EDA summary and the
first reusable preprocessing split. Current evidence:

- 1,892 users, 17,632 artists, 92,834 user-artist listening events.
- Observed user-artist density: 0.002783.
- Median user profile length: 50 artists; median listeners per artist: 1.
- Leave-one-out split: 90,951 train events and 1,883 test events, with every
  test artist still represented in training.

See `ml/export/week2_eda_preprocessing_summary.md` for the full generated
summary.
