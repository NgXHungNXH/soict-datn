'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FileText,
  FolderKanban,
  Users,
  User as UserIcon,
  AlertTriangle,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { api, formatDateTime, getCategoryMeta } from '@/lib/api';
import type { Appointment, Project } from '@/lib/types';

interface Overview {
  totalProjects: number;
  individualProjects: number;
  groupProjects: number;
  totalTasks: number;
  doneTasks: number;
  pendingReports: number;
  upcomingAppointments: number;
  overdueTasks: number;
  avgProgress: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [tab, setTab] = useState<'ALL' | 'INDIVIDUAL' | 'GROUP'>('ALL');

  useEffect(() => {
    if (!user) return;
    Promise.all([
      api.get<Overview>('/analytics/overview'),
      api.get<Project[]>('/projects'),
      api.get<Appointment[]>('/appointments'),
    ])
      .then(([ov, pr, ap]) => {
        setOverview(ov.data);
        setProjects(pr.data);
        setAppointments(ap.data);
      })
      .catch(() => {});
  }, [user]);

  const isAdvisor = user?.role === 'ADVISOR' || user?.role === 'ADMIN';

  const filteredProjects =
    isAdvisor && tab !== 'ALL' ? projects.filter((p) => p.type === tab) : projects;

  const upcomingList = appointments.slice(0, 4);

  const cards = [
    {
      label: 'Tổng đồ án',
      value: overview?.totalProjects ?? '—',
      sub: `${overview?.individualProjects ?? 0} cá nhân • ${overview?.groupProjects ?? 0} nhóm`,
      icon: FolderKanban,
      color: 'bg-indigo-50 text-indigo-600',
    },
    ...(!isAdvisor
      ? [
          {
            label: 'Task hoàn thành',
            value: overview ? `${overview.doneTasks}/${overview.totalTasks}` : '—',
            sub: `Tiến độ TB: ${overview?.avgProgress ?? 0}%`,
            icon: CheckCircle2,
            color: 'bg-emerald-50 text-emerald-600',
          },
        ]
      : []),
    {
      label: 'Báo cáo chờ duyệt',
      value: overview?.pendingReports ?? '—',
      sub: 'Báo cáo tuần',
      icon: FileText,
      color: 'bg-amber-50 text-amber-600',
    },
    {
      label: 'Lịch hẹn sắp tới',
      value: overview?.upcomingAppointments ?? '—',
      sub: isAdvisor
        ? 'Lịch hẹn tư vấn'
        : overview?.overdueTasks
          ? `${overview.overdueTasks} task quá hạn`
          : 'Không có task quá hạn',
      icon: CalendarClock,
      color: 'bg-violet-50 text-violet-600',
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* SoICT - HUST Academic Hero Banner */}
        <div className="soict-hero-bg relative overflow-hidden rounded-2xl p-6 text-white shadow-md sm:p-7">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-amber-100 ring-1 ring-white/20">
                <span>SoICT • Đại học Bách khoa Hà Nội</span>
                <span>•</span>
                <span>Học kỳ 2026.1</span>
              </div>
              <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Xin chào, {user?.fullName}
              </h1>
            </div>
            <Link
              href="/projects"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#A11B2C] shadow-sm transition hover:bg-rose-50"
            >
              Xem tất cả Đồ án
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* KPI Cards */}
        <div
          className={`grid gap-4 ${
            isAdvisor ? 'sm:grid-cols-3' : 'sm:grid-cols-2 xl:grid-cols-4'
          }`}
        >
          {cards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500">{c.label}</div>
                    <div className="mt-2 text-2xl font-bold text-slate-900">{c.value}</div>
                    <div className="mt-1 text-xs text-slate-400">{c.sub}</div>
                  </div>
                  <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.color}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          {/* Projects Overview Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-2">
            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center">
              <h2 className="text-base font-bold text-slate-900">
                {user?.role === 'ADVISOR' || user?.role === 'ADMIN'
                  ? 'Danh sách Hướng dẫn'
                  : 'Đồ án của tôi'}
              </h2>
              {isAdvisor && (
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  <button
                    onClick={() => setTab('ALL')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      tab === 'ALL' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <FolderKanban className="h-3.5 w-3.5" />
                    Tất cả ({projects.length})
                  </button>
                  <button
                    onClick={() => setTab('GROUP')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      tab === 'GROUP' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Nhóm ({projects.filter((p) => p.type === 'GROUP').length})
                  </button>
                  <button
                    onClick={() => setTab('INDIVIDUAL')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      tab === 'INDIVIDUAL' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    <UserIcon className="h-3.5 w-3.5" />
                    Cá nhân ({projects.filter((p) => p.type === 'INDIVIDUAL').length})
                  </button>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Đề tài &amp; Lớp</th>
                    <th className="px-4 py-3">Thể loại</th>
                    <th className="px-4 py-3">Thành viên</th>
                    <th className="w-32 px-4 py-3">Tiến độ</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredProjects.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-400">
                        Chưa có đồ án nào trong danh mục này.
                      </td>
                    </tr>
                  ) : (
                    filteredProjects.map((p) => (
                      <tr
                        key={p.id}
                        onClick={() => router.push(`/projects/${p.id}`)}
                        className="cursor-pointer transition hover:bg-indigo-50/40"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-bold text-slate-900">{p.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {p.projectClass.course.code} • {p.projectClass.name}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-1">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                p.type === 'GROUP'
                                  ? 'bg-violet-100 text-violet-700'
                                  : 'bg-amber-100 text-amber-700'
                              }`}
                            >
                              {p.type === 'GROUP' ? 'Nhóm' : 'Cá nhân'}
                            </span>
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                                getCategoryMeta(p.category).cls
                              }`}
                            >
                              {getCategoryMeta(p.category).label}
                            </span>
                          </div>
                        </td>
                        <td className="max-w-[180px] px-4 py-3.5 text-slate-600">
                          {p.members.map((m) => m.user.fullName).join(', ')}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="mb-1 text-[11px] font-bold text-indigo-600">
                            {p.progressPercent}%
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-600 transition-all"
                              style={{ width: `${Math.min(100, p.progressPercent)}%` }}
                            />
                          </div>
                        </td>
                        <td
                          className="px-4 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            href={`/projects/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                          >
                            Mở
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Upcoming Appointments Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h2 className="text-base font-bold text-slate-900">Lịch hẹn gần đây</h2>
              <Link
                href="/appointments"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Xem tất cả
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Buổi hẹn</th>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {upcomingList.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-4 py-10 text-center text-xs text-slate-400">
                        Chưa có lịch hẹn nào
                      </td>
                    </tr>
                  ) : (
                    upcomingList.map((a) => (
                      <tr
                        key={a.id}
                        onClick={() => router.push('/appointments')}
                        className="cursor-pointer hover:bg-slate-50/80"
                      >
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{a.title}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {a.project?.title ||
                              (a.projectClass
                                ? `Chung lớp ${a.projectClass.code || a.projectClass.name}`
                                : 'Lịch hẹn lớp')}
                          </div>
                          {a.status === 'RESCHEDULE_REQUESTED' && (
                            <div className="mt-1 flex items-center gap-1 text-[10px] text-rose-600">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              Đề xuất: {formatDateTime(a.proposedTime)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-600">
                          <div>{formatDateTime(a.startTime)}</div>
                          <div className="font-medium text-indigo-600">{a.mode}</div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              a.status === 'CONFIRMED'
                                ? 'bg-emerald-100 text-emerald-700'
                                : a.status === 'RESCHEDULE_REQUESTED'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {a.status === 'CONFIRMED'
                              ? 'Đã xác nhận'
                              : a.status === 'RESCHEDULE_REQUESTED'
                                ? 'Đề xuất đổi'
                                : 'Chờ xác nhận'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
