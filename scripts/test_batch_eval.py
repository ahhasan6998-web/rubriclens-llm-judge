import unittest

from batch_eval import accuracy, cohens_kappa, direction, fake_judge, normalize_label


class AgreementMath(unittest.TestCase):
    def test_direction(self):
        self.assertEqual([direction(x) for x in (-3, -1, 0, 2)], ["A", "A", "tie", "B"])

    def test_normalize(self):
        self.assertEqual(normalize_label(" a "), "A")
        self.assertEqual(normalize_label("Tie"), "tie")
        with self.assertRaises(ValueError):
            normalize_label("maybe")

    def test_accuracy(self):
        self.assertAlmostEqual(accuracy(["A", "B", "tie", "A"], ["A", "B", "A", "A"]), 0.75)
        with self.assertRaises(ValueError):
            accuracy([], [])

    def test_kappa_perfect_and_chance(self):
        self.assertAlmostEqual(cohens_kappa(["A", "B", "tie"], ["A", "B", "tie"]), 1.0)
        # Agreement exactly at chance level -> kappa 0
        self.assertAlmostEqual(cohens_kappa(["A", "A", "B", "B"], ["A", "B", "A", "B"]), 0.0)

    def test_kappa_known_value(self):
        # Classic 2x2 example: p_o = 0.7, p_e = 0.5 -> kappa = 0.4
        r1 = ["A"] * 5 + ["B"] * 5
        r2 = ["A"] * 4 + ["B"] + ["A"] * 2 + ["B"] * 3
        self.assertAlmostEqual(cohens_kappa(r1, r2), 0.4)

    def test_kappa_degenerate(self):
        self.assertEqual(cohens_kappa(["A", "A"], ["A", "A"]), 1.0)

    def test_fake_judge(self):
        self.assertEqual(fake_judge({"responseA": "x", "responseB": "x"}), 0)
        self.assertLess(fake_judge({"responseA": "long answer", "responseB": "x"}), 0)


if __name__ == "__main__":
    unittest.main()
