'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  Paperclip,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
  api,
  BACKEND_URL,
  formatDateTime,
  formatFileSize,
  getApiErrorMessage,
} from '@/lib/api';
import type { Attachment, ProjectCategory, ProjectType, ReportStatus } from '@/lib/types';

export interface ClassWeeklyReportItem {
  id: string;
  projectId: string;
  authorId: string;
  weekNumber: number;
  workDone: string;
  issues?: string | null;
  nextPlan?: string | null;
  status: ReportStatus;
  advisorFeedback?: string | null;
  submittedAt: string;
  reviewedAt?: string | null;
  author: {
    id: string;
    fullName: string;
    email: string;
    studentCode?: string | null;
  };
  project: {
    id: string;
    title: string;
    type: ProjectType;
    category: ProjectCategory;
  };
  attachments: Attachment[];
}

interface Props {
  classId: string;
  isAdvisor: boolean;
  onCountChange?: (count: number) => void;
}

const STATUS_META: Record<
  ReportStatus,
  { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }
> = {
  SUBMITTED: {
    label: 'Chờ duyệt',
    cls: 'bg-amber-100 text-amber-700',
    icon: Clock,
  },
  APPROVED: {
    label: 'Đã duyệt',
    cls: 'bg-emerald-100 text-emerald-700',
    icon: CheckCircle2,
  },
  REVISION_REQUESTED: {
    label: 'Yêu cầu sửa',
    cls: 'bg-rose-100 text-rose-700',
    icon: AlertCircle,
  },
};

export function ClassWeeklyReportsPanel({ classId, isAdvisor, onCountChange }: Props) {
  const [reports, setReports] = useState<ClassWeeklyReportItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatus>('ALL');
  const [weekFilter, setWeekFilter] = useState<string>('');
  const [projectFilter, setProjectFilter] = useState<string>('');
  const [search, setSearch] = useState('');

  const [detailReport, setDetailReport] = useState<ClassWeeklyReportItem | null>(null);
  const [feedback, setFeedback] = useState('');
  const [confirmState, setConfirmState] = useState<{
    report: ClassWeeklyReportItem;
    status: ReportStatus;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadReports = useCallback(async () => {
    try {
      const { data } = await api.get<ClassWeeklyReportItem[]>(`/classes/${classId}/reports`);
      setReports(data);
      onCountChange?.(data.length);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [classId, onCountChange]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useEffect(() => {
    const onRefresh = () => loadReports();
    window.addEventListener('datn:refresh', onRefresh);
    return () => window.removeEventListener('datn:refresh', onRefresh);
  }, [loadReports]);

  const weeks = useMemo(
    () => Array.from(new Set(reports.map((r) => r.weekNumber))).sort((a, b) => b - a),
    [reports],
  );

  const projectOptions = useMemo(() => {
    const map = new Map<string, { id: string; title: string; type: ProjectType }>();
    for (const r of reports) {
      if (!map.has(r.project.id)) {
        map.set(r.project.id, {
          id: r.project.id,
          title: r.project.title,
          type: r.project.type,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [reports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (weekFilter && String(r.weekNumber) !== weekFilter) return false;
      if (projectFilter && r.projectId !== projectFilter) return false;
      if (q) {
        const hay = [
          r.project.title,
          r.author.fullName,
          r.author.studentCode || '',
          r.workDone,
          r.issues || '',
          r.nextPlan || '',
          `tuần ${r.weekNumber}`,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, statusFilter, weekFilter, projectFilter, search]);

  const openDetail = (r: ClassWeeklyReportItem) => {
    setDetailReport(r);
    setFeedback(r.advisorFeedback || '');
  };

  const executeReview = async () => {
    if (!confirmState) return;
    setSubmitting(true);
    try {
      await api.patch(`/reports/${confirmState.report.id}/review`, {
        status: confirmState.status,
        advisorFeedback: feedback.trim() || undefined,
      });
      toast.success(
        confirmState.status === 'APPROVED'
          ? `Đã duyệt Báo cáo Tuần ${confirmState.report.weekNumber}`
          : `Đã gửi yêu cầu chỉnh sửa Báo cáo Tuần ${confirmState.report.weekNumber}`,
      );
      setConfirmState(null);
      setDetailReport(null);
      setFeedback('');
      await loadReports();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = reports.filter((r) => r.status === 'SUBMITTED').length;
  const approvedCount = reports.filter((r) => r.status === 'APPROVED').length;
  const revisionCount = reports.filter((r) => r.status === 'REVISION_REQUESTED').length;

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
          {[
            { key: 'ALL' as const, label: `Tất cả (${reports.length})` },
            { key: 'SUBMITTED' as const, label: `Chờ duyệt (${pendingCount})` },
            { key: 'APPROVED' as const, label: `Đã duyệt (${approvedCount})` },
            { key: 'REVISION_REQUESTED' as const, label: `Yêu cầu sửa (${revisionCount})` },
          ].map((item) => (
            <button
              key={item.key}
              onClick={() => setStatusFilter(item.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === item.key
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <select
            value={weekFilter}
            onChange={(e) => setWeekFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
          >
            <option value="">Tất cả Tuần</option>
            {weeks.map((w) => (
              <option key={w} value={String(w)}>
                Tuần {w}
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
          >
            <option value="">Tất cả Đồ án</option>
            {projectOptions.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({p.type === 'GROUP' ? 'Nhóm' : 'Cá nhân'})
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm đồ án, sinh viên..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 sm:w-52"
            />
          </div>
        </div>
      </div>

      {/* Reports Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="w-24 px-4 py-3">Tuần</th>
                <th className="px-4 py-3">Đồ án / Nhóm</th>
                <th className="px-4 py-3">Người nộp</th>
                <th className="px-4 py-3">Nội dung đã hoàn thành</th>
                <th className="px-4 py-3">Tệp đính kèm</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-slate-400">
                    Đang tải danh sách báo cáo tuần...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center">
                    <FileText className="mx-auto h-9 w-9 text-slate-300" />
                    <p className="mt-2 text-sm text-slate-500">
                      Chưa có báo cáo tuần nào phù hợp.
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((r, idx) => {
                  const meta = STATUS_META[r.status] || STATUS_META.SUBMITTED;
                  const StatusIcon = meta.icon;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => openDetail(r)}
                      className="cursor-pointer transition hover:bg-indigo-50/40"
                    >
                      <td className="px-4 py-3.5 text-center font-medium text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-lg bg-[#FDF2F4] px-2.5 py-1 text-[11px] font-bold text-[#A11B2C]">
                          Tuần {r.weekNumber}
                        </span>
                      </td>
                      <td className="max-w-[220px] px-4 py-3.5">
                        <div className="font-bold text-slate-900">{r.project.title}</div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              r.project.type === 'GROUP'
                                ? 'bg-violet-100 text-violet-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {r.project.type === 'GROUP' ? 'Nhóm' : 'Cá nhân'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-800">{r.author.fullName}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {r.author.studentCode ? `${r.author.studentCode} • ` : ''}
                          {formatDateTime(r.submittedAt)}
                        </div>
                      </td>
                      <td className="max-w-[260px] px-4 py-3.5 text-slate-600">
                        <div className="line-clamp-2 whitespace-pre-wrap">{r.workDone}</div>
                      </td>
                      <td
                        className="px-4 py-3.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {r.attachments.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {r.attachments.map((att) => (
                              <a
                                key={att.id}
                                href={`${BACKEND_URL}${att.fileUrl}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50"
                              >
                                <Paperclip className="h-3 w-3 shrink-0" />
                                <span className="max-w-[120px] truncate">{att.fileName}</span>
                              </a>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.cls}`}
                        >
                          <StatusIcon className="h-3 w-3" />
                          {meta.label}
                        </span>
                      </td>
                      <td
                        className="px-4 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => openDetail(r)}
                          className="rounded-lg bg-indigo-50 px-3 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                        >
                          {isAdvisor ? 'Xem & Duyệt' : 'Xem chi tiết'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Zoom Detail & Review Modal */}
      {detailReport && (
        <div
          onClick={() => setDetailReport(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-lg bg-[#FDF2F4] px-2.5 py-0.5 text-xs font-bold text-[#A11B2C]">
                    Báo cáo Tuần {detailReport.weekNumber}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      detailReport.project.type === 'GROUP'
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {detailReport.project.type === 'GROUP' ? 'Đồ án Nhóm' : 'Đồ án Cá nhân'}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      (STATUS_META[detailReport.status] || STATUS_META.SUBMITTED).cls
                    }`}
                  >
                    {(STATUS_META[detailReport.status] || STATUS_META.SUBMITTED).label}
                  </span>
                </div>
                <h2 className="mt-2.5 text-lg font-bold text-slate-900">
                  {detailReport.project.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    Người nộp: <b className="text-slate-800">{detailReport.author.fullName}</b>
                    {detailReport.author.studentCode ? ` (${detailReport.author.studentCode})` : ''}
                  </span>
                  <span>•</span>
                  <span>Nộp lúc: {formatDateTime(detailReport.submittedAt)}</span>
                </div>
              </div>
              <button
                onClick={() => setDetailReport(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                  Đã hoàn thành
                </div>
                <div className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {detailReport.workDone}
                </div>
              </div>

              {detailReport.issues && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                    Khó khăn / Vướng mắc
                  </div>
                  <div className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-amber-950">
                    {detailReport.issues}
                  </div>
                </div>
              )}

              {detailReport.nextPlan && (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    Kế hoạch tuần tới
                  </div>
                  <div className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                    {detailReport.nextPlan}
                  </div>
                </div>
              )}

              {detailReport.attachments.length > 0 && (
                <div>
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    Tệp đính kèm ({detailReport.attachments.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detailReport.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={`${BACKEND_URL}${att.fileUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        <Paperclip className="h-3.5 w-3.5 shrink-0" />
                        <span>{att.fileName}</span>
                        <span className="text-[11px] font-normal text-slate-400">
                          ({formatFileSize(att.fileSize)})
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {detailReport.advisorFeedback && !isAdvisor && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                    Nhận xét của GVHD
                  </div>
                  <div className="mt-1.5 whitespace-pre-wrap text-sm text-emerald-950">
                    {detailReport.advisorFeedback}
                  </div>
                </div>
              )}

              {isAdvisor && (
                <div className="rounded-xl border border-[#f5c2c9] bg-[#FDF2F4]/60 p-4">
                  <label className="mb-1.5 block text-xs font-bold text-[#8C1524]">
                    Nhận xét của Giảng viên
                  </label>
                  <textarea
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Nhập nhận xét cho báo cáo tuần này (không bắt buộc)..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/projects/${detailReport.projectId}?tab=reports`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                    >
                      Mở chi tiết đồ án
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({ report: detailReport, status: 'REVISION_REQUESTED' })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        <AlertCircle className="h-3.5 w-3.5" />
                        Yêu cầu sửa
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({ report: detailReport, status: 'APPROVED' })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Duyệt báo cáo
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!isAdvisor && (
                <div className="flex justify-end pt-2">
                  <Link
                    href={`/projects/${detailReport.projectId}?tab=reports`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Mở trong đồ án
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={
          confirmState?.status === 'APPROVED'
            ? 'Xác nhận duyệt báo cáo tuần'
            : 'Xác nhận yêu cầu chỉnh sửa báo cáo'
        }
        description={
          confirmState ? (
            <>
              Bạn chắc chắn muốn{' '}
              <b>{confirmState.status === 'APPROVED' ? 'duyệt' : 'yêu cầu chỉnh sửa'}</b>{' '}
              Báo cáo Tuần {confirmState.report.weekNumber} của sinh viên{' '}
              <b>{confirmState.report.author.fullName}</b> (đồ án{' '}
              <b>{confirmState.report.project.title}</b>)?
            </>
          ) : (
            ''
          )
        }
        confirmLabel={confirmState?.status === 'APPROVED' ? 'Duyệt báo cáo' : 'Yêu cầu sửa'}
        variant={confirmState?.status === 'APPROVED' ? 'primary' : 'danger'}
        loading={submitting}
        onConfirm={executeReview}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
