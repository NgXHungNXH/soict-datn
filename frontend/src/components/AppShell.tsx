'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Calendar,
  FileArchive,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  CheckCheck,
  Users,
  KeyRound,
  BookOpen,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { SoictLogo } from '@/components/SoictLogo';
import { api, formatDateTime } from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { NotificationItem } from '@/lib/types';

const ROLE_LABEL: Record<string, string> = {
  ADMIN: 'Quản trị viên',
  ADVISOR: 'GVHD',
  STUDENT: 'Sinh viên',
};

const ROLE_BADGE: Record<string, string> = {
  ADMIN: 'bg-rose-100 text-rose-700',
  ADVISOR: 'bg-indigo-100 text-indigo-700',
  STUDENT: 'bg-emerald-100 text-emerald-700',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    api
      .get<NotificationItem[]>('/notifications')
      .then((res) => setNotifications(res.data))
      .catch(() => {});

    const socket = getSocket();
    if (!socket) return;

    const handleNewNotification = (item: NotificationItem) => {
      setNotifications((prev) => [item, ...prev]);
      toast.info(item.title, { description: item.body });
    };

    socket.on('NOTIFICATION_NEW', handleNewNotification);
    return () => {
      socket.off('NOTIFICATION_NEW', handleNewNotification);
    };
  }, [user]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          Đang tải không gian làm việc...
        </div>
      </div>
    );
  }

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const markAllRead = async () => {
    await api.patch('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const resolveNotificationLink = (item: NotificationItem): string | null => {
    if (!item.link) return null;
    if (item.link.includes('?')) return item.link;

    const classTabByType: Record<string, string> = {
      ASSIGNMENT_CREATED: 'exercises',
      ASSIGNMENT_SUBMITTED: 'exercises',
      ASSIGNMENT_GRADED: 'exercises',
      TOPICS_PUBLISHED: 'topics',
      CLASS_PHASE_CHANGED: 'topics',
      REGISTRATION_SUBMITTED: 'registrations',
      REGISTRATION_REJECTED: 'registrations',
      CLASS_SUBMISSION_REQ: 'notices',
      CLASS_MATERIAL: 'notices',
      CLASS_NOTICE_SUBMITTED: 'notices',
    };

    const projectTabByType: Record<string, string> = {
      REPORT_SUBMITTED: 'reports',
      REPORT_REVIEWED: 'reports',
      APPOINTMENT_CREATED: 'appointments',
      APPOINTMENT_CONFIRMED: 'appointments',
      APPOINTMENT_RESCHEDULE: 'appointments',
      APPOINTMENT_REMINDER: 'appointments',
      CLASS_SUBMISSION_REQ: 'notices',
      CLASS_MATERIAL: 'notices',
      CLASS_NOTICE_SUBMITTED: 'notices',
      TASK_ASSIGNED: 'kanban',
      TASK_REVIEW: 'kanban',
      CHAT_MESSAGE: 'chat',
    };

    if (item.link.startsWith('/classes/')) {
      const tab = classTabByType[item.type];
      return tab ? `${item.link}?tab=${tab}` : item.link;
    }
    if (item.link.startsWith('/projects/')) {
      const tab = projectTabByType[item.type];
      return tab ? `${item.link}?tab=${tab}` : item.link;
    }
    return item.link;
  };

  const openNotification = async (item: NotificationItem) => {
    if (!item.isRead) {
      await api.patch(`/notifications/${item.id}/read`).catch(() => {});
      setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
    }
    setBellOpen(false);
    const target = resolveNotificationLink(item);
    if (target) {
      router.push(target);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('datn:refresh'));
      }
    }
  };

  const navItems = [
    { href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
    ...(user.role === 'ADVISOR' || user.role === 'ADMIN'
      ? [{ href: '/students', label: 'Quản lý Sinh viên', icon: Users }]
      : []),
    {
      href: '/classes',
      label: user.role === 'STUDENT' ? 'Lớp học & Đăng ký Đề tài' : 'Lớp học & Duyệt Đề tài',
      icon: BookOpen,
    },
    { href: '/projects', label: 'Danh sách Đồ án', icon: FolderKanban },
    ...(user.role === 'STUDENT'
      ? [{ href: '/documents', label: 'Tổng hợp Tài liệu', icon: FileArchive }]
      : []),
    { href: '/appointments', label: 'Lịch hẹn Tư vấn', icon: Calendar },
    ...(user.role === 'ADMIN'
      ? [{ href: '/admin', label: 'Quản trị Hệ thống', icon: ShieldCheck }]
      : []),
    { href: '/account', label: 'Tài khoản & Mật khẩu', icon: KeyRound },
  ];

  return (
    <div className="flex min-h-screen bg-[#f6f7f9]">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-slate-200/90 bg-white shadow-sm lg:flex">
        {/* SoICT - HUST Crimson Brand Header */}
        <div className="soict-hero-bg relative overflow-hidden px-4 py-4 text-white">
          <Link href="/dashboard" className="flex items-center gap-3">
            <SoictLogo variant="light" size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold tracking-tight text-white">SoICT Portal</span>
                <span className="rounded bg-amber-300/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-amber-200 ring-1 ring-amber-200/30">
                  HUST
                </span>
              </div>
              <div className="truncate text-[10px] font-medium text-rose-100/90">
                Trường CNTT &amp; Truyền thông
              </div>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <div className="px-3 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Hệ thống quản lý đồ án
          </div>
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'border-l-[3px] border-[#C02135] bg-[#FDF2F4] font-semibold text-[#A11B2C] shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#C02135]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 p-4">
          <div className="mb-3 rounded-xl border border-slate-200/70 bg-slate-50/90 p-3">
            <div className="truncate text-sm font-bold text-slate-900">{user.fullName}</div>
            <div className="truncate text-[11px] text-slate-500">{user.email}</div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${ROLE_BADGE[user.role]}`}
              >
                {ROLE_LABEL[user.role]}
              </span>
              {user.studentCode && (
                <span className="font-mono text-[10px] font-medium text-slate-500">
                  MSSV: {user.studentCode}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 transition hover:border-[#f9d0d7] hover:bg-[#fdf2f4] hover:text-[#c02135]"
          >
            <LogOut className="h-3.5 w-3.5" />
            Đăng xuất
          </button>
          <div className="mt-3 text-center text-[10px] leading-tight text-slate-400">
            Đại học Bách khoa Hà Nội
            <br />
            SoICT • Nhà B1, Số 1 Đại Cồ Việt
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col lg:pl-64">
        {/* Signature HUST Crimson top accent bar */}
        <div className="h-1 w-full bg-gradient-to-r from-[#8C1524] via-[#C02135] to-[#E11D48]" />

        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/dashboard" className="flex items-center gap-2 lg:hidden">
              <SoictLogo variant="crimson" size="sm" />
              <div className="leading-tight">
                <div className="text-xs font-extrabold text-[#8C1524]">SoICT Portal</div>
                <div className="text-[10px] font-medium text-slate-500">HUST</div>
              </div>
            </Link>
            <div className="hidden items-center gap-2.5 sm:flex">
              <span className="text-xs font-bold uppercase tracking-wide text-[#8C1524]">
                ĐH Bách khoa Hà Nội • Trường CNTT &amp; Truyền thông (SoICT)
              </span>
              <span className="text-slate-300">|</span>
              <span className="rounded-md bg-[#FDF2F4] px-2 py-0.5 text-[11px] font-semibold text-[#A11B2C]">
                Học kỳ 2026.1
              </span>
              <span className="hidden items-center gap-1.5 text-[11px] font-medium text-emerald-600 xl:inline-flex">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Real-time
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Mobile quick links */}
            <nav className="flex items-center gap-2 lg:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                    title={item.label}
                  >
                    <Icon className="h-4 w-4" />
                  </Link>
                );
              })}
            </nav>

            {/* Notifications Bell */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setBellOpen((o) => !o)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
                title="Thông báo"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-sm font-semibold text-slate-900">
                      Thông báo ({unreadCount} chưa đọc)
                    </span>
                    {unreadCount > 0 && (
                      <button
                        onClick={markAllRead}
                        className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Đọc tất cả
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-400">
                        Chưa có thông báo nào
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => openNotification(item)}
                          className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${
                            item.isRead ? 'bg-white' : 'bg-indigo-50/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {item.title}
                            </span>
                            {!item.isRead && (
                              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-600" />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-600">{item.body}</p>
                          <span className="mt-1 block text-[10px] text-slate-400">
                            {formatDateTime(item.createdAt)}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8">
          {user.mustChangePassword && pathname !== '/account' && (
            <Link
              href="/account"
              className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <KeyRound className="h-4 w-4" />
              Bạn đang dùng mật khẩu ban đầu (mã số sinh viên). Nhấn vào đây để đổi mật khẩu.
            </Link>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
