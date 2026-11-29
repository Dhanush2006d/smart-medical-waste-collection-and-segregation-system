import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import gsap from 'gsap';
import { ShieldCheck, KeyRound, Mail, Lock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';
import { Card, PrimaryButton, SecondaryButton, useToast } from '../components/UI';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters')
});

type LoginForm = z.infer<typeof loginSchema>;

const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'admin@biotrackrx.demo', desc: 'Full system, fleet & routing' },
  { role: 'Hospital Admin', email: 'hospital@biotrackrx.demo', desc: 'Adyar Demo Hospital' },
  { role: 'Collection Agent', email: 'collector@biotrackrx.demo', desc: 'Field pickup & route app' },
  { role: 'Facility Operator', email: 'facility@biotrackrx.demo', desc: 'CBWTF receipt & treatment' }
];

export const LoginPage: React.FC = () => {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const containerRef = useRef<HTMLDivElement>(null);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [devResetToken, setDevResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting }
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' }
  });

  useEffect(() => {
    if (user) navigate('/dashboard', { replace: true });
  }, [user, navigate]);

  useEffect(() => {
    if (!containerRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.login-animate', {
        y: 30,
        opacity: 0,
        duration: 0.6,
        stagger: 0.1,
        ease: 'power2.out'
      });
    }, containerRef);
    return () => ctx.revert();
  }, []);

  const onSubmit = async (data: LoginForm) => {
    try {
      await login(data.email, data.password);
      showToast('Signed in successfully');
      navigate('/dashboard');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Login failed';
      showToast(msg, 'error');
    }
  };

  const handleForgotRequest = async () => {
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail });
      if (res.data.devResetToken) {
        setDevResetToken(res.data.devResetToken);
        showToast('Development reset token generated below');
      } else {
        showToast(res.data.message);
      }
    } catch {
      showToast('Could not initiate password reset', 'error');
    }
  };

  const handleResetSubmit = async () => {
    try {
      await api.post('/auth/reset-password', { token: devResetToken, newPassword });
      showToast('Password updated. You can now sign in.');
      setShowForgot(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Reset failed';
      showToast(msg, 'error');
    }
  };

  return (
    <div ref={containerRef} className="min-h-screen bg-[#0F0F0F] text-white flex items-center">
      <section className="max-w-6xl mx-auto px-6 py-20 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          {/* Left Hero Summary */}
          <div className="login-animate text-center md:text-left space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#E50914]/40 bg-[#6A0D25]/30 px-4 py-1.5 text-xs font-semibold text-white">
              <ShieldCheck className="h-4 w-4 text-[#E50914]" />
              <span>Software-Only Biomedical Waste Lifecycle Platform</span>
            </span>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight leading-tight">
              Smart Mobile Medical-Waste Collection &amp; Segregation System
            </h1>
            <p className="text-[#A1A1AA] text-sm md:text-base leading-relaxed">
              Digitizing BMW Rules 2016 segregation, priority-weighted dispatch, OSRM &amp; 2-opt
              route optimization, simulated mobile tracking, and append-only QR consignment
              traceability across Chennai&apos;s fictional demonstration healthcare network.
            </p>

            {/* Quick Demo Account Selector */}
            <div className="space-y-3 pt-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                Development Seed Accounts (Password: Demo@1234)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setValue('email', acc.email);
                      setValue('password', 'Demo@1234');
                    }}
                    className="text-left rounded-xl border border-white/10 bg-[#1A0B14] hover:border-[#E50914] p-3.5 transition-colors cursor-pointer"
                  >
                    <p className="text-xs font-bold text-white">{acc.role}</p>
                    <p className="text-[11px] text-[#E50914] mt-0.5">{acc.email}</p>
                    <p className="text-[11px] text-[#A1A1AA] mt-0.5">{acc.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="login-animate">
            <Card>
              {!showForgot ? (
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                  <div className="text-center md:text-left">
                    <h2 className="text-xl font-bold text-white">Sign in to BioTrackRx</h2>
                    <p className="text-sm text-[#A1A1AA] mt-1">
                      Role-isolated JWT access for hospitals, collectors &amp; treatment plants.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#A1A1AA] mb-1.5">
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail className="h-4 w-4 text-[#A1A1AA] absolute left-3.5 top-3" />
                      <input
                        type="email"
                        {...register('email')}
                        placeholder="admin@biotrackrx.demo"
                        className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] pl-10 pr-4 py-2.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                      />
                    </div>
                    {errors.email && (
                      <p className="text-xs text-[#E50914] mt-1">{errors.email.message}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#A1A1AA] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="h-4 w-4 text-[#A1A1AA] absolute left-3.5 top-3" />
                      <input
                        type="password"
                        {...register('password')}
                        placeholder="••••••••"
                        className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] pl-10 pr-4 py-2.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
                      />
                    </div>
                    {errors.password && (
                      <p className="text-xs text-[#E50914] mt-1">{errors.password.message}</p>
                    )}
                  </div>

                  <div className="flex flex-col md:flex-row items-center justify-between gap-3 pt-2">
                    <PrimaryButton type="submit" loading={isSubmitting} className="md:w-full">
                      Sign In
                    </PrimaryButton>
                  </div>

                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForgot(true)}
                      className="text-xs text-[#A1A1AA] hover:text-[#E50914] cursor-pointer"
                    >
                      Forgot password? (Dev fallback available)
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5 text-[#E50914]" />
                    <h2 className="text-lg font-bold">Password Recovery (Dev Fallback)</h2>
                  </div>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Account email"
                    className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
                  />
                  <PrimaryButton type="button" onClick={handleForgotRequest}>
                    Generate Reset Token
                  </PrimaryButton>

                  {devResetToken && (
                    <div className="rounded-xl border border-white/15 bg-[#0F0F0F] p-4 space-y-3">
                      <p className="text-xs text-[#A1A1AA]">
                        Dev Reset Token: <span className="text-white font-mono break-all">{devResetToken}</span>
                      </p>
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (8+ chars, 1 uppercase, 1 digit)"
                        className="w-full rounded-xl border border-white/15 bg-[#1A0B14] px-4 py-2.5 text-sm text-white"
                      />
                      <PrimaryButton type="button" onClick={handleResetSubmit}>
                        Update Password
                      </PrimaryButton>
                    </div>
                  )}

                  <SecondaryButton type="button" onClick={() => setShowForgot(false)}>
                    Back to Login
                  </SecondaryButton>
                </div>
              )}
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
};
