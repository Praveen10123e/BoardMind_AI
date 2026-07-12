import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Eye, EyeOff, Zap, Shield, Brain } from 'lucide-react';

export default function Login() {
  const { login, loginAsGuest } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await login(email, password);
      navigate('/dashboard');
    } catch {
      setError('Invalid credentials. Please check your email and password.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGuest = () => {
    loginAsGuest();
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex items-center justify-center relative overflow-hidden">
      {/* Animated background mesh */}
      <div className="absolute inset-0 bg-mesh pointer-events-none" />

      {/* Floating chess pieces decoration */}
      <div className="absolute top-20 left-20 text-6xl opacity-5 animate-float select-none" style={{ animationDelay: '0s' }}>♔</div>
      <div className="absolute top-40 right-32 text-5xl opacity-5 animate-float select-none" style={{ animationDelay: '1s' }}>♛</div>
      <div className="absolute bottom-32 left-40 text-4xl opacity-5 animate-float select-none" style={{ animationDelay: '0.5s' }}>♜</div>
      <div className="absolute bottom-20 right-20 text-6xl opacity-5 animate-float select-none" style={{ animationDelay: '1.5s' }}>♝</div>
      <div className="absolute top-1/2 left-10 text-3xl opacity-5 animate-float select-none" style={{ animationDelay: '2s' }}>♞</div>

      {/* Grid pattern overlay */}
      <div className="absolute inset-0 opacity-[0.02]" style={{
        backgroundImage: 'linear-gradient(rgba(99,102,241,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.5) 1px, transparent 1px)',
        backgroundSize: '60px 60px'
      }} />

      {/* Login card */}
      <div className="relative z-10 w-full max-w-md mx-4 animate-scale-in">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl gradient-brand glow-primary mb-4">
            <Brain size={32} className="text-white" />
          </div>
          <h1 className="text-3xl font-black text-white mb-1" style={{ fontFamily: 'Outfit, sans-serif' }}>
            BoardMind <span className="gradient-text">AI</span>
          </h1>
          <p className="text-sm text-zinc-500 font-medium">AI-Powered Chess Analysis Platform</p>
        </div>

        {/* Card */}
        <div className="glass-card p-8 shadow-2xl">
          <h2 className="text-xl font-bold text-white mb-6">Welcome back</h2>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm animate-slide-up">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">Email</label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="••••••••"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-4 py-3 text-sm text-white placeholder-zinc-600 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              id="login-submit"
              type="submit"
              disabled={isLoading}
              className="w-full btn-primary py-3 rounded-xl text-sm font-bold uppercase tracking-wider transition-all duration-200 disabled:opacity-50 relative overflow-hidden"
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    <Zap size={15} />
                    Sign In
                  </>
                )}
              </span>
            </button>
          </form>

          <div className="flex items-center gap-3 my-5">
            <div className="flex-1 h-px bg-zinc-800" />
            <span className="text-xs text-zinc-600 font-bold uppercase">or</span>
            <div className="flex-1 h-px bg-zinc-800" />
          </div>

          {/* Guest Mode */}
          <button
            id="guest-login"
            onClick={handleGuest}
            className="w-full py-3 rounded-xl border border-zinc-800 text-sm font-bold text-zinc-400 hover:text-white hover:border-zinc-700 hover:bg-zinc-900/40 transition-all duration-200 flex items-center justify-center gap-2"
          >
            <Shield size={15} />
            Continue as Guest
          </button>

          <p className="mt-6 text-center text-sm text-zinc-500">
            Don't have an account?{' '}
            <Link to="/register" className="text-indigo-400 hover:text-indigo-300 font-bold transition">
              Register
            </Link>
          </p>
        </div>

        {/* Footer features */}
        <div className="flex items-center justify-center gap-6 mt-6 text-xs text-zinc-600">
          <span className="flex items-center gap-1.5"><Shield size={11} /> Secure</span>
          <span className="flex items-center gap-1.5"><Zap size={11} /> Real-time</span>
          <span className="flex items-center gap-1.5"><Brain size={11} /> AI-Powered</span>
        </div>
      </div>
    </div>
  );
}
