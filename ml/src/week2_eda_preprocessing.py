"""
Week 2 EDA and preprocessing for the Last.fm music recommender project.

This script keeps the raw HetRec files local, computes aggregate EDA evidence,
and records the preprocessing split design that later recommender methods can
reuse. It intentionally writes only summary artifacts, not row-level train/test
files, so the repo avoids redistributing the raw non-commercial dataset.

Run from repo root:
  C:\\Users\\fabri\\micromamba\\python.exe ml\\src\\week2_eda_preprocessing.py
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = ROOT / "data" / "hetrec2011-lastfm-2k"
OUT_DIR = ROOT / "ml" / "export"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def read_dat(name: str) -> pd.DataFrame:
    return pd.read_csv(
        DATA_DIR / name,
        sep="\t",
        encoding="utf-8",
        encoding_errors="replace",
        on_bad_lines="skip",
    )


def _quantiles(series: pd.Series) -> dict[str, float]:
    qs = series.quantile([0.25, 0.5, 0.75, 0.9, 0.99])
    return {
        "p25": round(float(qs.loc[0.25]), 3),
        "median": round(float(qs.loc[0.5]), 3),
        "p75": round(float(qs.loc[0.75]), 3),
        "p90": round(float(qs.loc[0.9]), 3),
        "p99": round(float(qs.loc[0.99]), 3),
    }


def build_eda_summary(
    artists: pd.DataFrame,
    tags: pd.DataFrame,
    user_artists: pd.DataFrame,
    tagged: pd.DataFrame,
    friends: pd.DataFrame,
) -> dict:
    users = int(user_artists["userID"].nunique())
    artist_count = int(len(artists))
    listening_events = int(len(user_artists))
    possible_events = users * artist_count

    per_user = user_artists.groupby("userID")["artistID"].nunique()
    per_artist = user_artists.groupby("artistID")["userID"].nunique()
    weights = user_artists["weight"]
    tagged_artist_coverage = tagged["artistID"].nunique() / artist_count

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "dataset": {
            "users": users,
            "artists": artist_count,
            "listening_events": listening_events,
            "tags": int(len(tags)),
            "tag_assignments": int(len(tagged)),
            "friend_edges": int(len(friends)),
        },
        "sparsity": {
            "possible_user_artist_pairs": int(possible_events),
            "observed_user_artist_density": round(
                listening_events / possible_events if possible_events else 0.0, 6
            ),
        },
        "listening_weights": {
            "total": int(weights.sum()),
            "mean": round(float(weights.mean()), 3),
            "median": float(weights.median()),
            "max": int(weights.max()),
            **_quantiles(weights),
        },
        "profile_lengths": {
            "artists_per_user": _quantiles(per_user),
            "listeners_per_artist": _quantiles(per_artist),
        },
        "tagging": {
            "artists_with_at_least_one_tag": int(tagged["artistID"].nunique()),
            "artist_tag_coverage": round(float(tagged_artist_coverage), 6),
            "tag_assignments_per_user": _quantiles(
                tagged.groupby("userID")["tagID"].size()
            ),
        },
    }


def leave_one_out_split(
    interactions: pd.DataFrame,
    *,
    min_interactions: int = 2,
    seed: int = 42,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Hold out one interaction per eligible user while avoiding item cold-start."""
    remaining_item_counts = interactions["artistID"].value_counts().to_dict()
    rng = np.random.default_rng(seed)
    test_indices: list[int] = []

    for _user_id, group in interactions.sort_values(["userID", "artistID"]).groupby(
        "userID", sort=True
    ):
        if len(group) < min_interactions:
            continue
        candidates = group[
            group["artistID"].map(
                lambda artist_id: remaining_item_counts[artist_id] > 1
            )
        ]
        if candidates.empty:
            continue
        chosen_idx = int(rng.choice(candidates.index.to_numpy()))
        chosen_artist = int(interactions.loc[chosen_idx, "artistID"])
        remaining_item_counts[chosen_artist] -= 1
        test_indices.append(chosen_idx)

    test = interactions.loc[test_indices].sort_values(["userID", "artistID"])
    train = interactions.drop(index=test_indices).sort_values(["userID", "artistID"])
    return train.reset_index(drop=True), test.reset_index(drop=True)


def build_preprocessing_summary(
    interactions: pd.DataFrame,
    train: pd.DataFrame,
    test: pd.DataFrame,
) -> dict:
    eligible_users = int(
        (interactions.groupby("userID")["artistID"].size() >= 2).sum()
    )
    return {
        "split": "leave-one-out by user",
        "policy": (
            "Hold out one interaction for users with at least two listened artists; "
            "avoid holding out artist IDs that would disappear from training."
        ),
        "min_interactions_per_test_user": 2,
        "seed": 42,
        "eligible_users": eligible_users,
        "train_events": int(len(train)),
        "test_events": int(len(test)),
        "test_users": int(test["userID"].nunique()),
        "train_users": int(train["userID"].nunique()),
        "train_artists": int(train["artistID"].nunique()),
        "test_artists_seen_in_train": bool(
            set(test["artistID"]).issubset(set(train["artistID"]))
        ),
    }


def render_markdown(summary: dict) -> str:
    dataset = summary["eda"]["dataset"]
    sparsity = summary["eda"]["sparsity"]
    weights = summary["eda"]["listening_weights"]
    profile = summary["eda"]["profile_lengths"]
    tagging = summary["eda"]["tagging"]
    prep = summary["preprocessing"]

    return "\n".join(
        [
            "# Week 2 - EDA and preprocessing",
            "",
            f"Generated: {summary['eda']['generated_at']}",
            "",
            "## Dataset shape",
            "",
            f"- Users: {dataset['users']:,}",
            f"- Artists: {dataset['artists']:,}",
            f"- Listening events: {dataset['listening_events']:,}",
            f"- Tags: {dataset['tags']:,}",
            f"- Tag assignments: {dataset['tag_assignments']:,}",
            f"- Friend edges: {dataset['friend_edges']:,}",
            f"- User-artist density: {sparsity['observed_user_artist_density']:.6f}",
            "",
            "## Listening signal",
            "",
            f"- Total listening weight: {weights['total']:,}",
            f"- Median listening weight: {weights['median']:,.0f}",
            f"- 90th percentile listening weight: {weights['p90']:,.0f}",
            f"- Median artists per user: {profile['artists_per_user']['median']:,.0f}",
            f"- Median listeners per artist: {profile['listeners_per_artist']['median']:,.0f}",
            "",
            "## Tagging signal",
            "",
            f"- Artists with tags: {tagging['artists_with_at_least_one_tag']:,}",
            f"- Artist tag coverage: {tagging['artist_tag_coverage']:.2%}",
            f"- Median tag assignments per user: {tagging['tag_assignments_per_user']['median']:,.0f}",
            "",
            "## Preprocessing split",
            "",
            f"- Split: {prep['split']}",
            f"- Policy: {prep['policy']}",
            f"- Eligible users: {prep['eligible_users']:,}",
            f"- Train events: {prep['train_events']:,}",
            f"- Test events: {prep['test_events']:,}",
            f"- Test users: {prep['test_users']:,}",
            f"- Test artists all seen in train: {prep['test_artists_seen_in_train']}",
            "",
            "## Decision for later weeks",
            "",
            "The first collaborative-filtering baseline should train on implicit "
            "user-artist listening weights, evaluate on this leave-one-out split, "
            "and report precision@k/recall@k plus coverage and novelty so the "
            "tree UI does not only reward popularity.",
            "",
        ]
    )


def main() -> None:
    artists = read_dat("artists.dat")
    tags = read_dat("tags.dat")
    user_artists = read_dat("user_artists.dat")
    tagged = read_dat("user_taggedartists.dat")
    friends = read_dat("user_friends.dat")

    train, test = leave_one_out_split(user_artists, seed=42)
    summary = {
        "eda": build_eda_summary(artists, tags, user_artists, tagged, friends),
        "preprocessing": build_preprocessing_summary(user_artists, train, test),
    }

    json_path = OUT_DIR / "week2_eda_preprocessing_summary.json"
    md_path = OUT_DIR / "week2_eda_preprocessing_summary.md"
    json_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    md_path.write_text(render_markdown(summary), encoding="utf-8")
    print(f"wrote {json_path.relative_to(ROOT)}")
    print(f"wrote {md_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
