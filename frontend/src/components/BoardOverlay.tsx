interface BoardOverlayProps {
  /** Best move in UCI format e.g. "e2e4" */
  bestMove: string | null;
  /** Board orientation */
  flipped?: boolean;
  /** Size of the board in px (square) */
  boardSize: number;
  /** Show animated arrow */
  animate?: boolean;
}

const FILES = 'abcdefgh';

function squareToXY(square: string, boardSize: number, flipped: boolean): [number, number] {
  const file = FILES.indexOf(square[0]);
  const rank = parseInt(square[1]) - 1;
  const sqSize = boardSize / 8;

  const col = flipped ? 7 - file : file;
  const row = flipped ? rank : 7 - rank;

  return [
    col * sqSize + sqSize / 2,
    row * sqSize + sqSize / 2,
  ];
}

export default function BoardOverlay({ bestMove, flipped = false, boardSize, animate = true }: BoardOverlayProps) {
  if (!bestMove || bestMove === 'None' || bestMove.length < 4) return null;

  const from = bestMove.slice(0, 2);
  const to = bestMove.slice(2, 4);

  const [x1, y1] = squareToXY(from, boardSize, flipped);
  const [x2, y2] = squareToXY(to, boardSize, flipped);

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.sqrt(dx * dx + dy * dy);
  const ux = dx / len;
  const uy = dy / len;

  // Shorten the arrow to not overlap the square center
  const SHRINK = boardSize / 16;
  const ax1 = x1 + ux * SHRINK;
  const ay1 = y1 + uy * SHRINK;
  const ax2 = x2 - ux * SHRINK;
  const ay2 = y2 - uy * SHRINK;

  const sqSize = boardSize / 8;

  return (
    <svg
      className="absolute inset-0 pointer-events-none"
      width={boardSize}
      height={boardSize}
      style={{ zIndex: 10 }}
    >
      <defs>
        <marker id="bm-arrowhead" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 Z" fill="rgba(99,102,241,0.9)" />
        </marker>
        <filter id="bm-glow">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* From square highlight */}
      <rect
        x={squareToXY(from, boardSize, flipped)[0] - sqSize / 2}
        y={squareToXY(from, boardSize, flipped)[1] - sqSize / 2}
        width={sqSize}
        height={sqSize}
        fill="rgba(16, 185, 129, 0.30)"
        rx="2"
      />

      {/* To square highlight */}
      <rect
        x={squareToXY(to, boardSize, flipped)[0] - sqSize / 2}
        y={squareToXY(to, boardSize, flipped)[1] - sqSize / 2}
        width={sqSize}
        height={sqSize}
        fill="rgba(99, 102, 241, 0.35)"
        rx="2"
      />

      {/* Arrow line */}
      <line
        x1={ax1} y1={ay1}
        x2={ax2} y2={ay2}
        stroke="rgba(99,102,241,0.9)"
        strokeWidth="3.5"
        strokeLinecap="round"
        markerEnd="url(#bm-arrowhead)"
        filter="url(#bm-glow)"
        className={animate ? 'move-arrow' : undefined}
      />
    </svg>
  );
}
