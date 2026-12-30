import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Lock, Mail, User as UserIcon, ArrowRight, AlertCircle, Layers, ShieldCheck, Cpu } from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuthStore } from '../store/useAuthStore';

export const LoginPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { login, verifyMfaLogin, register, isLoading } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (mfaChallenge) {
        await verifyMfaLogin(mfaChallenge, mfaCode);
        navigate('/dashboard');
        return;
      }
      if (mode === 'login') {
        const res = await login(email, password);
        if (res?.mfaRequired && res.challengeToken) {
          setMfaChallenge(res.challengeToken);
          return;
        }
      } else {
        await register(email, password, fullName);
      }
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.error || 'Authentication failed. Please check your credentials.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#070b14] text-slate-100">
      {/* Left Hero Panel */}
      <div className="relative flex-1 flex flex-col justify-between p-8 lg:p-14 bg-gradient-to-br from-[#0b1224] via-[#090d1a] to-[#111833] border-b lg:border-b-0 lg:border-r border-slate-800/80 overflow-hidden">
        <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-indigo-600/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <Logo />
        </div>

        <div className="relative z-10 my-12 max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-300 mb-6">
            <Sparkles className="h-3.5 w-3.5" />
            Unified Multimodal Knowledge Platform
          </div>
          <h1 className="text-3xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight">
            One AI Workspace.
            <span className="block text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-violet-400 to-cyan-400">
              Every Format. Connected Intelligence.
            </span>
          </h1>
          <p className="mt-5 text-sm lg:text-base text-slate-400 leading-relaxed">
            Ingest PDFs, scanned documents, architecture diagrams, audio meetings, and product walkthrough videos into one cross-modal knowledge graph powered by Google Gemini.
          </p>

          <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
              <Layers className="h-5 w-5 text-indigo-400 mb-2" />
              <p className="text-xs font-semibold text-white">Cross-Modal RAG</p>
              <p className="text-[11px] text-slate-400 mt-1">Compare PDFs, audio & video together</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
              <Cpu className="h-5 w-5 text-cyan-400 mb-2" />
              <p className="text-xs font-semibold text-white">Semantic Vector Search</p>
              <p className="text-[11px] text-slate-400 mt-1">pgvector retrieval with exact citations</p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
              <ShieldCheck className="h-5 w-5 text-violet-400 mb-2" />
              <p className="text-xs font-semibold text-white">Zero-Trust Backend</p>
              <p className="text-[11px] text-slate-400 mt-1">JWT, bcrypt & RLS-protected data</p>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-500">
          MINDMATRIX AI • Production Multimodal Intelligence Workspace
        </p>
      </div>

      {/* Right Auth Form */}
      <div className="flex w-full lg:w-[480px] items-center justify-center p-8 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-white">
              {mode === 'login' ? 'Welcome back' : 'Create your workspace'}
            </h2>
            <p className="mt-1.5 text-sm text-slate-400">
              {mode === 'login'
                ? 'Sign in to access your multimodal knowledge base.'
                : 'Start analyzing documents, images, audio, and video.'}
            </p>
          </div>

          <div className="flex rounded-xl bg-slate-900 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'login' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition ${
                mode === 'register' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mfaChallenge ? (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  MFA Authenticator or Recovery Code
                </label>
                <div className="relative">
                  <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-indigo-400" />
                  <input
                    type="text"
                    required
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="6-digit code or 10-char recovery code"
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMfaChallenge(null);
                    setMfaCode('');
                  }}
                  className="mt-2 text-xs text-indigo-400 hover:underline"
                >
                  Back to sign in
                </button>
              </div>
            ) : (
              <>
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-800 bg-slate-900/80 py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>
              {mode === 'register' && (
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Min 8 characters with uppercase, lowercase, and a number.
                </p>
              )}
            </div>
              </>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:from-indigo-500 hover:to-violet-500 disabled:opacity-60 transition"
            >
              <span>{isLoading ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Workspace'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
