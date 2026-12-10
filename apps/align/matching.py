"""Places known lyric lines on the words Whisper heard, without any model: pure and testable."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from difflib import SequenceMatcher

# A line whose words were mostly not heard is flagged for the admin to check.
SURE_RATIO = 0.5
# Spread given to lines no word could place, in seconds per word.
SECONDS_PER_WORD = 0.4


@dataclass(frozen=True)
class Heard:
    text: str
    start: float


def tokens(text: str) -> list[str]:
    """Lower case words without accents or punctuation: "L'été !" gives ["l", "ete"]."""
    plain = unicodedata.normalize("NFKD", text.lower())
    plain = "".join(c for c in plain if not unicodedata.combining(c))
    return re.findall(r"[a-z0-9]+", plain)


def readable(lines: list[str]) -> bool:
    """Whether the matching can compare these lyrics to what is heard: it reads Latin letters
    and digits only, so Japanese, Korean or Arabic lines hold no word for it. Placing them
    would only spread them evenly, a made-up timing nothing flags."""
    return sum(1 for line in lines if tokens(line)) * 2 >= len(lines)


def align_lines(lines: list[str], heard: list[Heard], duration: float) -> tuple[list[int], list[int]]:
    """Start of each line in milliseconds, and the indexes of the lines to check.

    The lyrics and the heard words are matched as two sequences, so a repeated chorus lands on
    its own repetition, and the times always go forward.
    """
    words: list[tuple[int, str]] = [(i, t) for i, line in enumerate(lines) for t in tokens(line)]
    heard_words: list[tuple[float, str]] = [(h.start, t) for h in heard for t in tokens(h.text)]
    matcher = SequenceMatcher(None, [t for _, t in words], [t for _, t in heard_words], autojunk=False)

    first: dict[int, tuple[int, float]] = {}  # line -> (position of its first matched word, time)
    matched = [0] * len(lines)
    for block in matcher.get_matching_blocks():
        for k in range(block.size):
            line = words[block.a + k][0]
            matched[line] += 1
            if line not in first:
                position = block.a + k - next(p for p, (l, _) in enumerate(words) if l == line)
                first[line] = (position, heard_words[block.b + k][0])

    counts = [max(1, len(tokens(line))) for line in lines]
    starts: list[float | None] = [None] * len(lines)
    for line, (position, time) in first.items():
        # The words before the first heard one were sung just before it.
        starts[line] = max(0.0, time - position * SECONDS_PER_WORD)
    doubts = [i for i in range(len(lines)) if matched[i] / counts[i] < SURE_RATIO]

    _fill_gaps(starts, counts, duration)
    times = [round((s or 0.0) * 1000) for s in starts]
    for i in range(1, len(times)):
        times[i] = max(times[i], times[i - 1])
    return times, doubts


def _fill_gaps(starts: list[float | None], counts: list[int], duration: float) -> None:
    """Spreads the lines no word placed between their placed neighbours, by number of words."""
    i = 0
    while i < len(starts):
        if starts[i] is not None:
            i += 1
            continue
        j = i
        while j < len(starts) and starts[j] is None:
            j += 1
        before = starts[i - 1] if i > 0 else None
        after = starts[j] if j < len(starts) else None
        words_between = sum(counts[i:j])
        if before is None and after is None:
            before, after = 0.0, max(duration, words_between * SECONDS_PER_WORD)
        elif before is None:
            before = max(0.0, (after or 0.0) - words_between * SECONDS_PER_WORD)
        elif after is None:
            after = min(duration, before + (words_between + counts[i - 1]) * SECONDS_PER_WORD)
        span = max(0.0, (after or 0.0) - before)
        previous_words = counts[i - 1] if i > 0 and starts[i - 1] is not None else 0
        total = previous_words + words_between
        done = previous_words
        for k in range(i, j):
            starts[k] = before + span * done / max(1, total)
            done += counts[k]
        i = j


STOPWORDS = {
    "fr": set("le la les et je tu il elle de des un une que qui pas est dans pour sur mon ma mes ton ta tes nous vous ce cette au aux du".split()),
    "en": set("the and you i me my to of in is it your we be on that this for with are was".split()),
    "es": set("el los las y que en se del por con no una su para es mi te yo pero como".split()),
}


def language_of(lines: list[str]) -> str | None:
    """The language the lyrics are written in, from their most common words, or None if unsure."""
    words = [t for line in lines for t in tokens(line)]
    scores = {code: sum(w in common for w in words) for code, common in STOPWORDS.items()}
    code, score = max(scores.items(), key=lambda item: item[1])
    return code if score >= 3 and list(scores.values()).count(score) == 1 else None
