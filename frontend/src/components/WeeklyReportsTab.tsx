'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Paperclip, Upload, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  BACKEND_URL,
  formatDateTime,
  formatFileSize,
  getApiErrorMessage,
} from '@/lib/api';
import type { Project, ReportStatus, User, WeeklyReport } from '@/lib/types';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const STATUS_BADGE: Record<ReportStatus, { label: string; cls: string }> = {
  SUBMITTED: { label: 'Đã nộp (Chờ duyệt)', cls: 'bg-amber-100 text-amber-700' },
  APPROVED: { label: 'Đã duyệt', cls: 'bg-emerald-100 text-emerald-700' },
  REVISION_REQUESTED: { label: 'Yêu cầu chỉnh sửa', cls: 'bg-rose-100 text-rose-700' },
};

export function WeeklyReportsTab({ project, user }: { project: Project; user: User }) {
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [weekNumber, setWeekNumber] = useState(1);
  const [workDone, setWorkDone] = useState('');
  const [issues, setIssues] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [score, setScore] = useState('9');
  const [pendingReview, setPendingReview] = useState<{
    reportId: string;
    status: ReportStatus;
  } | null>(null);
  const [reviewSaving, setReviewSaving] = useState(false);

  const isAdvisor = user.role === 'ADMIN' || project.advisorId === user.id;

  const loadReports = async () => {
    const { data } = await api.get<WeeklyReport[]>(`/projects/${project.id}/reports`);
    setReports(data);
    const myReports = data.filter((r) => r.authorId === user.id);
    if (myReports.length > 0) {
      setWeekNumber(Math.max(...myReports.map((r) => r.weekNumber)) + 1);
    } else {
      setWeekNumber(1);
    }
  };

  useEffect(() => {
    loadReports().catch(() => {});
  }, [project.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (file) {
      const ext = file.name.split('.').pop()?.toLowerCase();
      const allowed = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip', 'rar', 'png', 'jpg', 'jpeg', 'txt'];
      if (!allowed.includes(ext || '') || file.size > 50 * 1024 * 1024) {
        toast.error('File quá dung lượng (>50MB) hoặc định dạng không hỗ trợ');
        return;
      }
    }

    const formData = new FormData();
    formData.append('weekNumber', String(weekNumber));
    formData.append('workDone', workDone);
    if (issues) formData.append('issues', issues);
    if (nextPlan) formData.append('nextPlan', nextPlan);
    if (file) formData.append('file', file);

    setSubmitting(true);
    try {
      await api.post(`/projects/${project.id}/reports`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`Đã nộp Báo cáo Tuần ${weekNumber} thành công!`);
      setWorkDone('');
      setIssues('');
      setNextPlan('');
      setFile(null);
      loadReports();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = (reportId: string, status: ReportStatus) => {
    setPendingReview({ reportId, status });
  };

  const confirmReview = async () => {
    if (!pendingReview) return;
    setReviewSaving(true);
    try {
      await api.patch(`/reports/${pendingReview.reportId}/review`, {
        status: pendingReview.status,
        advisorFeedback: feedback,
        score: score ? Number(score) : undefined,
      });
      toast.success(
        pendingReview.status === 'APPROVED' ? 'Đã duyệt báo cáo' : 'Đã gửi yêu cầu chỉnh sửa',
      );
      setPendingReview(null);
      setReviewingId(null);
      setFeedback('');
      loadReports();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setReviewSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Submission Form (UC-07) */}
      {!isAdvisor && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-1">
          <h3 className="text-base font-bold text-slate-900">Nộp Báo cáo Tuần</h3>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tuần báo cáo</label>
              <input
                type="number"
                min={1}
                required
                value={weekNumber}
                onChange={(e) => setWeekNumber(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Công việc đã làm trong tuần *
              </label>
              <textarea
                rows={3}
                required
                value={workDone}
                onChange={(e) => setWorkDone(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                placeholder="Liệt kê các kết quả đã hoàn thành..."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Khó khăn gặp phải</label>
              <textarea
                rows={2}
                value={issues}
                onChange={(e) => setIssues(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                placeholder="Vấn đề cần GVHD tư vấn..."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Kế hoạch tuần tới</label>
              <textarea
                rows={2}
                value={nextPlan}
                onChange={(e) => setNextPlan(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                placeholder="Mục tiêu dự kiến cho tuần tiếp theo..."
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Tệp báo cáo / mã nguồn</label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center transition hover:border-indigo-400">
                <Upload className="h-5 w-5 text-slate-400" />
                <span className="mt-1 text-xs font-medium text-slate-600">
                  {file ? `${file.name} (${formatFileSize(file.size)})` : 'Chọn file .pdf, .docx hoặc .zip'}
                </span>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Đang nộp báo cáo...' : 'Nộp Báo cáo'}
            </button>
          </form>
        </div>
      )}

      {/* Reports History */}
      <div className={isAdvisor ? 'space-y-4 lg:col-span-3' : 'space-y-4 lg:col-span-2'}>
        {reports.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <FileText className="mx-auto h-10 w-10 text-slate-300" />
            <p className="mt-2 text-sm text-slate-500">Chưa có báo cáo tuần nào được nộp.</p>
          </div>
        ) : (
          reports.map((report) => {
            const badge = STATUS_BADGE[report.status];
            return (
              <div
                key={report.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-slate-900">
                        Báo cáo Tuần {report.weekNumber}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {report.score !== null && report.score !== undefined && (
                        <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                          Điểm: {report.score}/10
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">
                      Nộp bởi {report.author.fullName} • {formatDateTime(report.submittedAt)}
                    </div>
                  </div>
                  {isAdvisor && reviewingId !== report.id && (
                    <button
                      onClick={() => {
                        setReviewingId(report.id);
                        setFeedback(report.advisorFeedback || '');
                        setScore(report.score ? String(report.score) : '9');
                      }}
                      className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Duyệt & Nhận xét
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-2.5 text-sm text-slate-700">
                  <div>
                    <span className="text-xs font-bold uppercase text-slate-400">Đã hoàn thành:</span>
                    <p className="mt-0.5 whitespace-pre-line">{report.workDone}</p>
                  </div>
                  {report.issues && (
                    <div>
                      <span className="text-xs font-bold uppercase text-slate-400">Khó khăn:</span>
                      <p className="mt-0.5 whitespace-pre-line text-amber-800">{report.issues}</p>
                    </div>
                  )}
                  {report.nextPlan && (
                    <div>
                      <span className="text-xs font-bold uppercase text-slate-400">Kế hoạch tuần tới:</span>
                      <p className="mt-0.5 whitespace-pre-line">{report.nextPlan}</p>
                    </div>
                  )}
                </div>

                {report.attachments.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {report.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={`${BACKEND_URL}${att.fileUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                      >
                        <Paperclip className="h-3.5 w-3.5" />
                        {att.fileName} ({formatFileSize(att.fileSize)})
                      </a>
                    ))}
                  </div>
                )}

                {report.advisorFeedback && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
                    <span className="font-bold">Nhận xét của GVHD:</span> {report.advisorFeedback}
                  </div>
                )}

                {isAdvisor && reviewingId === report.id && (
                  <div className="mt-4 space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-xs font-medium text-slate-700">Nhận xét</label>
                        <input
                          value={feedback}
                          onChange={(e) => setFeedback(e.target.value)}
                          placeholder="Góp ý tiến độ tuần này..."
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-slate-700">Điểm (/10)</label>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.5}
                          value={score}
                          onChange={(e) => setScore(e.target.value)}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        onClick={() => setReviewingId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600"
                      >
                        Hủy
                      </button>
                      <button
                        onClick={() => handleReview(report.id, 'REVISION_REQUESTED')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                      >
                        <AlertCircle className="h-3.5 w-3.5" />
                        Yêu cầu sửa
                      </button>
                      <button
                        onClick={() => handleReview(report.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Duyệt báo cáo
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingReview)}
        title={
          pendingReview?.status === 'APPROVED'
            ? 'Xác nhận duyệt báo cáo tuần'
            : 'Xác nhận yêu cầu chỉnh sửa báo cáo'
        }
        description={
          pendingReview?.status === 'APPROVED' ? (
            <>
              Duyệt báo cáo tuần này với điểm <b>{score || '—'}/10</b> và gửi thông báo cho sinh
              viên?
            </>
          ) : (
            <>Gửi yêu cầu chỉnh sửa báo cáo tuần này kèm nhận xét cho sinh viên?</>
          )
        }
        confirmLabel={pendingReview?.status === 'APPROVED' ? 'Duyệt báo cáo' : 'Yêu cầu sửa'}
        variant={pendingReview?.status === 'APPROVED' ? 'primary' : 'danger'}
        loading={reviewSaving}
        onConfirm={confirmReview}
        onCancel={() => setPendingReview(null)}
      />
    </div>
  );
}
