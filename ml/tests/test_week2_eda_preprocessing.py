import sys
import unittest
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from week2_eda_preprocessing import build_eda_summary, leave_one_out_split


class Week2EdaPreprocessingTests(unittest.TestCase):
    def test_build_eda_summary_reports_core_counts_and_sparsity(self):
        artists = pd.DataFrame(
            [
                {"id": 10, "name": "A"},
                {"id": 20, "name": "B"},
                {"id": 30, "name": "C"},
            ]
        )
        tags = pd.DataFrame(
            [{"tagID": 1, "tagValue": "rock"}, {"tagID": 2, "tagValue": "pop"}]
        )
        user_artists = pd.DataFrame(
            [
                {"userID": 1, "artistID": 10, "weight": 5},
                {"userID": 1, "artistID": 20, "weight": 7},
                {"userID": 2, "artistID": 20, "weight": 11},
            ]
        )
        tagged = pd.DataFrame(
            [
                {"userID": 1, "artistID": 10, "tagID": 1},
                {"userID": 1, "artistID": 20, "tagID": 2},
                {"userID": 2, "artistID": 20, "tagID": 2},
            ]
        )
        friends = pd.DataFrame([{"userID": 1, "friendID": 2}])

        summary = build_eda_summary(artists, tags, user_artists, tagged, friends)

        self.assertEqual(summary["dataset"]["users"], 2)
        self.assertEqual(summary["dataset"]["artists"], 3)
        self.assertEqual(summary["dataset"]["listening_events"], 3)
        self.assertEqual(summary["dataset"]["tag_assignments"], 3)
        self.assertEqual(summary["dataset"]["friend_edges"], 1)
        self.assertEqual(
            summary["sparsity"]["observed_user_artist_density"], round(3 / 6, 6)
        )
        self.assertEqual(summary["listening_weights"]["total"], 23)
        self.assertEqual(summary["listening_weights"]["median"], 7.0)

    def test_leave_one_out_split_keeps_one_test_row_per_eligible_user(self):
        interactions = pd.DataFrame(
            [
                {"userID": 1, "artistID": 10, "weight": 5},
                {"userID": 1, "artistID": 20, "weight": 7},
                {"userID": 1, "artistID": 30, "weight": 9},
                {"userID": 2, "artistID": 10, "weight": 4},
                {"userID": 2, "artistID": 20, "weight": 8},
                {"userID": 3, "artistID": 99, "weight": 1},
            ]
        )

        train, test = leave_one_out_split(interactions, min_interactions=2, seed=7)

        self.assertEqual(sorted(test["userID"].tolist()), [1, 2])
        self.assertEqual(len(train[train["userID"] == 1]), 2)
        self.assertEqual(len(train[train["userID"] == 2]), 1)
        self.assertEqual(len(train[train["userID"] == 3]), 1)
        self.assertTrue(set(test["artistID"]).issubset(set(train["artistID"])))


if __name__ == "__main__":
    unittest.main()
