import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Brain } from 'lucide-react';

const LOADING_STEPS = [
  { label: 'Initializing AI Engine…',    duration: 600 },
  { label: 'Loading Chess Models…',      duration: 700 },
  { label: 'Connecting to Stockfish…',   duration: 500 },
  { label: 'Preparing Camera Pipeline…', duration: 400 },
  { label: 'Ready!',                     duration: 300 },
];

export default function Splash() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let elapsed = 0;
    const total = LOADING_STEPS.reduce((s, x) => s + x.duration, 0);
    let currentStep = 0;
    let currentStepStart = 0;

    const interval = setInterval(() => {
      elapsed += 30;
      setProgress(Math.min((elapsed / total) * 100, 100));

      // Advance step
      if (currentStep < LOADING_STEPS.length - 1) {
        const threshold = LOADING_STEPS.slice(0, currentStep + 1).reduce((s, x) => s + x.duration, 0);
        if (elapsed >= threshold) {
          currentStep++;
          setStep(currentStep);
        }
      }

      if (elapsed >= total) {
        clearInterval(interval);
        setTimeout(() => navigate('/dashboard'), 300);
      }
    }, 30);

    return () => clearInterval(interval);
  }, [navigate]);

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center relative overflow-hidden">
      {/* Background */}
      <div className="absolute inset-0 bg-mesh" />
      <div className="absolute inset-0 opacity-[0.015]" style={{
        backgroundImage: 'linear-gradient(rgba(99,102,241,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.8) 1px, transparent 1px)',
        backgroundSize: '80px 80px'
      }} />

      {/* Radial glow */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="w-[500px] h-[500px] rounded-full bg-indigo-600/8 blur-3xl" />
      </div>

      {/* Chess piece decorations */}
      {['♔','♛','♜','♝','♞','♟'].map((p, i) => (
        <div
          key={i}
          className="absolute text-5xl text-white/4 animate-float select-none"
          style={{
            top: `${15 + i * 12}%`,
            left: `${5 + (i % 3) * 30 + (i > 2 ? 15 : 0)}%`,
            animationDelay: `${i * 0.4}s`,
            fontSize: `${3 + (i % 3)}rem`
          }}
        >
          {p}
        </div>
      ))}

      {/* Content */}
      <div className="relative z-10 flex flex-col items-center gap-8 animate-scale-in">
        {/* Logo */}
        <div className="relative">
          <div className="w-24 h-24 rounded-3xl gradient-brand glow-primary flex items-center justify-center animate-pulse-glow">
            <Brain size={48} className="text-white" />
          </div>
          <div className="absolute -inset-2 rounded-3xl bg-indigo-500/10 blur-xl animate-pulse" />
        </div>

        {/* Brand name */}
        <div className="text-center">
          <h1 className="text-5xl font-black text-white leading-none" style={{ fontFamily: 'Outfit, sans-serif' }}>
            BoardMind <span className="gradient-text">AI</span>
          </h1>
          <p className="text-zinc-500 text-sm font-medium mt-2 tracking-wider uppercase">
            AI-Powered Chess Analysis
          </p>
        </div>

        {/* Loading bar */}
        <div className="w-72 flex flex-col gap-3">
          <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
            <div
              className="h-full gradient-brand transition-all duration-75 ease-out rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-center text-xs text-zinc-500 font-medium animate-pulse">
            {LOADING_STEPS[step]?.label}
          </p>
        </div>

        {/* Feature chips */}
        <div className="flex gap-3 flex-wrap justify-center">
          {['Real-time Detection', 'Stockfish 18', 'AI Coach', 'Offline Mode'].map(f => (
            <span
              key={f}
              className="px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-zinc-900/60 border border-zinc-800 text-zinc-500"
            >
              {f}
            </span>
          ))}
        </div>
      </div>

      {/* Version */}
      <div className="absolute bottom-8 text-center text-xs text-zinc-700 font-mono">
        BoardMind AI v2.0.0 — Professional Chess Analysis Suite
      </div>
    </div>
  );
}
