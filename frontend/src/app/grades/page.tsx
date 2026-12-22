'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, ExternalLink, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { api, formatDateTime, getApiErrorMessage, getCategoryMeta } from '@/lib/api';
import type { ProjectCategory, ProjectType } from '@/lib/types';

interface MyGradeRow {
  memberId: string;
  projectId: string;
  projectTitle: string;
  projectType: ProjectType;
  category: ProjectCategory;
  role: string;
  classCode: string;
  className: string;
  courseCode: string;
  semester: string;
  advisorName: string;
  processScore: number | null;
  finalScore: number | null;
  totalScore: number | null;
  gradeComment: string | null;
  gradedAt: string | null;
}

export default function MyGradesPage() {
  const { user } = useAuth();
  const [grades, setGrades] = useState<MyGradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<MyGradeRow | null>(null);

  useEffect(() => {
    if (!user) return;
    api
      .get<MyGradeRow[]>('/projects/my-grades')
      .then((res) => setGrades(res.data))
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Bảng điểm Đồ án</h1>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-3 text-center">STT</th>
                  <th className="px-4 py-3">Kỳ</th>
                  <th className="px-4 py-3">Lớp / Môn</th>
                  <th className="px-4 py-3">Thể loại</th>
                  <th className="px-4 py-3">Đề tài</th>
                  <th className="px-4 py-3">GVHD</th>
                  <th className="px-3 py-3 text-center">Điểm QT</th>
                  <th className="px-3 py-3 text-center">Điểm CK</th>
                  <th className="px-3 py-3 text-center">Tổng kết</th>
                  <th className="px-4 py-3">Nhận xét</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="px-6 py-12 text-center text-slate-400">
                      Đang tải bảng điểm...
                    </td>
                  </tr>
                ) : grades.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-6 py-12 text-center">
                      <Award className="mx-auto h-9 w-9 text-slate-300" />
                      <p className="mt-2 text-sm text-slate-500">Chưa có điểm đồ án nào.</p>
                    </td>
                  </tr>
                ) : (
                  grades.map((g, idx) => (
                    <tr
                      key={g.memberId}
                      onClick={() => setDetail(g)}
                      className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                    >
                      <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                          {g.semester}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-bold text-slate-900">{g.courseCode}</div>
                        <div className="text-[11px] text-slate-500">{g.classCode}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${getCategoryMeta(g.category).cls}`}
                        >
                          {getCategoryMeta(g.category).label}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3.5 font-bold text-slate-900">
                        {g.projectTitle}
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{g.advisorName}</td>
                      <td className="px-3 py-3.5 text-center font-mono font-semibold text-slate-800">
                        {g.processScore !== null ? g.processScore : '—'}
                      </td>
                      <td className="px-3 py-3.5 text-center font-mono font-semibold text-slate-800">
                        {g.finalScore !== null ? g.finalScore : '—'}
                      </td>
                      <td className="px-3 py-3.5 text-center">
                        {g.totalScore !== null ? (
                          <span className="inline-flex rounded-full bg-[#FDF2F4] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#C02135] ring-1 ring-[#f9d0d7]">
                            {g.totalScore}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="max-w-[200px] truncate px-4 py-3.5 text-[11px] text-slate-600">
                        {g.gradeComment || <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Zoom Detail Modal */}
      {detail && (
        <div
          onClick={() => setDetail(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${getCategoryMeta(detail.category).cls}`}
                  >
                    {getCategoryMeta(detail.category).label}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                    {detail.courseCode} • {detail.classCode} • Kỳ {detail.semester}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-bold text-slate-900">{detail.projectTitle}</h2>
                <div className="mt-1 text-xs text-slate-500">
                  GVHD: <b>{detail.advisorName}</b>
                  {detail.gradedAt ? ` • Chấm lúc: ${formatDateTime(detail.gradedAt)}` : ''}
                </div>
              </div>
              <button
                onClick={() => setDetail(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Điểm Quá trình (QT)</div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {detail.processScore !== null ? detail.processScore : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-xs text-slate-500">Điểm Cuối kỳ (CK)</div>
                <div className="mt-1.5 text-2xl font-bold text-slate-900">
                  {detail.finalScore !== null ? detail.finalScore : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#f9d0d7] bg-[#FDF2F4] p-4">
                <div className="text-xs font-bold text-[#A11B2C]">Điểm Tổng kết</div>
                <div className="mt-1.5 text-2xl font-extrabold text-[#C02135]">
                  {detail.totalScore !== null ? `${detail.totalScore} / 10` : 'Chưa có'}
                </div>
              </div>
            </div>

            {detail.gradeComment && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
                <b>Nhận xét của GVHD:</b> {detail.gradeComment}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                onClick={() => setDetail(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
              <Link
                href={`/projects/${detail.projectId}?tab=grades`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Mở Đồ án
              </Link>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
