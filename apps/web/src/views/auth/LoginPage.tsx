import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '@queuesense/shared-types';
import {
  Activity,
  Lock,
  Mail,
  User,
  Stethoscope,
  Users,
  ShieldAlert,
  Sparkles,
  Building2,
  CheckCircle2,
  Flame,
  ArrowRight
} from 'lucide-react';

export const LoginPage: React.FC = () => {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>(UserRole.DOCTOR);
  const [specialty, setSpecialty] = useState('Interventional Cardiology');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login, register, loginWithGoogle, isFirebaseReady } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isSignUp) {
        await register({
          email,
          password,
          name,
          role,
          specialty: role === UserRole.DOCTOR ? specialty : undefined,
        });
      } else {
        await login(email, password);
      }
      navigate(role === UserRole.DOCTOR ? '/doctor' : '/reception');
    } catch (err: unknown) {
      setError((err as Error).message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    setError('');
    setLoading(true);
    try {
      await loginWithGoogle(role);
      navigate(role === UserRole.DOCTOR ? '/doctor' : '/reception');
    } catch (err: unknown) {
      setError((err as Error).message || 'Google authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (quickEmail: string, quickPass: string, redirectPath: string) => {
    setEmail(quickEmail);
    setPassword(quickPass);
    setError('');
    setLoading(true);
    try {
      await login(quickEmail, quickPass);
      navigate(redirectPath);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-brand-600 to-brand-400 p-0.5 mx-auto shadow-[0_0_30px_rgba(16,185,129,0.3)]">
            <div className="w-full h-full bg-slate-950 rounded-[14px] flex items-center justify-center">
              <Activity className="w-7 h-7 text-brand-400" />
            </div>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">
            {isSignUp ? 'Create Staff Account' : 'Staff & Physician Portal'}
          </h1>
          <p className="text-xs text-slate-400">
            {isSignUp
              ? 'Register a new clinical staff or physician account'
              : 'Sign in to access live queues, clinical timers, and triage'}
          </p>

          {/* Firebase Project Badge */}
          <div className="pt-1 flex justify-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono bg-slate-900 border border-slate-800 text-slate-400">
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              Firebase Project: <strong className="text-brand-400 font-semibold">hack-sprint-e05a8</strong>
            </span>
          </div>
        </div>

        {/* Form Card */}
        <div className="p-6 rounded-3xl glass-panel-glow border-slate-800 space-y-5">
          {/* Sign In vs Sign Up Tab Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setIsSignUp(false);
                setError('');
              }}
              className={`py-2 rounded-xl transition-all ${
                !isSignUp
                  ? 'bg-brand-500 text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setIsSignUp(true);
                setError('');
              }}
              className={`py-2 rounded-xl transition-all ${
                isSignUp
                  ? 'bg-brand-500 text-slate-950 shadow-md font-bold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-red-950/70 border border-red-500/30 text-red-300 text-xs space-y-1">
              <div className="font-semibold">Authentication Notice</div>
              <div>{error}</div>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <>
                <div className="space-y-1">
                  <label className="text-xs font-mono text-slate-300">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Dr. Emily Watson"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-mono text-slate-300">Clinical Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
                  >
                    <option value={UserRole.DOCTOR}>Doctor / Physician</option>
                    <option value={UserRole.RECEPTION}>Reception / Triage Staff</option>
                    <option value={UserRole.ADMIN}>Clinic Administrator</option>
                  </select>
                </div>

                {role === UserRole.DOCTOR && (
                  <div className="space-y-1">
                    <label className="text-xs font-mono text-slate-300">Clinical Specialty</label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                      <input
                        type="text"
                        value={specialty}
                        onChange={(e) => setSpecialty(e.target.value)}
                        placeholder="e.g. Cardiology, Pediatrics, Emergency Care"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="space-y-1">
              <label className="text-xs font-mono text-slate-300">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="doctor.sarah@queuesense.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-mono text-slate-300">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-brand-400 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-brand-500 to-emerald-600 hover:from-brand-400 hover:to-emerald-500 text-slate-950 font-extrabold text-xs tracking-wide shadow-[0_0_20px_rgba(16,185,129,0.3)] transition-all disabled:opacity-50"
            >
              {loading ? (isSignUp ? 'Creating Account...' : 'Signing In...') : isSignUp ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          {/* Google Sign-In with Firebase */}
          <div className="space-y-2 pt-1">
            <div className="relative flex items-center justify-center">
              <div className="border-t border-slate-800 w-full" />
              <span className="bg-slate-900 px-3 text-[11px] font-mono text-slate-500 uppercase">
                Or With Firebase
              </span>
              <div className="border-t border-slate-800 w-full" />
            </div>

            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-semibold text-slate-200 transition-colors flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
                />
                <path
                  fill="#4285F4"
                  d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.3s.2-1.6.4-2.3L1.9 7.3C.7 9.7 0 12.3 0 15s.7 5.3 1.9 7.7l3.7-2.9z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16c1.8 3.7 5.6 7 10.1 7z"
                />
              </svg>
              Sign In with Google
            </button>
          </div>

          {/* 1-Click Demo Testing Accounts */}
          <div className="pt-3 border-t border-slate-800 space-y-2">
            <div className="text-[11px] font-mono text-slate-400 text-center uppercase">
              1-Click Instant Demo Accounts
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() =>
                  handleQuickLogin('doctor.sarah@queuesense.com', 'doctor123', '/doctor')
                }
                className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 text-left transition-colors"
              >
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-brand-400" />
                  Dr. Sarah
                </div>
                <div className="text-[10px] text-slate-400 font-mono">Cardiology</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickLogin('doctor.marcus@queuesense.com', 'doctor123', '/doctor')
                }
                className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 text-left transition-colors"
              >
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Stethoscope className="w-3.5 h-3.5 text-brand-400" />
                  Dr. Marcus
                </div>
                <div className="text-[10px] text-slate-400 font-mono">Gen Med</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickLogin('reception@queuesense.com', 'staff123', '/reception')
                }
                className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 text-left transition-colors"
              >
                <div className="font-bold text-white flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-blue-400" />
                  Reception
                </div>
                <div className="text-[10px] text-slate-400 font-mono">Triage Hub</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleQuickLogin('admin@queuesense.com', 'admin123', '/audit')
                }
                className="p-2.5 rounded-xl bg-slate-950/80 hover:bg-slate-900 border border-slate-800 text-left transition-colors"
              >
                <div className="font-bold text-white flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                  Admin
                </div>
                <div className="text-[10px] text-slate-400 font-mono">Audit Logs</div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
