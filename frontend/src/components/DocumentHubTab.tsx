'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  FileDown,
  FileText,
  FolderOpen,
  Paperclip,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  BACKEND_URL,
  formatDateTime,
  formatFileSize,
  getApiErrorMessage,
} from '@/lib/api';
import type { WeeklyReport } from '@/lib/types';

type DossierSource =
  | 'WEEKLY_REPORT'
  | 'TASK'
  | 'REGISTRATION'
  | 'TOPIC_PROPOSAL'
  | 'ASSIGNMENT'
  | 'SUBMISSION';

interface DossierFile {
  id: string;
  source: DossierSource;
  sourceLabel: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  uploadedBy: string;
  createdAt: string;
  weekNumber?: number;
}

interface DossierCompletedTask {
  id: string;
  title: string;
  description?: string | null;
  priority: string;
  completedAt: string;
  assignee?: { id: string; fullName: string; studentCode?: string | null } | null;
  milestone?: { id: string; title: string } | null;
  attachments: { id: string; fileName: string; fileUrl: string; fileSize: number }[];
}

interface ProjectDossier {
  project: {
    id: string;
    title: string;
    description?: string | null;
    type: string;
    category: string;
    progressPercent: number;
  };
  summary: {
    totalFiles: number;
    totalFileSize: number;
    weeklyReportCount: number;
    approvedReportCount: number;
    totalTasks: number;
    doneTasks: number;
    bySource: {
      WEEKLY_REPORT: number;
      TASK: number;
      PROPOSAL_REG: number;
      ASSIGNMENT: number;
    };
  };
  files: DossierFile[];
  weeklyReports: WeeklyReport[];
  completedTasks: DossierCompletedTask[];
}

const SOURCE_META: Record<DossierSource, { label: string; cls: string }> = {
  WEEKLY_REPORT: { label: 'Báo cáo tuần', cls: 'bg-[#FDF2F4] text-[#A11B2C]' },
  TASK: { label: 'Task Kanban', cls: 'bg-sky-100 text-sky-700' },
  REGISTRATION: { label: 'Đề cương ĐK', cls: 'bg-violet-100 text-violet-700' },
  TOPIC_PROPOSAL: { label: 'Đề xuất GVHD', cls: 'bg-amber-100 text-amber-700' },
  ASSIGNMENT: { label: 'Đề bài tập', cls: 'bg-slate-100 text-slate-700' },
  SUBMISSION: { label: 'Bài nộp BT', cls: 'bg-emerald-100 text-emerald-700' },
};

export function DocumentHubTab({ projectId }: { projectId: string }) {
  const [dossier, setDossier] = useState<ProjectDossier | null>(null);
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<
    'ALL' | 'WEEKLY_REPORT' | 'TASK' | 'PROPOSAL_REG' | 'ASSIGNMENT'
  >('ALL');
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const [detailFile, setDetailFile] = useState<DossierFile | null>(null);
  const [detailReport, setDetailReport] = useState<WeeklyReport | null>(null);
  const [detailTask, setDetailTask] = useState<DossierCompletedTask | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .get<ProjectDossier>(`/projects/${projectId}/dossier`)
      .then((res) => setDossier(res.data))
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [projectId]);

  const filteredFiles = useMemo(() => {
    if (!dossier) return [];
    const q = search.trim().toLowerCase();
    return dossier.files.filter((f) => {
      if (sourceFilter === 'WEEKLY_REPORT' && f.source !== 'WEEKLY_REPORT') return false;
      if (sourceFilter === 'TASK' && f.source !== 'TASK') return false;
      if (
        sourceFilter === 'PROPOSAL_REG' &&
        f.source !== 'REGISTRATION' &&
        f.source !== 'TOPIC_PROPOSAL'
      ) {
        return false;
      }
      if (
        sourceFilter === 'ASSIGNMENT' &&
        f.source !== 'ASSIGNMENT' &&
        f.source !== 'SUBMISSION'
      ) {
        return false;
      }
      if (q) {
        const hay = `${f.fileName} ${f.sourceLabel} ${f.uploadedBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dossier, sourceFilter, search]);

  const handleExportWord = async () => {
    setExporting(true);
    try {
      const res = await api.get(`/projects/${projectId}/dossier/export-word`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'application/msword;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Tong_hop_Bao_cao_${dossier?.project.title.slice(0, 30) || 'SoICT'}.doc`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('Đã xuất bản thảo tổng hợp báo cáo (.doc) — mở trực tiếp bằng Microsoft Word!');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const handleCopyAllMarkdown = async () => {
    if (!dossier) return;
    const lines: string[] = [
      `# TỔNG HỢP TÀI LIỆU & BÁO CÁO ĐỒ ÁN`,
      `**Đề tài:** ${dossier.project.title}`,
      dossier.project.description ? `**Mô tả:** ${dossier.project.description}` : '',
      `**Tiến độ:** ${dossier.project.progressPercent}% (${dossier.summary.doneTasks}/${dossier.summary.totalTasks} công việc hoàn thành)`,
      '',
      `## I. TỔNG HỢP BÁO CÁO TUẦN (${dossier.weeklyReports.length} báo cáo)`,
      ...dossier.weeklyReports.flatMap((r) => [
        `### Tuần ${r.weekNumber} — ${r.author.fullName}`,
        `- **Đã hoàn thành:** ${r.workDone}`,
        r.issues ? `- **Khó khăn:** ${r.issues}` : '',
        r.nextPlan ? `- **Kế hoạch tiếp theo:** ${r.nextPlan}` : '',
        r.advisorFeedback ? `- **Nhận xét GVHD:** ${r.advisorFeedback}` : '',
        r.attachments.length > 0
          ? `- **Tệp đính kèm:** ${r.attachments.map((a) => a.fileName).join(', ')}`
          : '',
        '',
      ]),
      `## II. CÔNG VIỆC / CHỨC NĂNG ĐÃ HOÀN THÀNH (${dossier.completedTasks.length})`,
      ...dossier.completedTasks.map(
        (t, idx) =>
          `${idx + 1}. **${t.title}**${t.assignee ? ` (${t.assignee.fullName})` : ''}${t.description ? ` — ${t.description}` : ''}`,
      ),
      '',
      `## III. DANH MỤC TỆP TÀI LIỆU (${dossier.files.length} tệp)`,
      ...dossier.files.map(
        (f, idx) => `${idx + 1}. ${f.fileName} — ${f.sourceLabel} (${formatFileSize(f.fileSize)})`,
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.filter((l) => l !== undefined).join('\n'));
      toast.success('Đã sao chép toàn bộ nội dung tổng hợp (Markdown) vào bộ nhớ tạm!');
    } catch {
      toast.error('Không thể sao chép tự động, vui lòng dùng nút Xuất file Word (.doc)');
    }
  };

  const copyWeekReport = async (r: WeeklyReport) => {
    const text = [
      `Tuần ${r.weekNumber} (${r.author.fullName}):`,
      `- Đã hoàn thành: ${r.workDone}`,
      r.issues ? `- Khó khăn: ${r.issues}` : '',
      r.nextPlan ? `- Kế hoạch tiếp theo: ${r.nextPlan}` : '',
      r.advisorFeedback ? `- Nhận xét GVHD: ${r.advisorFeedback}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Đã sao chép nội dung Báo cáo Tuần ${r.weekNumber}`);
    } catch {
      toast.error('Không thể sao chép');
    }
  };

  if (loading || !dossier) {
    return (
      <div className="py-12 text-center text-sm text-slate-400">
        Đang tổng hợp toàn bộ tài liệu &amp; báo cáo của đồ án...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action & Summary Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <FileArchive className="h-5 w-5 text-[#C02135]" />
            <h2 className="text-base font-bold text-slate-900">
              Trung tâm Tổng hợp Tài liệu &amp; Báo cáo Cuối kỳ
            </h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleCopyAllMarkdown}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <Copy className="h-4 w-4 text-slate-500" />
            Sao chép Tổng hợp (Markdown)
          </button>
          <button
            onClick={handleExportWord}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#A11B2C] disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" />
            {exporting ? 'Đang xuất file...' : 'Xuất Bản thảo Báo cáo (.doc)'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Tổng tệp tài liệu</div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900">
            {dossier.summary.totalFiles}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Dung lượng: {formatFileSize(dossier.summary.totalFileSize)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Báo cáo tuần đã nộp</div>
          <div className="mt-1.5 text-2xl font-bold text-[#C02135]">
            {dossier.summary.weeklyReportCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Đã duyệt: {dossier.summary.approvedReportCount} báo cáo
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Công việc hoàn thành</div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-600">
            {dossier.summary.doneTasks}/{dossier.summary.totalTasks}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-400">
            Tiến độ: {dossier.project.progressPercent}%
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Phân loại tệp</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
            <span className="rounded-md bg-[#FDF2F4] px-2 py-0.5 font-semibold text-[#A11B2C]">
              BC tuần: {dossier.summary.bySource.WEEKLY_REPORT}
            </span>
            <span className="rounded-md bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
              Task: {dossier.summary.bySource.TASK}
            </span>
            <span className="rounded-md bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">
              Đề cương: {dossier.summary.bySource.PROPOSAL_REG}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION 1: UNIFIED FILES TABLE */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-5 py-4 lg:flex-row lg:items-center">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-[#C02135]" />
            <h3 className="text-sm font-bold text-slate-900">
              1. Kho Tệp &amp; Tài liệu Tổng hợp ({filteredFiles.length} tệp)
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'ALL', label: 'Tất cả' },
                  { id: 'WEEKLY_REPORT', label: 'Báo cáo tuần' },
                  { id: 'TASK', label: 'Task Kanban' },
                  { id: 'PROPOSAL_REG', label: 'Đề cương / Đề tài' },
                  { id: 'ASSIGNMENT', label: 'Bài tập' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setSourceFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    sourceFilter === tab.id
                      ? 'bg-white text-[#A11B2C] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên tệp, người tải..."
                className="w-52 rounded-xl border border-slate-200 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-[#C02135]"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3">Tên tệp</th>
                <th className="px-4 py-3">Phân loại &amp; Nguồn</th>
                <th className="px-4 py-3">Người tải lên</th>
                <th className="px-4 py-3">Dung lượng</th>
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFiles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-slate-400">
                    Chưa có tệp tài liệu nào phù hợp với bộ lọc.
                  </td>
                </tr>
              ) : (
                filteredFiles.map((f, idx) => {
                  const meta = SOURCE_META[f.source];
                  return (
                    <tr
                      key={f.id}
                      onClick={() => setDetailFile(f)}
                      className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                    >
                      <td className="px-4 py-3 text-center font-mono font-semibold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <a
                          href={`${BACKEND_URL}${f.fileUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#A11B2C] hover:underline"
                        >
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{f.fileName}</span>
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                        <div className="mt-0.5 text-[11px] text-slate-500">{f.sourceLabel}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700">{f.uploadedBy}</td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                        {formatFileSize(f.fileSize)}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500">
                        {formatDateTime(f.createdAt)}
                      </td>
                      <td
                        className="px-5 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`${BACKEND_URL}${f.fileUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          download={f.fileName}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#FDF2F4] px-3 py-1.5 text-[11px] font-semibold text-[#A11B2C] hover:bg-[#FCE7EA]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Tải về
                        </a>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 2: CHRONOLOGICAL WEEKLY REPORTS DIGEST */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#C02135]" />
            <h3 className="text-sm font-bold text-slate-900">
              2. Tổng hợp Nội dung Báo cáo theo Tuần ({dossier.weeklyReports.length} báo cáo)
            </h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-24 px-4 py-3">Tuần</th>
                <th className="px-4 py-3">Tác giả</th>
                <th className="px-4 py-3">Nội dung đã hoàn thành &amp; Khó khăn</th>
                <th className="px-4 py-3">Nhận xét GVHD</th>
                <th className="px-4 py-3">Tệp đính kèm</th>
                <th className="px-5 py-3 text-right">Sao chép</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dossier.weeklyReports.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-sm text-slate-400">
                    Chưa có báo cáo tuần nào được nộp.
                  </td>
                </tr>
              ) : (
                dossier.weeklyReports.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setDetailReport(r)}
                    className="cursor-pointer align-top transition hover:bg-[#FDF2F4]/40"
                  >
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-md bg-[#FDF2F4] px-2.5 py-1 font-bold text-[#A11B2C]">
                        Tuần {r.weekNumber}
                      </span>
                      {r.score !== null && r.score !== undefined && (
                        <div className="mt-1 text-[11px] font-semibold text-emerald-700">
                          Điểm: {r.score}/10
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-slate-800">{r.author.fullName}</div>
                      <div className="text-[11px] text-slate-400">
                        {formatDateTime(r.submittedAt)}
                      </div>
                    </td>
                    <td className="max-w-md px-4 py-3.5 text-slate-700">
                      <p className="whitespace-pre-line">{r.workDone}</p>
                      {r.issues && (
                        <p className="mt-1.5 text-[11px] text-amber-800">
                          <b>Khó khăn:</b> {r.issues}
                        </p>
                      )}
                      {r.nextPlan && (
                        <p className="mt-1 text-[11px] text-slate-500">
                          <b>Kế hoạch:</b> {r.nextPlan}
                        </p>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-3.5 text-[11px] text-emerald-800">
                      {r.advisorFeedback || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                      {r.attachments.length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <div className="space-y-1">
                          {r.attachments.map((a) => (
                            <a
                              key={a.id}
                              href={`${BACKEND_URL}${a.fileUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center gap-1 text-[11px] font-medium text-[#A11B2C] hover:underline"
                            >
                              <Paperclip className="h-3 w-3 shrink-0" />
                              <span className="max-w-[160px] truncate">{a.fileName}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </td>
                    <td
                      className="px-5 py-3.5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => copyWeekReport(r)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        title="Sao chép nội dung tuần này"
                      >
                        <Copy className="h-3 w-3" />
                        Copy
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION 3: COMPLETED TASKS / FEATURES */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            <h3 className="text-sm font-bold text-slate-900">
              3. Danh sách Công việc / Chức năng đã Hoàn thành ({dossier.completedTasks.length} task)
            </h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3">Công việc / Chức năng</th>
                <th className="px-4 py-3">Cột mốc</th>
                <th className="px-4 py-3">Người thực hiện</th>
                <th className="px-4 py-3">Hoàn thành</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dossier.completedTasks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-slate-400">
                    Chưa có công việc nào ở trạng thái Hoàn thành (DONE).
                  </td>
                </tr>
              ) : (
                dossier.completedTasks.map((t, idx) => (
                  <tr
                    key={t.id}
                    onClick={() => setDetailTask(t)}
                    className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                  >
                    <td className="px-4 py-3 text-center font-mono font-semibold text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="max-w-md px-4 py-3">
                      <div className="font-bold text-slate-900">{t.title}</div>
                      {t.description && (
                        <div className="mt-0.5 text-[11px] text-slate-500">{t.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{t.milestone?.title || '—'}</td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {t.assignee?.fullName || '—'}
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-500">
                      {formatDateTime(t.completedAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: File Detail */}
      {detailFile && (
        <div
          onClick={() => setDetailFile(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${SOURCE_META[detailFile.source].cls}`}
                >
                  {SOURCE_META[detailFile.source].label}
                </span>
                <h2 className="mt-2 break-all text-lg font-bold text-slate-900">
                  {detailFile.fileName}
                </h2>
              </div>
              <button
                onClick={() => setDetailFile(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-2.5 text-sm text-slate-700">
              <div>
                <span className="text-xs font-semibold text-slate-400">Nguồn / Ngữ cảnh:</span>
                <div className="font-semibold text-slate-800">{detailFile.sourceLabel}</div>
              </div>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs">
                <div>
                  <span className="text-slate-400">Người tải lên:</span>
                  <div className="font-bold text-slate-800">{detailFile.uploadedBy}</div>
                </div>
                <div>
                  <span className="text-slate-400">Dung lượng &amp; Thời gian:</span>
                  <div className="font-bold text-slate-800">
                    {formatFileSize(detailFile.fileSize)} • {formatDateTime(detailFile.createdAt)}
                  </div>
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailFile(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
              <a
                href={`${BACKEND_URL}${detailFile.fileUrl}`}
                target="_blank"
                rel="noreferrer"
                download={detailFile.fileName}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-5 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
              >
                <Download className="h-3.5 w-3.5" />
                Tải tệp về
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal 2: Weekly Report Detail */}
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
                  <span className="rounded-md bg-[#FDF2F4] px-2.5 py-0.5 text-xs font-bold text-[#A11B2C]">
                    Báo cáo Tuần {detailReport.weekNumber}
                  </span>
                  {detailReport.score !== null && detailReport.score !== undefined && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                      Điểm: {detailReport.score}/10
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900">
                  {detailReport.author.fullName}
                </h2>
                <div className="text-xs text-slate-500">
                  Nộp lúc: {formatDateTime(detailReport.submittedAt)}
                </div>
              </div>
              <button
                onClick={() => setDetailReport(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1 text-xs font-bold uppercase text-slate-400">
                  Công việc đã hoàn thành
                </div>
                <div className="whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {detailReport.workDone}
                </div>
              </div>
              {detailReport.issues && (
                <div>
                  <div className="mb-1 text-xs font-bold uppercase text-amber-600">Khó khăn</div>
                  <div className="whitespace-pre-line rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900">
                    {detailReport.issues}
                  </div>
                </div>
              )}
              {detailReport.nextPlan && (
                <div>
                  <div className="mb-1 text-xs font-bold uppercase text-slate-400">
                    Kế hoạch tuần tiếp theo
                  </div>
                  <div className="whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800">
                    {detailReport.nextPlan}
                  </div>
                </div>
              )}
              {detailReport.advisorFeedback && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
                  <b>Nhận xét của GVHD:</b> {detailReport.advisorFeedback}
                </div>
              )}
              {detailReport.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {detailReport.attachments.map((a) => (
                    <a
                      key={a.id}
                      href={`${BACKEND_URL}${a.fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#A11B2C] hover:bg-[#FDF2F4]"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      {a.fileName} ({formatFileSize(a.fileSize)})
                    </a>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailReport(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => copyWeekReport(detailReport)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-4 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
              >
                <Copy className="h-3.5 w-3.5" />
                Sao chép nội dung
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 3: Completed Task Detail */}
      {detailTask && (
        <div
          onClick={() => setDetailTask(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  Đã hoàn thành (DONE)
                </span>
                <h2 className="mt-2 text-xl font-bold text-slate-900">{detailTask.title}</h2>
                <div className="mt-1 text-xs text-slate-500">
                  Người thực hiện: <b>{detailTask.assignee?.fullName || '—'}</b> • Cột mốc:{' '}
                  <b>{detailTask.milestone?.title || '—'}</b> • Hoàn thành:{' '}
                  {formatDateTime(detailTask.completedAt)}
                </div>
              </div>
              <button
                onClick={() => setDetailTask(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              <div>
                <div className="mb-1 text-xs font-bold uppercase text-slate-400">
                  Mô tả chi tiết
                </div>
                <div className="min-h-[90px] whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {detailTask.description || 'Không có mô tả chi tiết.'}
                </div>
              </div>
              {detailTask.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {detailTask.attachments.map((a) => (
                    <a
                      key={a.id}
                      href={`${BACKEND_URL}${a.fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#A11B2C] hover:bg-[#FDF2F4]"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      {a.fileName} ({formatFileSize(a.fileSize)})
                    </a>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailTask(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
