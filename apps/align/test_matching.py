import unittest

from matching import Heard, align_lines, language_of, readable, tokens


def heard(*pairs):
    return [Heard(text, start) for text, start in pairs]


class Readable(unittest.TestCase):
    def test_lyrics_in_another_script_are_not_placed(self):
        self.assertFalse(readable(["夜に駆ける", "沈むように溶けてゆくように"]))
        self.assertFalse(readable(["밤이 깊었네", "잠들지 못하고", "oh"]))

    def test_a_few_words_of_another_script_do_not_stop_the_rest(self):
        self.assertTrue(readable(["La ville dort", "夜", "Je reste là"]))
        self.assertTrue(readable(["Tokyo 東京", "Stay with me"]))


class AlignLines(unittest.TestCase):
    def test_every_line_heard(self):
        times, doubts = align_lines(
            ["La ville dort", "Je reste là"],
            heard(("la", 10.0), ("ville", 10.4), ("dort", 10.9), ("je", 14.2), ("reste", 14.5), ("la", 15.0)),
            60,
        )
        self.assertEqual(times, [10000, 14200])
        self.assertEqual(doubts, [])

    def test_repeated_chorus_lands_on_its_own_repetition(self):
        times, _ = align_lines(
            ["Reste encore", "La nuit tombe", "Reste encore"],
            heard(("reste", 10), ("encore", 10.5), ("la", 20), ("nuit", 20.3), ("tombe", 20.6), ("reste", 30), ("encore", 30.5)),
            60,
        )
        self.assertEqual(times, [10000, 20000, 30000])

    def test_first_words_missed_start_a_little_earlier(self):
        times, doubts = align_lines(["Oh la ville dort"], heard(("ville", 12.0), ("dort", 12.5)), 60)
        self.assertEqual(times, [11200])
        self.assertEqual(doubts, [])

    def test_unheard_line_is_spread_and_flagged(self):
        times, doubts = align_lines(
            ["Un deux", "Trois quatre", "Cinq six"],
            heard(("un", 10), ("deux", 10.5), ("cinq", 20), ("six", 20.5)),
            60,
        )
        self.assertEqual(times, [10000, 15000, 20000])
        self.assertEqual(doubts, [1])

    def test_nothing_heard(self):
        times, doubts = align_lines(["Un", "Deux"], [], 30)
        self.assertEqual(times, [0, 15000])
        self.assertEqual(doubts, [0, 1])

    def test_last_lines_unheard_stay_within_the_track(self):
        times, doubts = align_lines(["Un deux", "Trois", "Quatre"], heard(("un", 28), ("deux", 28.5)), 29)
        self.assertEqual(times[0], 28000)
        self.assertTrue(28000 <= times[1] <= times[2] <= 29000)
        self.assertEqual(doubts, [1, 2])


class Helpers(unittest.TestCase):
    def test_tokens(self):
        self.assertEqual(tokens("L'été, encore !"), ["l", "ete", "encore"])

    def test_language_of(self):
        self.assertEqual(language_of(["Je reste dans la nuit", "et tu es là pour moi"]), "fr")
        self.assertEqual(language_of(["You and me in the night", "is it my time"]), "en")
        self.assertIsNone(language_of(["Ooh", "Yeah"]))


if __name__ == "__main__":
    unittest.main()
