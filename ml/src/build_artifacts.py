"""
build_artifacts.py — Week 1 artifact builder for the Music Recommender prototype.

Reads the Last.fm HetRec 2011 dataset and produces the JSON artifacts that the
Next.js web app consumes to drive the "living tree" UI. Everything the app needs
at runtime is precomputed here, so the site stays online with zero Python at
request time.

Outputs (written to web/public/data):
  meta.json          dataset stats + citation + generation timestamp
  genres.json        top-level genre tags (tree roots)
  tagTree.json       genre -> sub-genre tags (second level of the tree)
  artistsByTag.json  tag -> ordered list of top artist ids (leaves of a branch)
  artists.json       artistId -> {id,name,url,img,listeners,plays,tags}
  popular.json       non-personalised baseline: top artists overall
  related.json       artistId -> related artist ids (content similarity over tags)

Run:  python ml/src/build_artifacts.py
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfTransformer
from sklearn.metrics.pairwise import cosine_similarity

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parents[2]            # repo root
DATA_DIR = ROOT / "data" / "hetrec2011-lastfm-2k"
OUT_DIR = ROOT / "web" / "public" / "data"
OUT_DIR.mkdir(parents=True, exist_ok=True)

# ---------------------------------------------------------------------------
# Tuning knobs
# ---------------------------------------------------------------------------
UNIVERSE_SIZE = 2500       # number of top artists we keep in the catalog
N_GENRES = 12              # tree roots
N_SUBGENRES = 6            # children per genre
N_ARTISTS_PER_TAG = 18     # leaves shown for a tag branch
N_RELATED = 12             # related artists per artist
N_POPULAR = 60             # non-personalised baseline length

# Broad, recognisable genres. We keep those actually present in the data,
# ordered by how many artists carry the tag. Variants are collapsed.
GENRE_CANDIDATES = {
    "rock": ["rock"],
    "pop": ["pop"],
    "electronic": ["electronic", "electronica"],
    "hip-hop": ["hip-hop", "hip hop", "rap"],
    "metal": ["metal", "heavy metal"],
    "indie": ["indie", "indie rock"],
    "alternative": ["alternative", "alternative rock"],
    "jazz": ["jazz"],
    "classical": ["classical"],
    "folk": ["folk"],
    "punk": ["punk", "punk rock"],
    "soul": ["soul"],
    "rnb": ["rnb", "r&b", "rhythm and blues"],
    "dance": ["dance"],
    "reggae": ["reggae"],
    "blues": ["blues"],
    "country": ["country"],
    "ambient": ["ambient"],
}

# Tags that are not musical genres — excluded from sub-genre suggestions.
TAG_STOPLIST = {
    "seen live", "favorites", "favourites", "favorite", "favourite",
    "love", "loved", "awesome", "beautiful", "amazing", "favorite songs",
    "my favorite", "good", "great", "best", "cool", "favorite artists",
    "albums i own", "spotify", "under 2000 listeners", "check out",
    "male vocalists", "female vocalists", "female vocalist", "male vocalist",
    "00s", "10s", "90s", "80s", "70s", "60s", "50s", "usa", "uk", "american",
    "british", "german", "swedish", "french", "japanese", "polish",
}


def log(msg: str) -> None:
    print(f"[build] {msg}")


def read_dat(name: str, **kw) -> pd.DataFrame:
    """Read a tab-separated .dat file. The dataset is UTF-8 encoded (e.g. the
    byte pair C3 B6 decodes to 'ö' in 'Björk'); reading as latin-1 would
    double-mojibake accented artist names."""
    return pd.read_csv(
        DATA_DIR / name,
        sep="\t",
        encoding="utf-8",
        encoding_errors="replace",
        on_bad_lines="skip",
        **kw,
    )


def norm_tag(t: str) -> str:
    return str(t).strip().lower()


def main() -> None:
    log(f"reading dataset from {DATA_DIR}")
    artists = read_dat("artists.dat")                     # id,name,url,pictureURL
    tags = read_dat("tags.dat")                           # tagID,tagValue
    user_artists = read_dat("user_artists.dat")           # userID,artistID,weight
    tagged = read_dat("user_taggedartists.dat")           # userID,artistID,tagID,d,m,y

    tags["tagValue"] = tags["tagValue"].map(norm_tag)
    tag_name = dict(zip(tags["tagID"], tags["tagValue"]))

    # --- Popularity (non-personalised baseline) ---------------------------
    pop = (
        user_artists.groupby("artistID")
        .agg(plays=("weight", "sum"), listeners=("userID", "nunique"))
        .reset_index()
    )
    pop = pop.sort_values("plays", ascending=False)
    universe_ids = pop.head(UNIVERSE_SIZE)["artistID"].tolist()
    universe = set(universe_ids)
    log(f"catalog universe: {len(universe)} artists (of {len(artists)})")

    # --- Artist -> tags (counts) -----------------------------------------
    tagged = tagged[tagged["artistID"].isin(universe)].copy()
    tagged["tag"] = tagged["tagID"].map(tag_name)
    tagged = tagged.dropna(subset=["tag"])
    # how many distinct users applied (artist, tag)
    at = (
        tagged.groupby(["artistID", "tag"])  # noqa: PD010
        .size()
        .reset_index(name="n")
    )

    # tag -> distinct artist count (popularity of a tag across the catalog)
    tag_artist_count = (
        at.groupby("tag")["artistID"].nunique().sort_values(ascending=False)
    )

    # --- Pick genre roots -------------------------------------------------
    genres: list[dict] = []
    used_tag_values: set[str] = set()
    for canonical, variants in GENRE_CANDIDATES.items():
        present = [(v, int(tag_artist_count.get(v, 0))) for v in variants]
        present = [(v, c) for v, c in present if c > 0]
        if not present:
            continue
        best_tag, best_count = max(present, key=lambda x: x[1])
        genres.append(
            {
                "tag": best_tag,
                "label": canonical,
                "artistCount": best_count,
            }
        )
        used_tag_values.add(best_tag)
    genres.sort(key=lambda g: g["artistCount"], reverse=True)
    genres = genres[:N_GENRES]
    genre_tags = {g["tag"] for g in genres}
    log(f"genre roots: {[g['label'] for g in genres]}")

    # --- Sub-genres per genre --------------------------------------------
    # For each genre, find artists carrying that tag, then the other tags most
    # commonly co-occurring on those artists (weighted by tag support).
    tag_tree: dict[str, dict] = {}
    artists_with_tag: dict[str, list[int]] = {}
    for g in genres:
        gtag = g["tag"]
        g_artist_ids = at[at["tag"] == gtag]["artistID"].unique().tolist()
        artists_with_tag[gtag] = g_artist_ids
        co = (
            at[at["artistID"].isin(g_artist_ids)]
            .groupby("tag")["n"]
            .sum()
            .sort_values(ascending=False)
        )
        children = []
        for tag_val, _ in co.items():
            if tag_val == gtag or tag_val in genre_tags:
                continue
            if tag_val in TAG_STOPLIST or len(tag_val) <= 1:
                continue
            children.append({"tag": tag_val, "label": tag_val})
            if len(children) >= N_SUBGENRES:
                break
        tag_tree[gtag] = {"label": g["label"], "children": children}

    # --- artistsByTag: leaves of every branch ----------------------------
    # collect every tag that appears in the tree (roots + children)
    tree_tags: set[str] = set(genre_tags)
    for node in tag_tree.values():
        for c in node["children"]:
            tree_tags.add(c["tag"])

    pop_rank = dict(zip(pop["artistID"], range(len(pop))))  # lower = more popular
    artists_by_tag: dict[str, list[int]] = {}
    for t in tree_tags:
        ids = at[at["tag"] == t]["artistID"].unique().tolist()
        ids = [i for i in ids if i in universe]
        ids.sort(key=lambda i: pop_rank.get(i, 10**9))
        artists_by_tag[t] = ids[:N_ARTISTS_PER_TAG]

    # --- artists.json: catalog metadata ----------------------------------
    artists_idx = artists.set_index("id")
    pop_idx = pop.set_index("artistID")
    # top tags per artist (by support), for display
    top_tags_per_artist: dict[int, list[str]] = {}
    for aid, grp in at.sort_values("n", ascending=False).groupby("artistID"):
        top_tags_per_artist[aid] = grp["tag"].head(6).tolist()

    artists_out: dict[str, dict] = {}
    for aid in universe_ids:
        if aid not in artists_idx.index:
            continue
        row = artists_idx.loc[aid]
        prow = pop_idx.loc[aid]
        pic = row.get("pictureURL")
        artists_out[str(aid)] = {
            "id": int(aid),
            "name": str(row["name"]),
            "url": str(row["url"]) if pd.notna(row.get("url")) else None,
            "img": str(pic) if isinstance(pic, str) and pic.strip() else None,
            "listeners": int(prow["listeners"]),
            "plays": int(prow["plays"]),
            "tags": top_tags_per_artist.get(aid, []),
        }

    # --- popular.json: non-personalised baseline -------------------------
    popular = [aid for aid in universe_ids if str(aid) in artists_out][:N_POPULAR]

    # --- related.json: content similarity over tag vectors ---------------
    log("computing content-based related artists (tag cosine)...")
    cat_ids = [aid for aid in universe_ids if str(aid) in artists_out]
    id_to_row = {aid: r for r, aid in enumerate(cat_ids)}
    tag_list = sorted({t for t in at["tag"].unique()})
    tag_to_col = {t: c for c, t in enumerate(tag_list)}

    rows, cols, vals = [], [], []
    sub = at[at["artistID"].isin(id_to_row)]
    for aid, tg, n in zip(sub["artistID"], sub["tag"], sub["n"]):
        rows.append(id_to_row[aid])
        cols.append(tag_to_col[tg])
        vals.append(n)
    from scipy.sparse import csr_matrix  # scipy ships with sklearn

    mat = csr_matrix(
        (vals, (rows, cols)), shape=(len(cat_ids), len(tag_list)), dtype=np.float32
    )
    mat = TfidfTransformer().fit_transform(mat)

    related: dict[str, list[int]] = {}
    # block the cosine to keep memory reasonable
    BLOCK = 512
    for start in range(0, len(cat_ids), BLOCK):
        block = mat[start : start + BLOCK]
        sims = cosine_similarity(block, mat)
        for bi in range(sims.shape[0]):
            ai = start + bi
            order = np.argsort(-sims[bi])
            neigh = [cat_ids[j] for j in order if j != ai][:N_RELATED]
            related[str(cat_ids[ai])] = [int(x) for x in neigh]

    # --- meta -------------------------------------------------------------
    meta = {
        "dataset": "Last.fm HetRec 2011 (hetrec2011-lastfm-2k)",
        "source": "https://grouplens.org/datasets/hetrec-2011/",
        "citation": "Cantador, Brusilovsky, Kuflik. HetRec 2011 @ RecSys 2011.",
        "license": "Non-commercial use.",
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "stats": {
            "users": int(user_artists["userID"].nunique()),
            "artistsTotal": int(len(artists)),
            "artistsInCatalog": len(artists_out),
            "tagsTotal": int(len(tags)),
            "genres": len(genres),
        },
        "method": "non-personalised popularity + content-based tag similarity",
    }

    # --- write ------------------------------------------------------------
    def dump(name: str, obj) -> None:
        path = OUT_DIR / name
        path.write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
        log(f"wrote {name} ({path.stat().st_size // 1024} KB)")

    dump("meta.json", meta)
    dump("genres.json", genres)
    dump("tagTree.json", tag_tree)
    dump("artistsByTag.json", artists_by_tag)
    dump("artists.json", artists_out)
    dump("popular.json", popular)
    dump("related.json", related)
    log("done.")


if __name__ == "__main__":
    main()
