import { CheckCircle, AlertTriangle, Sun, Eye, Wifi } from 'lucide-react';

// Inlined to avoid Vite module cache issues with chess.types.ts
interface FrameQuality {
  blur_score: number;
  brightness: number;
  contrast: number;
  is_sharp: boolean;
  is_bright: boolean;
  quality_level: 'excellent' | 'acceptable' | 'blurry' | 'dark' | 'overexposed' | 'low_contrast';
  guidance: string;
}

interface FrameQualityBadgeProps {
  quality: FrameQuality | null;
  compact?: boolean;
}

const CONFIG: Record<string, { label: string; icon: any; className: string }> = {
  excellent:    { label: 'Excellent',    icon: CheckCircle,   className: 'quality-excellent' },
  acceptable:   { label: 'Acceptable',   icon: Eye,           className: 'quality-acceptable' },
  blurry:       { label: 'Blurry',       icon: Wifi,          className: 'quality-blurry' },
  dark:         { label: 'Too Dark',     icon: Sun,           className: 'quality-dark' },
  overexposed:  { label: 'Too Bright',   icon: Sun,           className: 'quality-overexposed' },
  low_contrast: { label: 'Low Contrast', icon: AlertTriangle, className: 'quality-acceptable' },
};

export default function FrameQualityBadge({ quality, compact = false }: FrameQualityBadgeProps) {
  if (!quality) return null;

  const cfg = CONFIG[quality.quality_level] ?? CONFIG.acceptable;
  const Icon = cfg.icon;

  if (compact) {
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-widest border ${cfg.className}`}>
        <Icon size={9} />
        {cfg.label}
      </span>
    );
  }

  return (
    <div className={`flex flex-col gap-1.5 p-3 rounded-xl border ${cfg.className}`}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Icon size={12} />
          <span className="text-[10px] font-extrabold uppercase tracking-widest">{cfg.label}</span>
        </div>
        <div className="flex gap-1.5 items-center text-[9px] opacity-70 font-mono">
          <span>Blur: {quality.blur_score.toFixed(0)}</span>
          <span>•</span>
          <span>Bright: {quality.brightness.toFixed(0)}</span>
        </div>
      </div>
      <p className="text-[10px] opacity-80 leading-snug">{quality.guidance}</p>
    </div>
  );
}
