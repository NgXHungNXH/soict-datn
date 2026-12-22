'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  IdCard,
  KeyRound,
  Mail,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { api, formatDateTime, getApiErrorMessage } from '@/lib/api';

const ROLE_LABEL: Record<string, string> = {
  STUDENT: 'Sinh viên',
  ADVISOR: 'Giảng viên hướng dẫn',
  ADMIN: 'Quản trị viên',
};

function getInitials(name?: string) {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  return parts
    .slice(-2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function AccountPage() {
  const { user, refreshUser } = useAuth();
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword.length < 6) {
      toast.error('Mật khẩu mới tối thiểu 6 ký tự');
      return;
    }
    if (form.newPassword !== form.confirm) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }
    setSaving(true);
    try {
      await api.patch('/auth/change-password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      toast.success('Đã đổi mật khẩu thành công');
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setShowPasswordModal(false);
      await refreshUser();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Thông tin cá nhân</h1>
          <button
            type="button"
            onClick={() => setShowPasswordModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C02135] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#A11B2C]"
          >
            <KeyRound className="h-4 w-4" />
            Đổi mật khẩu
          </button>
        </div>

        {user?.mustChangePassword && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-900">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Bạn đang dùng mật khẩu ban đầu (mã số sinh viên). Hãy đổi sang mật khẩu riêng để bảo
                mật tài khoản.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswordModal(true)}
              className="shrink-0 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Đổi mật khẩu ngay
            </button>
          </div>
        )}

        {/* Profile Summary Card */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="soict-hero-bg flex flex-col items-start justify-between gap-4 p-6 text-white sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-xl font-extrabold text-white ring-2 ring-white/25">
                {getInitials(user?.fullName)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-extrabold tracking-tight text-white">
                    {user?.fullName || '—'}
                  </h2>
                  <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-amber-100 ring-1 ring-white/25">
                    {ROLE_LABEL[user?.role || ''] || user?.role}
                  </span>
                </div>
                <div className="mt-1 text-xs text-rose-100">{user?.email}</div>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 p-6">
            <div className="grid gap-5 py-2 sm:grid-cols-2">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C02135]">
                  <UserIcon className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Họ và tên
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {user?.fullName || '—'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C02135]">
                  <Mail className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Email tài khoản
                  </div>
                  <div className="mt-0.5 truncate text-sm font-bold text-slate-900">
                    {user?.email || '—'}
                  </div>
                </div>
              </div>

              {user?.role === 'STUDENT' && (
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C02135]">
                    <IdCard className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Mã số sinh viên (MSSV)
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                      {user?.studentCode || '—'}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F4] text-[#C02135]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Vai trò
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {ROLE_LABEL[user?.role || ''] || user?.role}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <BadgeCheck className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Trạng thái tài khoản
                  </div>
                  <div className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                    Đang hoạt động
                  </div>
                </div>
              </div>

              {user?.createdAt && (
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                    <Calendar className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Ngày tạo tài khoản
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {formatDateTime(user.createdAt)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">Mật khẩu đăng nhập</div>
                  <div className="text-xs text-slate-500">
                    {user?.mustChangePassword
                      ? 'Đang sử dụng mật khẩu mặc định (MSSV)'
                      : 'Đã thiết lập mật khẩu cá nhân'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-[#C02135] hover:bg-[#FDF2F4] hover:text-[#A11B2C]"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Đổi mật khẩu
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div
          onClick={() => setShowPasswordModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <KeyRound className="h-5 w-5 text-[#C02135]" />
                Đổi mật khẩu
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mật khẩu hiện tại *
                </label>
                <input
                  type="password"
                  required
                  value={form.currentPassword}
                  onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  placeholder="Nhập mật khẩu hiện tại"
                  autoFocus
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mật khẩu mới *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  placeholder="Tối thiểu 6 ký tự"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nhập lại mật khẩu mới *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.confirm}
                  onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#C02135] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Lưu mật khẩu mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
