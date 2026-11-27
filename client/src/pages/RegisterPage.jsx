import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { User, Mail, KeyRound, Globe, AlertCircle, ArrowRight } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle';

export const RegisterPage = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone, setTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Lagos';
    } catch (e) {
      return 'Africa/Lagos';
    }
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters in length.');
      return;
    }

    try {
      setIsSubmitting(true);
      await register({ name, email, password, timezone });
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh flex flex-col justify-center items-center px-4 py-12 bg-[var(--bg-canvas)] text-[var(--text-primary)] relative">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="text-center mb-7">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-[var(--r-lg)] bg-[var(--accent)] text-[var(--text-on-accent)] font-mono font-bold text-lg mb-4 shadow-[var(--shadow-sm)]">
            R0
          </div>
          <h1 className="text-2xl font-bold tracking-tight font-display text-[var(--text-primary)]">
            Room Zero
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5">
            Create your training account
          </p>
        </div>

        {/* Card */}
        <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[var(--r-lg)] p-6 sm:p-8 shadow-[var(--shadow-sm)]">
          {error && (
            <div className="mb-6 p-3.5 rounded-[var(--r-md)] bg-[var(--danger-tint)] border border-[var(--danger-border)] flex items-start gap-3 text-[var(--danger-text)] text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="reg-name"
                className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Your name
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <User className="w-4 h-4" />
                </div>
                <input
                  id="reg-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Kiyotaka"
                  required
                  autoFocus
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Email
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="trainee@roomzero.org"
                  required
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Password (min 8 characters)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <KeyRound className="w-4 h-4" />
                </div>
                <input
                  id="reg-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  minLength={8}
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-timezone"
                className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Timezone (for daily resets)
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[var(--text-muted)]">
                  <Globe className="w-4 h-4" />
                </div>
                <input
                  id="reg-timezone"
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Africa/Lagos"
                  required
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 text-base rounded-[var(--r-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1.5">
                Day logs reset at midnight in this timezone.
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] mt-2 py-2.5 px-4 rounded-[var(--r-md)] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--text-on-accent)] text-sm font-semibold disabled:opacity-50 transition-colors flex items-center justify-center gap-2 shadow-[var(--shadow-sm)]"
            >
              {isSubmitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" />
                  <span>Creating account...</span>
                </>
              ) : (
                <>
                  <span>Begin Training</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[var(--border-subtle)] text-center">
            <p className="text-sm text-[var(--text-secondary)]">
              Already have an account?{' '}
              <Link
                to="/login"
                className="text-[var(--accent-text)] font-semibold underline underline-offset-4 hover:opacity-80 inline-flex items-center min-h-[44px]"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
