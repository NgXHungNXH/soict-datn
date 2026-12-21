'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useAuth } from '@/context/AuthContext';
import {
  api,
  CLASS_WORKFLOW_META,
  getApiErrorMessage,
  getCategoryMeta,
  getClassPhaseLabel,
} from '@/lib/api';
import type { ProjectClass } from '@/lib/types';

export default function ClassesPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [classes, setClasses] = useState<ProjectClass[]>([]);
  const [semesterFilter, setSemesterFilter] = useState('');
  const [courseCodeFilter, setCourseCodeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<ProjectClass | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .get<ProjectClass[]>('/classes')
      .then((res) => setClasses(res.data))
      .finally(() => setLoading(false));
  }, [user]);

  const isAdvisor = user?.role === 'ADVISOR' || user?.role === 'ADMIN';

  const semesters = useMemo(
    () => [...new Set(classes.map((c) => c.semester || '2026.1').filter(Boolean))].sort().reverse(),
    [classes],
  );

  const courseCodes = useMemo(
    () => [...new Set(classes.map((c) => c.course?.code).filter(Boolean) as string[])].sort(),
    [classes],
  );

  const filteredClasses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classes.filter((c) => {
      if (semesterFilter && (c.semester || '2026.1') !== semesterFilter) return false;
      if (courseCodeFilter && c.course?.code !== courseCodeFilter) return false;
      if (q) {
        const hay = `${c.code || ''} ${c.name} ${c.course?.code || ''} ${c.semester || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classes, semesterFilter, courseCodeFilter, search]);

  const handleDeleteClassClick = (e: React.MouseEvent, cls: ProjectClass) => {
    e.preventDefault();
    e.stopPropagation();
    setDeleteTarget(cls);
  };

  const confirmDeleteClass = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/classes/${deleteTarget.id}`);
      setClasses((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      toast.success(`Đã xóa lớp ${deleteTarget.code || deleteTarget.name}`);
      setDeleteTarget(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {isAdvisor ? 'Lớp học, Bài tập & Duyệt Đề tài' : 'Lớp học & Đăng ký Đề tài'}
            </h1>
          </div>
          {isAdvisor && (
            <Link
              href="/students"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Users className="h-4 w-4" />
              Tạo lớp & Quản lý Sinh viên
            </Link>
          )}
        </div>

        {/* Filter Bar: Semester + Course Code + Search */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="">Tất cả học kỳ</option>
              {semesters.map((s) => (
                <option key={s} value={s}>
                  Kỳ {s}
                </option>
              ))}
            </select>

            <select
              value={courseCodeFilter}
              onChange={(e) => setCourseCodeFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="">Tất cả mã môn học</option>
              {courseCodes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            {(semesterFilter || courseCodeFilter || search) && (
              <button
                onClick={() => {
                  setSemesterFilter('');
                  setCourseCodeFilter('');
                  setSearch('');
                }}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Xóa lọc
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã lớp, tên lớp, mã môn..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 sm:w-64"
            />
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div className="text-sm font-bold text-slate-900">
              Danh sách Lớp học ({filteredClasses.length} lớp)
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Kỳ học</th>
                  <th className="px-4 py-3">Mã môn học</th>
                  <th className="px-4 py-3">Mã lớp</th>
                  <th className="px-4 py-3">Tên lớp</th>
                  <th className="px-4 py-3">Loại đồ án</th>
                  <th className="px-4 py-3">Giai đoạn</th>
                  <th className="px-4 py-3">GVHD</th>
                  <th className="px-4 py-3">Thống kê</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-sm text-slate-400">
                      Đang tải danh sách lớp...
                    </td>
                  </tr>
                ) : filteredClasses.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center">
                      <BookOpen className="mx-auto h-9 w-9 text-slate-300" />
                      <p className="mt-2 text-sm font-medium text-slate-500">
                        Không tìm thấy lớp học nào phù hợp với bộ lọc.
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredClasses.map((cls) => {
                    const cat = getCategoryMeta(cls.defaultCategory);
                    const wf =
                      CLASS_WORKFLOW_META[cls.defaultCategory || 'DATN'] ||
                      CLASS_WORKFLOW_META.DATN;
                    const phase = getClassPhaseLabel(cls.phase);
                    return (
                      <tr
                        key={cls.id}
                        onClick={() => router.push(`/classes/${cls.id}`)}
                        className="cursor-pointer transition hover:bg-indigo-50/40"
                      >
                        <td className="px-4 py-3.5">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                            {cls.semester || '2026.1'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            {cls.course?.code}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-indigo-700">
                          {cls.code || '—'}
                        </td>
                        <td className="max-w-xs px-4 py-3.5">
                          <div className="font-bold text-slate-900">{cls.name}</div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${cat.cls}`}
                          >
                            {cat.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${phase.cls}`}
                          >
                            {phase.label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-700">
                          {cls.advisor?.fullName || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-[11px] text-slate-600">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium">
                              {cls._count?.enrollments ?? 0} SV
                            </span>
                            {wf.hasExercises && (
                              <span className="rounded-md bg-sky-50 px-1.5 py-0.5 font-medium text-sky-700">
                                {cls._count?.assignments ?? 0} BT
                              </span>
                            )}
                            {wf.hasTopicList && (
                              <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-medium">
                                {cls._count?.topicProposals ?? 0} ĐT
                              </span>
                            )}
                            <span className="rounded-md bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700">
                              {cls._count?.registrations ?? 0} phiếu
                            </span>
                            <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                              {cls._count?.projects ?? 0} ĐA
                            </span>
                          </div>
                        </td>
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Link
                              href={`/classes/${cls.id}`}
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                            >
                              Mở lớp
                              <ArrowRight className="h-3 w-3" />
                            </Link>
                            {isAdvisor && (
                              <button
                                onClick={(e) => handleDeleteClassClick(e, cls)}
                                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                                title="Xóa lớp"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa lớp"
        description={
          deleteTarget ? (
            <>
              Bạn có chắc muốn xóa lớp <b>{deleteTarget.code || deleteTarget.name}</b> (
              {deleteTarget.name})? Thao tác sẽ xóa bài tập, đề xuất đề tài, phiếu đăng ký và{' '}
              <b>{deleteTarget._count?.projects ?? 0} đồ án</b> thuộc lớp này.
            </>
          ) : null
        }
        confirmLabel="Xóa lớp"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDeleteClass}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
