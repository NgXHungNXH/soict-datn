'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, FileArchive, FolderKanban } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { DocumentHubTab } from '@/components/DocumentHubTab';
import { useAuth } from '@/context/AuthContext';
import { api, getApiErrorMessage, getCategoryMeta } from '@/lib/api';
import type { Project } from '@/lib/types';

export default function DocumentsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    api
      .get<Project[]>('/projects')
      .then((res) => {
        setProjects(res.data);
        if (res.data.length > 0) {
          setSelectedProjectId((prev) => prev || res.data[0].id);
        }
      })
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [user]);

  const selectedProject = projects.find((p) => p.id === selectedProjectId) || null;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Tổng hợp Tài liệu &amp; Báo cáo
            </h1>
          </div>
          {selectedProject && (
            <Link
              href={`/projects/${selectedProject.id}`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Mở Không gian Đồ án
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">
            Đang tải danh sách đồ án...
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <FileArchive className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-600">
              Bạn chưa tham gia đồ án nào để tổng hợp tài liệu.
            </p>
            <Link
              href="/classes"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
            >
              <FolderKanban className="h-4 w-4" />
              Đi tới Lớp học &amp; Đăng ký Đề tài
            </Link>
          </div>
        ) : (
          <>
            {/* Project Selector Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
                <div className="text-sm font-bold text-slate-900">
                  Chọn Đồ án cần tổng hợp ({projects.length} đồ án)
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Tên đề tài</th>
                      <th className="px-4 py-3">Hình thức / Thể loại</th>
                      <th className="px-4 py-3">Lớp</th>
                      <th className="px-4 py-3">Thành viên</th>
                      <th className="px-4 py-3 text-right">Chọn</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {projects.map((p) => {
                      const active = p.id === selectedProjectId;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedProjectId(p.id)}
                          className={`cursor-pointer transition ${
                            active ? 'bg-[#FDF2F4]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="px-4 py-3 font-bold text-slate-900">{p.title}</td>
                          <td className="px-4 py-3">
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
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                            {p.projectClass.code || p.projectClass.course.code} —{' '}
                            {p.projectClass.name}
                          </td>
                          <td className="max-w-[200px] px-4 py-3 text-slate-600">
                            {p.members.map((m) => m.user.fullName).join(', ')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                active
                                  ? 'bg-[#C02135] text-white'
                                  : 'border border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {active ? 'Đang xem' : 'Chọn'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedProjectId && <DocumentHubTab projectId={selectedProjectId} />}
          </>
        )}
      </div>
    </AppShell>
  );
}
