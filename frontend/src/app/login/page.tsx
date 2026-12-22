'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  FolderKanban,
  GraduationCap,
  Info,
  KeyRound,
  LogIn,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { SoictLogo } from '@/components/SoictLogo';
import { getApiErrorMessage } from '@/lib/api';

type ActorTab = 'ADVISOR' | 'STUDENT';
type AuthMode = 'LOGIN' | 'REGISTER';

const ADVISOR_DEMO_ACCOUNTS = [
  { label: 'Giảng viên Hướng dẫn (GVHD)', email: 'gvhd@datn.edu.vn', badge: 'GVHD' },
  { label: 'Quản trị viên (Admin)', email: 'admin@datn.edu.vn', badge: 'ADMIN' },
];

const STUDENT_DEMO_ACCOUNTS = [
  { label: 'Trưởng nhóm (Leader)', email: 'leader@datn.edu.vn', badge: 'LEADER' },
  { label: 'Thành viên nhóm 1', email: 'member1@datn.edu.vn', badge: 'MEMBER' },
  { label: 'SV Cá nhân 1 (SVCN)', email: 'svcn1@datn.edu.vn', badge: 'SOLO' },
];

export default function LoginPage() {
  const { login, register, verifyEmail, resendVerification } = useAuth();
  const [actor, setActor] = useState<ActorTab>('ADVISOR');
  const [mode, setMode] = useState<AuthMode>('LOGIN');

  // Login form state
  const [identifier, setIdentifier] = useState('gvhd@datn.edu.vn');
  const [password, setPassword] = useState('Password123!');

  // Advisor registration & OTP verification state
  const [regFullName, setRegFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const switchActor = (next: ActorTab) => {
    setActor(next);
    setMode('LOGIN');
    setPendingVerifyEmail(null);
    setOtpCode('');
    if (next === 'ADVISOR') {
      setIdentifier('gvhd@datn.edu.vn');
      setPassword('Password123!');
    } else {
      setIdentifier('leader@datn.edu.vn');
      setPassword('Password123!');
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(identifier, password, actor);
      toast.success(
        actor === 'ADVISOR'
          ? 'Đăng nhập cổng Giảng viên thành công!'
          : 'Đăng nhập cổng Sinh viên thành công!',
      );
    } catch (err) {
      const msg = getApiErrorMessage(err, 'Thông tin đăng nhập không chính xác');
      if (msg.startsWith('EMAIL_NOT_VERIFIED:')) {
        const cleanMsg = msg.replace('EMAIL_NOT_VERIFIED:', '').trim();
        toast.info(cleanMsg);
        setActor('ADVISOR');
        setMode('REGISTER');
        setPendingVerifyEmail(identifier.trim().toLowerCase());
        setOtpCode('');
      } else {
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvisorRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (regPassword.length < 6) {
      toast.error('Mật khẩu phải có ít nhất 6 ký tự');
      return;
    }
    if (regPassword !== regConfirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }
    setSubmitting(true);
    try {
      const res = await register({
        fullName: regFullName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        role: 'ADVISOR',
      });
      if (res.requiresVerification) {
        setPendingVerifyEmail(res.email || regEmail.trim().toLowerCase());
        setOtpCode('');
        setResendCooldown(60);
        if (res.mailDelivered === false) {
          toast.warning(res.message || 'Máy chủ chưa cấu hình SMTP để gửi email.');
        } else {
          toast.success(
            res.message || `Đã gửi mã xác nhận 6 chữ số tới ${res.email || regEmail.trim()}!`,
          );
        }
      } else {
        toast.success('Đăng ký tài khoản Giảng viên thành công!');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVerifyEmail) return;
    if (otpCode.trim().length !== 6) {
      toast.error('Vui lòng nhập đủ 6 chữ số mã xác nhận');
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmail(pendingVerifyEmail, otpCode.trim());
      toast.success('Xác nhận email thành công! Chào mừng thầy/cô đến với SoICT Portal.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Mã xác nhận không hợp lệ'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (!pendingVerifyEmail || resendCooldown > 0 || resending) return;
    setResending(true);
    try {
      const res = await resendVerification(pendingVerifyEmail);
      setResendCooldown(60);
      if (res.mailDelivered === false) {
        toast.warning(res.message || 'Máy chủ chưa cấu hình SMTP.');
      } else {
        toast.success(res.message || 'Đã gửi lại mã xác nhận mới về email của bạn!');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setResending(false);
    }
  };

  const quickLogin = async (demoEmail: string, targetActor: ActorTab) => {
    setActor(targetActor);
    setMode('LOGIN');
    setIdentifier(demoEmail);
    setPassword('Password123!');
    setSubmitting(true);
    try {
      await login(demoEmail, 'Password123!', targetActor);
      toast.success(`Đã đăng nhập với ${demoEmail}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const demoList = actor === 'ADVISOR' ? ADVISOR_DEMO_ACCOUNTS : STUDENT_DEMO_ACCOUNTS;

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f7f9]">
      {/* Top HUST Crimson Stripe */}
      <div className="h-1.5 w-full bg-gradient-to-r from-[#7A101E] via-[#C02135] to-[#E11D48]" />

      <div className="flex flex-1 items-center justify-center p-4 sm:p-6">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl lg:grid-cols-12">
          {/* Left: SoICT - HUST Brand Showcase */}
          <div className="soict-hero-bg relative flex flex-col justify-between p-8 text-white lg:col-span-5 lg:p-9">
            <div>
              <div className="flex items-center gap-3.5">
                <SoictLogo variant="light" size="lg" />
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-widest text-amber-200">
                    Đại học Bách khoa Hà Nội
                  </div>
                  <div className="text-base font-extrabold leading-tight tracking-tight text-white">
                    Trường CNTT &amp; Truyền thông (SoICT)
                  </div>
                </div>
              </div>

              <div className="mt-7">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-amber-100 ring-1 ring-white/20">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
                  SoICT Portal • Học kỳ 2026.1
                </span>
                <h1 className="mt-3 text-2xl font-extrabold leading-snug tracking-tight">
                  Hệ thống Quản lý &amp; Giám sát Tiến độ Đồ án
                </h1>
              </div>

              <div className="mt-5 space-y-2 text-[11px] text-rose-50">
                <div className="flex items-center gap-2 rounded-xl bg-black/15 px-3 py-2 ring-1 ring-white/10">
                  <Briefcase className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    <b>Giảng viên:</b> Tự đăng ký tài khoản, tạo lớp, nhập Excel SV &amp; duyệt đề tài
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-xl bg-black/15 px-3 py-2 ring-1 ring-white/10">
                  <GraduationCap className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>
                    <b>Sinh viên:</b> Đăng nhập bằng Email / MSSV do GVHD cấp theo danh sách lớp
                  </span>
                </div>
              </div>

              {/* Contextual Demo Accounts */}
              <div className="mt-6 border-t border-white/15 pt-5">
                <div className="mb-2.5 flex items-center justify-between text-[11px]">
                  <span className="font-bold uppercase tracking-wider text-amber-200">
                    Tài khoản mẫu ({actor === 'ADVISOR' ? 'Giảng viên' : 'Sinh viên'})
                  </span>
                  <span className="text-rose-200/80">MK: Password123!</span>
                </div>
                <div className="space-y-2">
                  {demoList.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      disabled={submitting}
                      onClick={() => quickLogin(acc.email, actor)}
                      className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-black/20 px-3.5 py-2 text-left transition hover:border-amber-300/60 hover:bg-black/30 disabled:opacity-60"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{acc.label}</div>
                        <div className="truncate text-[11px] text-rose-200/80">{acc.email}</div>
                      </div>
                      <span className="ml-2 shrink-0 rounded-md bg-white/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        {acc.badge}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 border-t border-white/15 pt-3.5 text-[11px] text-rose-100/75">
              Nhà B1 — Số 1 Đại Cồ Việt, Hai Bà Trưng, Hà Nội • soict.hust.edu.vn
            </div>
          </div>

          {/* Right: Actor-specific Login / Register Panel */}
          <div className="flex flex-col justify-center p-7 sm:p-9 lg:col-span-7 lg:p-10">
            <div className="mb-5 flex items-center gap-3 lg:hidden">
              <SoictLogo variant="crimson" size="md" />
              <div>
                <div className="text-sm font-extrabold text-[#8C1524]">SoICT Portal • HUST</div>
                <div className="text-[11px] text-slate-500">Trường CNTT &amp; Truyền thông</div>
              </div>
            </div>

            {/* Step 1: Select Actor */}
            <div>
              <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Chọn vai trò truy cập
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => switchActor('ADVISOR')}
                  className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                    actor === 'ADVISOR'
                      ? 'border-[#C02135] bg-[#FDF2F4] shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      actor === 'ADVISOR'
                        ? 'bg-[#C02135] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <Briefcase className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-bold ${
                        actor === 'ADVISOR' ? 'text-[#8C1524]' : 'text-slate-800'
                      }`}
                    >
                      Giảng viên
                    </div>
                    <div className="truncate text-[11px] text-slate-500">GVHD / Quản trị</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => switchActor('STUDENT')}
                  className={`flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                    actor === 'STUDENT'
                      ? 'border-[#C02135] bg-[#FDF2F4] shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                      actor === 'STUDENT'
                        ? 'bg-[#C02135] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-bold ${
                        actor === 'STUDENT' ? 'text-[#8C1524]' : 'text-slate-800'
                      }`}
                    >
                      Sinh viên
                    </div>
                    <div className="truncate text-[11px] text-slate-500">Học viên SoICT</div>
                  </div>
                </button>
              </div>
            </div>

            {/* Step 2: Mode Tabs per Actor */}
            <div className="mt-5 flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('LOGIN')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'LOGIN'
                    ? 'bg-white text-[#A11B2C] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                {actor === 'ADVISOR' ? 'Đăng nhập Giảng viên' : 'Đăng nhập Sinh viên'}
              </button>
              <button
                type="button"
                onClick={() => setMode('REGISTER')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'REGISTER'
                    ? 'bg-white text-[#A11B2C] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {actor === 'ADVISOR' ? (
                  <>
                    <UserPlus className="h-3.5 w-3.5" />
                    Đăng ký Giảng viên
                  </>
                ) : (
                  <>
                    <Info className="h-3.5 w-3.5" />
                    Cấp tài khoản SV
                  </>
                )}
              </button>
            </div>

            {/* ==================== ADVISOR: LOGIN ==================== */}
            {actor === 'ADVISOR' && mode === 'LOGIN' && (
              <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Email công tác Giảng viên
                  </label>
                  <input
                    type="email"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="ten.gv@soict.hust.edu.vn"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Mật khẩu
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="••••••••"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C02135] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {submitting ? 'Đang đăng nhập...' : 'Đăng nhập Cổng Giảng viên'}
                </button>
                <p className="text-center text-xs text-slate-500">
                  Giảng viên chưa có tài khoản?{' '}
                  <button
                    type="button"
                    onClick={() => setMode('REGISTER')}
                    className="font-bold text-[#C02135] hover:underline"
                  >
                    Đăng ký ngay
                  </button>
                </p>
              </form>
            )}

            {/* ==================== ADVISOR: REGISTER / VERIFY EMAIL ==================== */}
            {actor === 'ADVISOR' && mode === 'REGISTER' && pendingVerifyEmail && (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                <div className="rounded-2xl border border-[#f9d0d7] bg-[#FDF2F4] p-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#8C1524]">
                    <MailCheck className="h-4 w-4 text-[#C02135]" />
                    Xác nhận địa chỉ Email Giảng viên
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    Mã xác nhận gồm <b>6 chữ số</b> đã được gửi tới{' '}
                    <b className="text-slate-900">{pendingVerifyEmail}</b>. Vui lòng kiểm tra hộp
                    thư đến (hoặc thư mục Spam) và nhập mã bên dưới để kích hoạt tài khoản.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Mã xác nhận OTP (6 chữ số) *
                  </label>
                  <input
                    required
                    inputMode="numeric"
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.5em] text-slate-900 outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="••••••"
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || otpCode.length !== 6}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C02135] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  <MailCheck className="h-4 w-4" />
                  {submitting ? 'Đang xác nhận...' : 'Xác nhận Email & Đăng nhập'}
                </button>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingVerifyEmail(null);
                      setOtpCode('');
                    }}
                    className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-slate-800"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Đổi email khác
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || resending}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 font-bold text-[#C02135] hover:underline disabled:cursor-not-allowed disabled:text-slate-400 disabled:no-underline"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {resendCooldown > 0
                      ? `Gửi lại mã sau ${resendCooldown}s`
                      : resending
                        ? 'Đang gửi lại...'
                        : 'Gửi lại mã OTP'}
                  </button>
                </div>
              </form>
            )}

            {actor === 'ADVISOR' && mode === 'REGISTER' && !pendingVerifyEmail && (
              <form onSubmit={handleAdvisorRegister} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Họ và tên (kèm học hàm / học vị) *
                  </label>
                  <input
                    required
                    value={regFullName}
                    onChange={(e) => setRegFullName(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="VD: TS. Nguyễn Văn Minh"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Email công tác *
                  </label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="minh.nv@soict.hust.edu.vn"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Mật khẩu (tối thiểu 6 ký tự) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                      placeholder="••••••••"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                      Xác nhận mật khẩu *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-4 py-2.5 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                      placeholder="••••••••"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C02135] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  <UserPlus className="h-4 w-4" />
                  {submitting ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Giảng viên'}
                </button>
              </form>
            )}

            {/* ==================== STUDENT: LOGIN ==================== */}
            {actor === 'STUDENT' && mode === 'LOGIN' && (
              <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Email HUST hoặc Mã số sinh viên (MSSV)
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="an.nv225111@sis.hust.edu.vn hoặc 20225111"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Mật khẩu
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-[#C02135] focus:ring-2 focus:ring-[#FCE7EA]"
                    placeholder="Mật khẩu ban đầu là MSSV của bạn"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C02135] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  <LogIn className="h-4 w-4" />
                  {submitting ? 'Đang đăng nhập...' : 'Đăng nhập Cổng Sinh viên'}
                </button>
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                  <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Đăng nhập lần đầu bằng <b>Email HUST / MSSV</b> và mật khẩu mặc định là{' '}
                    <b>Mã số sinh viên</b>. Bạn có thể đổi mật khẩu mới sau khi vào hệ thống.
                  </span>
                </div>
              </form>
            )}

            {/* ==================== STUDENT: ACCOUNT PROVISIONING GUIDE ==================== */}
            {actor === 'STUDENT' && mode === 'REGISTER' && (
              <div className="mt-6 space-y-4">
                <div className="rounded-2xl border border-[#f9d0d7] bg-[#fdf2f4] p-4">
                  <div className="text-sm font-bold text-[#8C1524]">
                    Tài khoản Sinh viên được cấp tự động theo danh sách lớp
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    Để đảm bảo đúng danh sách lớp học phần tại SoICT, sinh viên không cần tự đăng ký
                    tài khoản thủ công. Quy trình nhận tài khoản gồm 3 bước:
                  </p>
                </div>

                <ol className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C02135] text-[11px] font-bold text-white">
                      1
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">GVHD nhập danh sách lớp</div>
                      <div className="mt-0.5 text-slate-500">
                        Giảng viên tải file Excel hoặc thêm bạn vào lớp học phần trên hệ thống.
                      </div>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C02135] text-[11px] font-bold text-white">
                      2
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">Đăng nhập lần đầu bằng MSSV</div>
                      <div className="mt-0.5 text-slate-500">
                        Sử dụng <b>Email @sis.hust.edu.vn</b> (hoặc <b>MSSV</b>) với mật khẩu ban đầu
                        chính là <b>MSSV</b> của bạn.
                      </div>
                    </div>
                  </li>
                  <li className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#C02135] text-[11px] font-bold text-white">
                      3
                    </span>
                    <div>
                      <div className="font-bold text-slate-900">Đổi mật khẩu &amp; Tham gia lớp</div>
                      <div className="mt-0.5 text-slate-500">
                        Vào mục <b>Tài khoản &amp; Mật khẩu</b> để đổi mật khẩu cá nhân, sau đó đăng ký
                        đề tài và làm việc trên Kanban.
                      </div>
                    </div>
                  </li>
                </ol>

                <button
                  type="button"
                  onClick={() => setMode('LOGIN')}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#C02135] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#A11B2C]"
                >
                  <LogIn className="h-4 w-4" />
                  Quay lại Đăng nhập Sinh viên
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
