"""Chord shapes (six frets, low E string first, None = not played) and the small habits of a rhythm section that
every score here uses: the down-and-up strumming hand, palm-muted eighth notes, tom fills."""

SH = {
    'A5': [None, 0, 2, 2, None, None], 'A': [None, 0, 2, 2, 2, 0], 'Asus2': [None, 0, 2, 2, 0, 0], 'Asus4': [None, 0, 2, 2, 3, 0],
    'A/hi': [5, 7, 7, 6, 5, 5], 'A7': [None, 0, 2, 0, 2, 0],
    'B5': [None, 2, 4, 4, None, None], 'B': [None, 2, 4, 4, 4, 2], 'Bm': [None, 2, 4, 4, 3, 2], 'Bsus4': [None, 2, 4, 4, 5, 2], 'B7': [None, 2, 1, 2, 0, 2],
    'C': [None, 3, 2, 0, 1, 0], 'Cadd9': [None, 3, 2, 0, 3, 3], 'C5': [None, 3, 5, 5, None, None],
    'C#m': [None, 4, 6, 6, 5, 4], 'C#5': [None, 4, 6, 6, None, None],
    'D5': [None, 5, 7, 7, None, None], 'D': [None, None, 0, 2, 3, 2], 'Dsus2': [None, None, 0, 2, 3, 0], 'Dsus4': [None, None, 0, 2, 3, 3],
    'D/hi': [None, 5, 7, 7, 7, 5], 'D/A': [None, 0, 0, 2, 3, 2], 'D/F#': [2, None, 0, 2, 3, 2],
    'E5': [0, 2, 2, None, None, None], 'E': [0, 2, 2, 1, 0, 0], 'Esus4': [0, 2, 2, 2, 0, 0], 'Em': [0, 2, 2, 0, 0, 0], 'Em7': [0, 2, 2, 0, 3, 3],
    'E/hi': [None, 7, 9, 9, 9, 7], 'E7': [0, 2, 0, 1, 0, 0], 'E7#9': [None, 7, 6, 7, 8, None],
    'F#m': [2, 4, 4, 2, 2, 2], 'F#5': [2, 4, 4, None, None, None],
    'G5': [3, 5, 5, None, None, None], 'G': [3, 2, 0, 0, 3, 3], 'G/hi': [3, 5, 5, 4, 3, 3], 'G/B': [None, 2, 0, 0, 3, 3],
    'A5/E': [5, 7, 7, None, None, None], 'B5/E': [7, 9, 9, None, None, None],
}


def root_string(shape):
    for s, f in enumerate(shape):
        if f is not None: return s


def chug(part, beat, shape, vel=0.72, pm=1.0, n=2, dur=0.42):
    """One palm-muted eighth: the lowest `n` strings of the shape, picked down, the heel of the hand on the bridge."""
    s0 = root_string(shape)
    part.strum(beat, shape, vel, dur=dur, pm=pm, strings=(s0, s0 + n - 1), spread_ms=4.0)


def strum_bar(part, b0, shape, pattern='D.DU.UDU', vel=0.8, ring=True, accent=(0,), top_only_up=True, bpb=4):
    """A bar of strumming on an eighth-note grid. D down, U up, x a muted scratch, . the hand passes without touching.
    A downstroke on the beat takes all the strings; an upstroke catches the top three or four."""
    step = bpb / len(pattern); s0 = root_string(shape)
    for i, ch in enumerate(pattern):
        if ch == '.': continue
        b = b0 + i * step; v = vel * (1.0 if i in accent else 0.84 if ch == 'D' else 0.7)
        # how long until the hand next touches the strings: a chord rings until then
        nxt = next((j for j in range(i + 1, len(pattern)) if pattern[j] != '.'), len(pattern))
        d = None if ring else (nxt - i) * step * 0.9
        if ch == 'D': part.strum(b, shape, v, dur=d, down=True)
        elif ch == 'U': part.strum(b, shape, v, dur=d, down=False, strings=(max(s0, 2), 5) if top_only_up else None)
        elif ch == 'x': part.strum(b, shape, v * 0.6, dur=0.08, down=True, pm=1.0)


def fill(dr, b0, kind='toms', vel=0.85, grid=0.25):
    """A drum fill starting at beat b0 (the hands alternate; the left is a little lighter)."""
    pats = {
        'toms': ['snare', 'snare', 'tom1', 'tom1', 'tom2', 'tom2', 'tom3', 'tom3'],
        'short': ['snare', 'snare', 'tom2', 'tom3'],
        'snare': ['snare'] * 8,
        'down': ['tom1', 'tom1', 'tom2', 'tom2', 'tom3', 'tom3', 'tom3', 'tom3'],
        'flam4': ['snare', 'tom1', 'tom2', 'tom3'],
    }
    seq = pats[kind]
    for i, d in enumerate(seq):
        v = vel * (0.78 + 0.22 * (i / max(1, len(seq) - 1))) * (1.0 if i % 2 == 0 else 0.86)
        dr.hit(b0 + i * grid, d, min(1.0, v))
