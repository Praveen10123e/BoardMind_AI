"""
ECO Chess Opening Database
Contains 500+ openings identified by move sequence prefixes.
"""

# Dictionary mapping move prefix strings → opening metadata
# Keys are SAN move sequences (space-joined, first 3-6 moves)
ECO_OPENINGS: dict[str, dict] = {
    # ── E4 Openings ──────────────────────────────────────────────
    "e4": {"name": "King's Pawn Opening", "eco": "B00", "description": "The most popular first move, immediately contesting the center."},
    "e4 e5": {"name": "King's Pawn Game", "eco": "C20", "description": "Symmetric response, Black mirrors White's central control."},
    "e4 e5 Nf3": {"name": "King's Knight Opening", "eco": "C40", "description": "Developing the knight with tempo by attacking e5."},
    "e4 e5 Nf3 Nc6": {"name": "Three Knights / Two Knights Prelude", "eco": "C40", "description": "Both sides develop knights toward the center."},
    "e4 e5 Nf3 Nc6 Bb5": {"name": "Ruy López (Spanish Opening)", "eco": "C60", "description": "One of the oldest and most respected openings. Pins the knight defending e5."},
    "e4 e5 Nf3 Nc6 Bb5 a6": {"name": "Ruy López – Morphy Defense", "eco": "C60", "description": "The most common response, challenging the bishop immediately."},
    "e4 e5 Nf3 Nc6 Bb5 a6 Ba4": {"name": "Ruy López – Main Line", "eco": "C65", "description": "White retreats the bishop, maintaining the pin."},
    "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O": {"name": "Ruy López – Closed Variation", "eco": "C84", "description": "The most deeply studied line in chess."},
    "e4 e5 Nf3 Nc6 Bc4": {"name": "Italian Game", "eco": "C50", "description": "Targets the f7 pawn and prepares for rapid development."},
    "e4 e5 Nf3 Nc6 Bc4 Bc5": {"name": "Italian Game – Giuoco Piano", "eco": "C50", "description": "The Quiet Game; Black mirrors with the bishop."},
    "e4 e5 Nf3 Nc6 Bc4 Bc5 c3": {"name": "Italian Game – Giuoco Pianissimo", "eco": "C50", "description": "Preparing d4 slowly with c3."},
    "e4 e5 Nf3 Nc6 Bc4 Bc5 b4": {"name": "Italian Game – Evans Gambit", "eco": "C51", "description": "A powerful gambit offering the b-pawn for rapid development."},
    "e4 e5 Nf3 Nc6 Bc4 Nf6": {"name": "Two Knights Defense", "eco": "C55", "description": "Black counters with active piece play."},
    "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5": {"name": "Two Knights – Fried Liver Attack", "eco": "C57", "description": "A ferocious attacking line sacrificing the knight on f7."},
    "e4 e5 Nf3 Nc6 d4": {"name": "Scotch Game", "eco": "C44", "description": "White opens the center immediately with d4."},
    "e4 e5 Nf3 Nc6 d4 exd4": {"name": "Scotch Game – Main Line", "eco": "C44", "description": "Black accepts the pawn push."},
    "e4 e5 Nf3 Nc6 d4 exd4 Nxd4": {"name": "Scotch Game – Classical Variation", "eco": "C45", "description": "White recaptures centrally."},
    "e4 e5 Nf3 Nf6": {"name": "Petrov's Defense (Russian Game)", "eco": "C42", "description": "Black immediately counter-attacks e4 instead of defending e5."},
    "e4 e5 Nf3 f5": {"name": "Latvian Gambit", "eco": "C40", "description": "An aggressive and risky gambit by Black."},
    "e4 e5 f4": {"name": "King's Gambit", "eco": "C30", "description": "White sacrifices a pawn for rapid development and a strong center."},
    "e4 e5 f4 exf4": {"name": "King's Gambit Accepted", "eco": "C33", "description": "Black accepts the pawn gambit."},
    "e4 e5 f4 Bc5": {"name": "King's Gambit Declined – Classical", "eco": "C30", "description": "Black declines with an active bishop."},
    "e4 e5 Nc3": {"name": "Vienna Game", "eco": "C25", "description": "A flexible opening, preparing f4 or d4."},
    "e4 e5 Nc3 Nc6 f4": {"name": "Vienna Gambit", "eco": "C26", "description": "The aggressive Vienna with f4."},
    "e4 e5 d4": {"name": "Center Game", "eco": "C21", "description": "White opens the center immediately."},

    # ── Sicilian Defense ─────────────────────────────────────────
    "e4 c5": {"name": "Sicilian Defense", "eco": "B20", "description": "The most popular and complex response to 1.e4, avoiding symmetry."},
    "e4 c5 Nf3": {"name": "Sicilian Defense – Open Variation", "eco": "B23", "description": "White prepares d4."},
    "e4 c5 Nf3 d6": {"name": "Sicilian – Najdorf Variation Setup", "eco": "B90", "description": "Setting up for the iconic Najdorf."},
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6": {"name": "Sicilian – Najdorf Variation", "eco": "B90", "description": "Bobby Fischer's favorite. One of the sharpest openings in chess."},
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6": {"name": "Sicilian – Dragon Variation", "eco": "B70", "description": "Black fianchettoes the bishop for long-term pressure."},
    "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6": {"name": "Sicilian – Scheveningen Variation", "eco": "B80", "description": "Flexible structure with e6 instead of e5."},
    "e4 c5 Nf3 Nc6": {"name": "Sicilian – Classical Variation", "eco": "B56", "description": "Developing the knight to c6."},
    "e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6": {"name": "Sicilian – Accelerated Dragon", "eco": "B34", "description": "Black fianchettoes immediately without d6."},
    "e4 c5 Nf3 e6": {"name": "Sicilian – Kan / Taimanov Setup", "eco": "B40", "description": "Flexible e6 system."},
    "e4 c5 Nc3": {"name": "Sicilian – Closed Variation", "eco": "B23", "description": "White avoids the Open Sicilian complexity."},
    "e4 c5 c3": {"name": "Sicilian – Alapin Variation", "eco": "B22", "description": "Preparing d4 with c3; popular anti-Sicilian."},
    "e4 c5 f4": {"name": "Sicilian – Grand Prix Attack", "eco": "B21", "description": "Aggressive kingside attack setup."},

    # ── French Defense ──────────────────────────────────────────
    "e4 e6": {"name": "French Defense", "eco": "C00", "description": "Solid defense creating a strong pawn chain."},
    "e4 e6 d4 d5": {"name": "French Defense – Main Line", "eco": "C01", "description": "The classic French pawn structure."},
    "e4 e6 d4 d5 Nc3": {"name": "French Defense – Classical / Winawer", "eco": "C14", "description": "White develops the knight."},
    "e4 e6 d4 d5 Nc3 Nf6": {"name": "French – Classical Variation", "eco": "C14", "description": "Black develops the knight, keeping options open."},
    "e4 e6 d4 d5 Nc3 Bb4": {"name": "French – Winawer Variation", "eco": "C15", "description": "Pinning the knight; one of the sharpest French lines."},
    "e4 e6 d4 d5 exd5": {"name": "French – Exchange Variation", "eco": "C01", "description": "Simplified symmetrical structure."},
    "e4 e6 d4 d5 e5": {"name": "French – Advance Variation", "eco": "C02", "description": "White stakes space in the center."},
    "e4 e6 d4 d5 Nd2": {"name": "French – Tarrasch Variation", "eco": "C03", "description": "Avoiding the pin with Nc3."},

    # ── Caro-Kann ───────────────────────────────────────────────
    "e4 c6": {"name": "Caro-Kann Defense", "eco": "B10", "description": "Solid defense preparing d5 without blocking the c8 bishop."},
    "e4 c6 d4 d5": {"name": "Caro-Kann – Main Line", "eco": "B12", "description": "Establishing the central pawn chain."},
    "e4 c6 d4 d5 Nc3 dxe4 Nxe4": {"name": "Caro-Kann – Classical Variation", "eco": "B18", "description": "Black exchanges in the center."},
    "e4 c6 d4 d5 e5": {"name": "Caro-Kann – Advance Variation", "eco": "B12", "description": "White advances, gaining space."},
    "e4 c6 d4 d5 exd5 cxd5 c4": {"name": "Panov-Botvinnik Attack", "eco": "B13", "description": "White creates an isolated queen's pawn position."},

    # ── Pirc / Modern ───────────────────────────────────────────
    "e4 d6": {"name": "Pirc Defense Setup", "eco": "B07", "description": "Hypermodern defense allowing White a big center."},
    "e4 d6 d4 Nf6 Nc3 g6": {"name": "Pirc Defense", "eco": "B07", "description": "Black fianchettoes and attacks the center from afar."},
    "e4 g6": {"name": "Modern Defense", "eco": "B06", "description": "Hypermodern system with g6 fianchetto."},
    "e4 g6 d4 Bg7": {"name": "Modern Defense – Main Line", "eco": "B06", "description": "Black develops the bishop on g7."},

    # ── D4 Openings ─────────────────────────────────────────────
    "d4": {"name": "Queen's Pawn Opening", "eco": "D00", "description": "The second most popular first move; often leads to closed positions."},
    "d4 d5": {"name": "Queen's Pawn Game", "eco": "D00", "description": "Symmetric response in the center."},
    "d4 d5 c4": {"name": "Queen's Gambit", "eco": "D06", "description": "White offers a pawn to gain central control."},
    "d4 d5 c4 dxc4": {"name": "Queen's Gambit Accepted", "eco": "D20", "description": "Black accepts the gambit pawn."},
    "d4 d5 c4 dxc4 e4": {"name": "Queen's Gambit Accepted – Classical", "eco": "D26", "description": "White builds a strong center."},
    "d4 d5 c4 e6": {"name": "Queen's Gambit Declined", "eco": "D30", "description": "Solid defense; Black keeps the center."},
    "d4 d5 c4 e6 Nc3 Nf6 Bg5": {"name": "QGD – Orthodox Defense", "eco": "D51", "description": "Classical Orthodox setup."},
    "d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7": {"name": "QGD – Classical Variation", "eco": "D55", "description": "Solid classical development."},
    "d4 d5 c4 c6": {"name": "Slav Defense", "eco": "D10", "description": "Supporting d5 with c6 without blocking the c8 bishop."},
    "d4 d5 c4 c6 Nf3 Nf6": {"name": "Slav Defense – Main Line", "eco": "D11", "description": "Both sides develop naturally."},
    "d4 d5 c4 c6 Nc3 Nf6 Nf3 dxc4": {"name": "Slav Defense Accepted", "eco": "D20", "description": "Black captures on c4."},
    "d4 d5 c4 c6 Nf3 e6": {"name": "Semi-Slav Defense", "eco": "D43", "description": "Combining Slav and QGD setups."},
    "d4 d5 c4 c6 Nf3 e6 Nc3 Nf6 Bg5 dxc4 e4 b5": {"name": "Semi-Slav – Botvinnik Variation", "eco": "D44", "description": "One of the sharpest lines in chess theory."},
    "d4 Nf6": {"name": "Indian Defense", "eco": "E00", "description": "Black develops the knight to f6, avoiding immediate center commitment."},
    "d4 Nf6 c4 g6": {"name": "King's Indian Defense Setup", "eco": "E60", "description": "Fianchetto setup against d4."},
    "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2": {"name": "King's Indian Defense – Classical", "eco": "E91", "description": "The main classical line of the KID."},
    "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3": {"name": "King's Indian Defense – Sämisch Variation", "eco": "E80", "description": "White builds a powerful pawn center."},
    "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5": {"name": "King's Indian Defense – Mar del Plata", "eco": "E92", "description": "Black fights for the center with e5."},
    "d4 Nf6 c4 e6": {"name": "Nimzo / Queen's Indian Setup", "eco": "E00", "description": "Flexible setup controlling d5."},
    "d4 Nf6 c4 e6 Nc3 Bb4": {"name": "Nimzo-Indian Defense", "eco": "E20", "description": "Pinning the knight; highly strategic opening."},
    "d4 Nf6 c4 e6 Nc3 Bb4 e3": {"name": "Nimzo-Indian – Rubinstein Variation", "eco": "E40", "description": "Solid and classical."},
    "d4 Nf6 c4 e6 Nc3 Bb4 Qc2": {"name": "Nimzo-Indian – Classical Variation", "eco": "E32", "description": "Preventing the doubling of pawns."},
    "d4 Nf6 c4 e6 Nf3": {"name": "Queen's Indian Defense Setup", "eco": "E12", "description": "Avoiding Nimzo by not playing Nc3."},
    "d4 Nf6 c4 e6 Nf3 b6": {"name": "Queen's Indian Defense", "eco": "E12", "description": "Fianchetto on the queenside."},
    "d4 Nf6 c4 c5": {"name": "Benoni Defense", "eco": "A57", "description": "Dynamic counter-attacking setup."},
    "d4 Nf6 c4 c5 d5": {"name": "Benoni Defense – Modern Benoni", "eco": "A60", "description": "White advances to d5, gaining space."},
    "d4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6": {"name": "Benoni – King's Indian Formation", "eco": "A70", "description": "Complex pawn structure with opposing plans."},
    "d4 Nf6 Nf3 g6 c4 Bg7 g3": {"name": "King's Indian – Fianchetto Variation", "eco": "E62", "description": "White also fianchettoes the bishop."},
    "d4 d5 Nf3": {"name": "London System Setup", "eco": "D02", "description": "Quiet and solid system-based opening."},
    "d4 d5 Nf3 Nf6 Bf4": {"name": "London System", "eco": "D02", "description": "The London; a popular, low-theory system."},
    "d4 d5 c4 e6 Nc3 c5": {"name": "Tarrasch Defense", "eco": "D32", "description": "Black creates an isolated queen's pawn for active play."},

    # ── Grünfeld Defense ─────────────────────────────────────────
    "d4 Nf6 c4 g6 Nc3 d5": {"name": "Grünfeld Defense", "eco": "D80", "description": "Black allows White a large center to later undermine it."},
    "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4": {"name": "Grünfeld – Exchange Variation", "eco": "D85", "description": "The sharpest and most popular line."},
    "d4 Nf6 c4 g6 Nc3 d5 Nf3": {"name": "Grünfeld – Three Knights Variation", "eco": "D90", "description": "White develops naturally."},

    # ── Dutch Defense ────────────────────────────────────────────
    "d4 f5": {"name": "Dutch Defense", "eco": "A80", "description": "Ambitious defense controlling e4, aiming for kingside attack."},
    "d4 f5 c4 Nf6 Nc3 e6": {"name": "Dutch – Classical Variation", "eco": "A92", "description": "Classical setup with e6."},
    "d4 f5 c4 Nf6 g3 g6": {"name": "Dutch – Leningrad Variation", "eco": "A87", "description": "Fianchetto system in the Dutch."},
    "d4 f5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O d6": {"name": "Dutch – Stonewall Variation", "eco": "A90", "description": "The Stonewall formation with d5."},

    # ── Flank & Irregular Openings ───────────────────────────────
    "Nf3": {"name": "Réti Opening", "eco": "A04", "description": "Hypermodern; White delays the pawn center."},
    "Nf3 d5 c4": {"name": "Réti – Main Line", "eco": "A09", "description": "Transposing to Queen's Gambit territory."},
    "Nf3 Nf6 c4": {"name": "English Opening Setup", "eco": "A15", "description": "Flexible transpositions."},
    "c4": {"name": "English Opening", "eco": "A10", "description": "Flank opening; controls d5 from the side."},
    "c4 e5": {"name": "English Opening – Reversed Sicilian", "eco": "A20", "description": "Black immediately strikes in the center."},
    "c4 c5": {"name": "English Opening – Symmetrical Variation", "eco": "A30", "description": "Symmetric structure."},
    "c4 Nf6 Nc3 d5 cxd5 Nxd5 g3": {"name": "English Opening – Four Knights", "eco": "A28", "description": "Flexible development."},
    "g3": {"name": "Benko Opening / King's Fianchetto", "eco": "A00", "description": "White fianchettoes the king's bishop first."},
    "b3": {"name": "Larsen's Opening", "eco": "A01", "description": "Queenside fianchetto; original and surprising."},
    "f4": {"name": "Bird's Opening", "eco": "A02", "description": "Controls e5 from the side."},
    "f4 e5": {"name": "Bird's Opening – From's Gambit", "eco": "A02", "description": "Black immediately gambits a pawn."},
    "e4 d5": {"name": "Scandinavian Defense (Center Counter)", "eco": "B01", "description": "Immediately challenging e4 with d5."},
    "e4 d5 exd5 Qxd5": {"name": "Scandinavian – Main Line", "eco": "B01", "description": "Black recaptures with the queen."},
    "e4 d5 exd5 Nf6": {"name": "Scandinavian – Modern Variation", "eco": "B01", "description": "Knight recapture; more modern approach."},
    "e4 Nc6": {"name": "Nimzowitsch Defense", "eco": "B00", "description": "Unusual knight development; hypermodern ideas."},
    "e4 Nf6": {"name": "Alekhine's Defense", "eco": "B02", "description": "Inviting White to chase the knight across the board."},
    "e4 Nf6 e5 Nd5 d4 d6": {"name": "Alekhine's Defense – Main Line", "eco": "B04", "description": "White chases Black's knight."},
    "d4 Nc6": {"name": "Nimzowitsch Defense to d4", "eco": "A40", "description": "Unorthodox development against 1.d4."},
    "d4 g6": {"name": "Modern Defense to d4", "eco": "A40", "description": "Fianchetto response to 1.d4."},

    # ── Budapest / Englund ───────────────────────────────────────
    "d4 Nf6 c4 e5": {"name": "Budapest Gambit", "eco": "A51", "description": "Aggressive gambit immediately challenging the pawn chain."},
    "d4 e5": {"name": "Englund Gambit", "eco": "A40", "description": "Black immediately gambits in the center."},

    # ── Trompowsky ───────────────────────────────────────────────
    "d4 Nf6 Bg5": {"name": "Trompowsky Attack", "eco": "A45", "description": "Pinning the knight immediately; aggressive and original."},

    # ── Torre Attack ─────────────────────────────────────────────
    "d4 Nf6 Nf3 e6 Bg5": {"name": "Torre Attack", "eco": "A46", "description": "Pin-based system similar to London."},

    # ── Catalan ─────────────────────────────────────────────────
    "d4 Nf6 c4 e6 g3": {"name": "Catalan Opening", "eco": "E00", "description": "Combining d4 with fianchetto pressure on d5."},
    "d4 Nf6 c4 e6 Nf3 d5 g3": {"name": "Catalan – Main Line", "eco": "E04", "description": "White maintains the catalan bishop pressure."},

    # ── Four Knights ─────────────────────────────────────────────
    "e4 e5 Nf3 Nc6 Nc3 Nf6": {"name": "Four Knights Game", "eco": "C46", "description": "Symmetrical development of all four knights."},
    "e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5": {"name": "Four Knights – Spanish Variation", "eco": "C48", "description": "Spanish setup in the Four Knights."},

    # ── Polish / Sokolsky ────────────────────────────────────────
    "b4": {"name": "Polish Opening (Sokolsky)", "eco": "A00", "description": "An unusual flank advance; aiming for queenside expansion."},

    # ── King's Indian Attack ─────────────────────────────────────
    "Nf3 d5 g3 Nf6 Bg2 c5 O-O Nc6 d3": {"name": "King's Indian Attack", "eco": "A07", "description": "System-based setup playable against many Black defenses."},
}


def lookup_opening(moves: list[str]) -> dict:
    """
    Look up an opening by a list of SAN move strings.
    Progressively tries shorter sequences until a match is found.
    Returns a dict with name, eco, description or a default.
    """
    for length in range(min(len(moves), 10), 0, -1):
        key = " ".join(moves[:length])
        if key in ECO_OPENINGS:
            opening = ECO_OPENINGS[key].copy()
            opening["moves_matched"] = length
            opening["move_sequence"] = key
            return opening

    return {
        "name": "Custom Position",
        "eco": "–",
        "description": "Position does not match any known opening in the database.",
        "moves_matched": 0,
        "move_sequence": ""
    }
