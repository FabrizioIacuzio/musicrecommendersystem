# Week 2 - EDA and preprocessing

Generated: 2026-06-24T22:13:44.988404+00:00

## Dataset shape

- Users: 1,892
- Artists: 17,632
- Listening events: 92,834
- Tags: 11,946
- Tag assignments: 186,479
- Friend edges: 25,434
- User-artist density: 0.002783

## Listening signal

- Total listening weight: 69,183,975
- Median listening weight: 260
- 90th percentile listening weight: 1,387
- Median artists per user: 50
- Median listeners per artist: 1

## Tagging signal

- Artists with tags: 12,523
- Artist tag coverage: 71.02%
- Median tag assignments per user: 20

## Preprocessing split

- Split: leave-one-out by user
- Policy: Hold out one interaction for users with at least two listened artists; avoid holding out artist IDs that would disappear from training.
- Eligible users: 1,884
- Train events: 90,951
- Test events: 1,883
- Test users: 1,883
- Test artists all seen in train: True

## Decision for later weeks

The first collaborative-filtering baseline should train on implicit user-artist listening weights, evaluate on this leave-one-out split, and report precision@k/recall@k plus coverage and novelty so the tree UI does not only reward popularity.
