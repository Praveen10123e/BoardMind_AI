import { useMemo } from 'react';

interface EvaluationGraphProps {
  /** List of centipawn evaluations (positive = white advantage) */
  evaluations: number[];
  /** List of move labels e.g. ['e4', 'e5', 'Nf3'] */
  moves?: string[];
  height?: number;
}

const BLUNDER_THRESHOLD = 2.0; // centipawns swing

export default function EvaluationGraph({ evaluations, moves = [], height = 100 }: EvaluationGraphProps) {
  const W = 100; // viewBox width
  const H = height;
  const PAD = 4;
  const CLAMP = 10; // max centipawn display range

  const points = useMemo(() => {
    if (evaluations.length === 0) return [];
    const n = evaluations.length;
    return evaluations.map((e, i) => {
      const x = PAD + (i / Math.max(n - 1, 1)) * (W - PAD * 2);
      const clamped = Math.max(-CLAMP, Math.min(CLAMP, e));
      const y = PAD + ((CLAMP - clamped) / (CLAMP * 2)) * (H - PAD * 2);
      return { x, y, eval: e };
    });
  }, [evaluations, H]);

  const polyline = points.map(p => `${p.x},${p.y}`).join(' ');

  const blunders = useMemo(() => {
    const b: number[] = [];
    for (let i = 1; i < evaluations.length; i++) {
      if (Math.abs(evaluations[i] - evaluations[i - 1]) >= BLUNDER_THRESHOLD) {
        b.push(i);
      }
    }
    return b;
  }, [evaluations]);

  if (evaluations.length < 2) {
    return (
      <div className="flex items-center justify-center h-full text-zinc-600 text-xs font-bold">
        Not enough moves to display graph
      </div>
    );
  }

  const midY = PAD + (H - PAD * 2) / 2;

  return (
    <div className="w-full select-none">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height }}
      >
        {/* Background */}
        <rect x="0" y="0" width={W} height={H} fill="transparent" />

        {/* Zero line */}
        <line x1={PAD} y1={midY} x2={W - PAD} y2={midY} stroke="rgba(255,255,255,0.08)" strokeWidth="0.5" strokeDasharray="2,2" />

        {/* White advantage area fill */}
        {points.length > 1 && (
          <polygon
            points={[
              ...points.map(p => `${p.x},${Math.min(p.y, midY)}`),
              `${points[points.length - 1].x},${midY}`,
              `${points[0].x},${midY}`
            ].join(' ')}
            fill="rgba(255,255,255,0.06)"
          />
        )}

        {/* Black advantage area fill */}
        {points.length > 1 && (
          <polygon
            points={[
              ...points.map(p => `${p.x},${Math.max(p.y, midY)}`),
              `${points[points.length - 1].x},${midY}`,
              `${points[0].x},${midY}`
            ].join(' ')}
            fill="rgba(0,0,0,0.2)"
          />
        )}

        {/* Main line */}
        {points.length > 1 && (
          <polyline
            points={polyline}
            fill="none"
            stroke="rgba(99,102,241,0.8)"
            strokeWidth="1.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Blunder markers */}
        {blunders.map(i => (
          points[i] && (
            <circle
              key={i}
              cx={points[i].x}
              cy={points[i].y}
              r="2.5"
              fill="#ef4444"
              className="animate-pulse"
            />
          )
        ))}

        {/* Hover dots on each point */}
        {points.map((p, i) => (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="1.5"
            fill={blunders.includes(i) ? '#ef4444' : 'rgba(99,102,241,0.7)'}
          >
            <title>{moves[i] ? `${moves[i]}: ${p.eval >= 0 ? '+' : ''}${p.eval.toFixed(2)}` : `${p.eval >= 0 ? '+' : ''}${p.eval.toFixed(2)}`}</title>
          </circle>
        ))}

        {/* Current position indicator (last point) */}
        {points.length > 0 && (
          <circle
            cx={points[points.length - 1].x}
            cy={points[points.length - 1].y}
            r="3"
            fill="#818cf8"
            stroke="#09090b"
            strokeWidth="1"
          />
        )}

        {/* Eval labels */}
        <text x={W - PAD + 1} y={PAD + 4} fontSize="3.5" fill="rgba(255,255,255,0.4)" textAnchor="start">+{CLAMP}</text>
        <text x={W - PAD + 1} y={H - PAD} fontSize="3.5" fill="rgba(255,255,255,0.4)" textAnchor="start">-{CLAMP}</text>
        <text x={W - PAD + 1} y={midY + 1.5} fontSize="3.5" fill="rgba(255,255,255,0.25)" textAnchor="start">0</text>
      </svg>

      {blunders.length > 0 && (
        <p className="text-[9px] text-red-400 font-bold mt-1 flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
          {blunders.length} blunder{blunders.length > 1 ? 's' : ''} detected (eval swing ≥ {BLUNDER_THRESHOLD})
        </p>
      )}
    </div>
  );
}
