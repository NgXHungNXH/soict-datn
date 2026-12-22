'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  Paperclip,
  Plus,
  Trash2,
  Upload,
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
import type { ClassNotice, ClassNoticeType } from '@/lib/types';

export function ClassNoticesPanel({
  classId,
  isAdvisor,
  projectId,
  projectTitle,
  classProjects,
  enrolledCount,
  fixedType,
}: {
  classId: string;
  isAdvisor: boolean;
  projectId?: string;
  projectTitle?: string;
  classProjects?: { id: string; title: string; type: string }[];
  enrolledCount?: number;
  fixedType?: ClassNoticeType;
}) {
  const [notices, setNotices] = useState<ClassNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'ALL' | ClassNoticeType>(fixedType || 'ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'CLASS' | 'PROJECT'>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailNotice, setDetailNotice] = useState<ClassNotice | null>(null);

  // Advisor create modal
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    type: (fixedType || 'SUBMISSION_REQ') as ClassNoticeType,
    targetProjectId: projectId || '',
    title: '',
    content: '',
    dueDate: '',
  });
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  // Student submit modal
  const [submitTarget, setSubmitTarget] = useState<ClassNotice | null>(null);
  const [submitContent, setSubmitContent] = useState('');
  const [submitFile, setSubmitFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<ClassNotice | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadNotices = useCallback(async () => {
    try {
      const { data } = await api.get<ClassNotice[]>(`/classes/${classId}/notices`, {
        params: projectId ? { projectId } : undefined,
      });
      setNotices(data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [classId, projectId]);

  useEffect(() => {
    if (classId) loadNotices();
  }, [classId, loadNotices]);

  useEffect(() => {
    if (fixedType) {
      setFilterType(fixedType);
      setCreateForm((prev) => ({ ...prev, type: fixedType }));
    }
  }, [fixedType]);

  const effectiveType = fixedType || filterType;
  const isMaterialOnly = fixedType === 'MATERIAL';

  const typeScoped = useMemo(() => {
    if (effectiveType === 'ALL') return notices;
    return notices.filter((n) => n.type === effectiveType);
  }, [notices, effectiveType]);

  const filtered = useMemo(() => {
    if (scopeFilter === 'CLASS') return typeScoped.filter((n) => !n.projectId);
    if (scopeFilter === 'PROJECT') return typeScoped.filter((n) => Boolean(n.projectId));
    return typeScoped;
  }, [typeScoped, scopeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const fd = new FormData();
      fd.append('type', createForm.type);
      fd.append('title', createForm.title);
      if (createForm.targetProjectId) fd.append('projectId', createForm.targetProjectId);
      if (createForm.content) fd.append('content', createForm.content);
      if (createForm.type === 'SUBMISSION_REQ' && createForm.dueDate) {
        fd.append('dueDate', new Date(createForm.dueDate).toISOString());
      }
      if (createFile) fd.append('file', createFile);

      await api.post(`/classes/${classId}/notices`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(
        createForm.targetProjectId
          ? 'Đã gửi yêu cầu / tài liệu riêng cho đồ án và thông báo tới thành viên!'
          : createForm.type === 'SUBMISSION_REQ'
            ? 'Đã gửi lịch nộp yêu cầu và thông báo tới toàn bộ lớp!'
            : 'Đã gửi tài liệu tham khảo chung tới toàn bộ lớp!',
      );
      setShowCreate(false);
      setCreateForm({
        type: fixedType || 'SUBMISSION_REQ',
        targetProjectId: projectId || '',
        title: '',
        content: '',
        dueDate: '',
      });
      setCreateFile(null);
      loadNotices();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSubmitNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      if (submitContent) fd.append('content', submitContent);
      if (projectId) fd.append('projectId', projectId);
      if (submitFile) fd.append('file', submitFile);

      await api.post(`/notices/${submitTarget.id}/submit`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Đã nộp bài theo yêu cầu của giảng viên!');
      setSubmitTarget(null);
      setSubmitContent('');
      setSubmitFile(null);
      loadNotices();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/notices/${deleteTarget.id}`);
      toast.success('Đã xóa mục yêu cầu / tài liệu');
      setDeleteTarget(null);
      loadNotices();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {fixedType ? (
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            {(
              [
                { id: 'ALL', label: `Tất cả (${typeScoped.length})` },
                {
                  id: 'CLASS',
                  label: `Chung cả lớp (${typeScoped.filter((n) => !n.projectId).length})`,
                },
                {
                  id: 'PROJECT',
                  label: `Riêng đồ án (${typeScoped.filter((n) => Boolean(n.projectId)).length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setScopeFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  scopeFilter === tab.id ? 'bg-white text-[#A11B2C] shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
            {(
              [
                { id: 'ALL', label: `Tất cả (${notices.length})` },
                {
                  id: 'SUBMISSION_REQ',
                  label: `Yêu cầu nộp bài (${notices.filter((n) => n.type === 'SUBMISSION_REQ').length})`,
                },
                {
                  id: 'MATERIAL',
                  label: `Tài liệu tham khảo (${notices.filter((n) => n.type === 'MATERIAL').length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterType === tab.id ? 'bg-white text-[#A11B2C] shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {isAdvisor && (
          <button
            onClick={() => {
              setCreateForm((prev) => ({
                ...prev,
                type: fixedType || prev.type,
                targetProjectId: projectId || '',
              }));
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#A11B2C]"
          >
            <Plus className="h-4 w-4" />
            {fixedType === 'MATERIAL'
              ? 'Gửi tài liệu tham khảo'
              : fixedType === 'SUBMISSION_REQ'
                ? 'Tạo yêu cầu nộp bài'
                : projectId
                  ? 'Giao yêu cầu / Gửi tài liệu'
                  : 'Giao yêu cầu / Gửi tài liệu lớp'}
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3">{fixedType ? 'Phạm vi' : 'Loại'}</th>
                <th className="px-4 py-3">Tiêu đề &amp; Nội dung</th>
                {!isMaterialOnly && <th className="px-4 py-3">Hạn nộp</th>}
                <th className="px-4 py-3">Tệp của GVHD</th>
                {!isMaterialOnly && (
                  <th className="px-4 py-3">{isAdvisor ? 'Đã nộp' : 'Trạng thái nộp'}</th>
                )}
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={isMaterialOnly ? 5 : 7} className="px-6 py-10 text-center text-slate-400">
                    Đang tải danh sách...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={isMaterialOnly ? 5 : 7} className="px-6 py-10 text-center text-slate-400">
                    {fixedType === 'MATERIAL'
                      ? 'Chưa có tài liệu tham khảo nào.'
                      : fixedType === 'SUBMISSION_REQ'
                        ? 'Chưa có yêu cầu nộp bài nào.'
                        : 'Chưa có yêu cầu nộp bài hoặc tài liệu tham khảo nào.'}
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => {
                  const isReq = item.type === 'SUBMISSION_REQ';
                  const isOverdue =
                    isReq && item.dueDate && new Date(item.dueDate).getTime() < Date.now();
                  const mySub = !isAdvisor ? item.submissions[0] : null;
                  const subCount = item._count?.submissions ?? item.submissions.length;

                  return (
                    <React.Fragment key={item.id}>
                      <tr
                        onClick={() => setDetailNotice(item)}
                        className="cursor-pointer align-top transition hover:bg-[#FDF2F4]/40"
                      >
                        <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex flex-col items-start gap-1">
                            {isReq ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[10px] font-bold text-[#A11B2C]">
                                <CalendarClock className="h-3 w-3" />
                                Lịch nộp
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-bold text-sky-700">
                                <BookOpen className="h-3 w-3" />
                                Tài liệu
                              </span>
                            )}
                            {item.project ? (
                              <span
                                className="inline-flex max-w-[140px] truncate rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700"
                                title={`Riêng cho đồ án: ${item.project.title}`}
                              >
                                Riêng: {item.project.title}
                              </span>
                            ) : (
                              <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                Chung cả lớp
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="max-w-md px-4 py-3.5">
                          <div className="font-bold text-slate-900">{item.title}</div>
                          {item.content && (
                            <p className="mt-0.5 whitespace-pre-line text-[11px] text-slate-600">
                              {item.content}
                            </p>
                          )}
                          <div className="mt-1 text-[10px] text-slate-400">
                            Đăng lúc {formatDateTime(item.createdAt)}
                          </div>
                        </td>
                        {!isMaterialOnly && (
                          <td className="px-4 py-3.5 text-[11px]">
                            {isReq && item.dueDate ? (
                              <div>
                                <div className="font-semibold text-slate-800">
                                  {formatDateTime(item.dueDate)}
                                </div>
                                {isOverdue && (!mySub || isAdvisor) && (
                                  <span className="mt-0.5 inline-flex rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                    Đã quá hạn
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                          {item.fileUrl ? (
                            <a
                              href={`${BACKEND_URL}${item.fileUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-[#A11B2C] hover:bg-[#FDF2F4]"
                            >
                              <Download className="h-3 w-3 shrink-0" />
                              <span className="max-w-[160px] truncate">
                                {item.fileName || 'Tải tệp'}
                              </span>
                            </a>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        {!isMaterialOnly && (
                          <td className="px-4 py-3.5">
                          {!isReq ? (
                            <span className="text-[11px] text-slate-400">Xem / Tải về</span>
                          ) : isAdvisor ? (
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                              {subCount}
                              {typeof enrolledCount === 'number' ? `/${enrolledCount}` : ''} bài nộp
                            </span>
                          ) : mySub ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-3 w-3" />
                                Đã nộp ({mySub.student.fullName})
                              </span>
                              <div className="text-[10px] text-slate-400">
                                {formatDateTime(mySub.submittedAt)}
                              </div>
                              {mySub.fileUrl && (
                                <a
                                  href={`${BACKEND_URL}${mySub.fileUrl}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A11B2C] underline"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  <span className="max-w-[150px] truncate">{mySub.fileName}</span>
                                </a>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              Chưa nộp
                            </span>
                          )}
                        </td>
                        )}
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isAdvisor ? (
                              <>
                                {isReq && (
                                  <button
                                    onClick={() =>
                                      setExpandedId(expandedId === item.id ? null : item.id)
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                    {expandedId === item.id ? 'Ẩn bài nộp' : 'Xem bài nộp'}
                                  </button>
                                )}
                                <button
                                  onClick={() => setDeleteTarget(item)}
                                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                  title="Xóa"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            ) : isReq ? (
                              <button
                                onClick={() => {
                                  setSubmitTarget(item);
                                  setSubmitContent(mySub?.content || '');
                                  setSubmitFile(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#C02135] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#A11B2C]"
                              >
                                <Upload className="h-3.5 w-3.5" />
                                {mySub ? 'Nộp lại' : 'Nộp bài'}
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Advisor expanded submissions sub-table */}
                      {isAdvisor && expandedId === item.id && isReq && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={7} className="px-6 py-4">
                            {item.submissions.length === 0 ? (
                              <div className="text-center text-xs text-slate-400">
                                Chưa có sinh viên nào nộp bài cho yêu cầu này.
                              </div>
                            ) : (
                              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-slate-100 text-[10px] uppercase text-slate-500">
                                    <tr>
                                      <th className="px-3 py-2">Sinh viên</th>
                                      <th className="px-3 py-2">Đồ án</th>
                                      <th className="px-3 py-2">Ghi chú</th>
                                      <th className="px-3 py-2">Tệp nộp</th>
                                      <th className="px-3 py-2">Thời gian nộp</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {item.submissions.map((sub) => {
                                      const late =
                                        item.dueDate &&
                                        new Date(sub.submittedAt).getTime() >
                                          new Date(item.dueDate).getTime();
                                      return (
                                        <tr key={sub.id}>
                                          <td className="px-3 py-2 font-semibold text-slate-800">
                                            {sub.student.fullName}{' '}
                                            <span className="font-mono text-[10px] text-slate-400">
                                              ({sub.student.studentCode})
                                            </span>
                                          </td>
                                          <td className="px-3 py-2 text-slate-600">
                                            {sub.project?.title || '—'}
                                          </td>
                                          <td className="max-w-xs px-3 py-2 text-slate-600">
                                            {sub.content || '—'}
                                          </td>
                                          <td className="px-3 py-2">
                                            {sub.fileUrl ? (
                                              <a
                                                href={`${BACKEND_URL}${sub.fileUrl}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="inline-flex items-center gap-1 font-medium text-[#A11B2C] underline"
                                              >
                                                <Paperclip className="h-3 w-3" />
                                                {sub.fileName}
                                              </a>
                                            ) : (
                                              '—'
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-[11px] text-slate-500">
                                            {formatDateTime(sub.submittedAt)}
                                            {late && (
                                              <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                                                Trễ hạn
                                              </span>
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Notice Detail Modal (Click any row to read full content clearly) */}
      {detailNotice && (
        <div
          onClick={() => setDetailNotice(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {detailNotice.type === 'SUBMISSION_REQ' ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[11px] font-bold text-[#A11B2C]">
                      <CalendarClock className="h-3.5 w-3.5" />
                      Lịch nộp yêu cầu
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                      <BookOpen className="h-3.5 w-3.5" />
                      Tài liệu tham khảo
                    </span>
                  )}
                  {detailNotice.project ? (
                    <span className="inline-flex rounded-md bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                      Riêng đồ án: {detailNotice.project.title}
                    </span>
                  ) : (
                    <span className="inline-flex rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      Chung cả lớp
                    </span>
                  )}
                </div>
                <h2 className="mt-2.5 text-xl font-bold text-slate-900">{detailNotice.title}</h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    GVHD: <b className="text-slate-700">{detailNotice.creator?.fullName || 'Giảng viên'}</b>
                  </span>
                  <span>•</span>
                  <span>Đăng lúc: {formatDateTime(detailNotice.createdAt)}</span>
                </div>
              </div>
              <button
                onClick={() => setDetailNotice(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {detailNotice.type === 'SUBMISSION_REQ' && detailNotice.dueDate && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f9d0d7] bg-[#FDF2F4] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#8C1524]">
                    <CalendarClock className="h-4 w-4 text-[#C02135]" />
                    <span>Hạn nộp: {formatDateTime(detailNotice.dueDate)}</span>
                  </div>
                  {new Date(detailNotice.dueDate).getTime() < Date.now() && (
                    <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      Đã quá hạn
                    </span>
                  )}
                </div>
              )}

              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Nội dung chi tiết
                </div>
                <div className="min-h-[96px] rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
                  {detailNotice.content || 'Không có nội dung mô tả thêm.'}
                </div>
              </div>

              {detailNotice.fileUrl && (
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Tệp đính kèm từ Giảng viên
                  </div>
                  <a
                    href={`${BACKEND_URL}${detailNotice.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    download={detailNotice.fileName || undefined}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm transition hover:border-[#C02135] hover:bg-[#FDF2F4]/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Paperclip className="h-4 w-4 shrink-0 text-[#C02135]" />
                      <span className="truncate font-semibold text-slate-800">
                        {detailNotice.fileName || 'Tải tệp đính kèm'}
                      </span>
                      {detailNotice.fileSize ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          ({formatFileSize(detailNotice.fileSize)})
                        </span>
                      ) : null}
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#FDF2F4] px-3 py-1.5 text-xs font-semibold text-[#A11B2C]">
                      <Download className="h-3.5 w-3.5" />
                      Tải về
                    </span>
                  </a>
                </div>
              )}

              {!isAdvisor && detailNotice.type === 'SUBMISSION_REQ' && (
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Trạng thái nộp bài của bạn / nhóm
                  </div>
                  {detailNotice.submissions[0] ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                          <CheckCircle2 className="h-4 w-4" />
                          Đã nộp bởi {detailNotice.submissions[0].student.fullName}
                        </span>
                        <span className="text-slate-500">
                          {formatDateTime(detailNotice.submissions[0].submittedAt)}
                        </span>
                      </div>
                      {detailNotice.submissions[0].content && (
                        <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                          {detailNotice.submissions[0].content}
                        </p>
                      )}
                      {detailNotice.submissions[0].fileUrl && (
                        <a
                          href={`${BACKEND_URL}${detailNotice.submissions[0].fileUrl}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 font-semibold text-[#A11B2C] hover:bg-[#FDF2F4]"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {detailNotice.submissions[0].fileName}
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs font-medium text-amber-800">
                      Chưa có bài nộp cho yêu cầu này.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailNotice(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              {!isAdvisor && detailNotice.type === 'SUBMISSION_REQ' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailNotice;
                    const existing = target.submissions[0];
                    setDetailNotice(null);
                    setSubmitTarget(target);
                    setSubmitContent(existing?.content || '');
                    setSubmitFile(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-5 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {detailNotice.submissions[0] ? 'Nộp lại bài' : 'Nộp bài ngay'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Advisor Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {fixedType === 'MATERIAL'
                  ? 'Gửi tài liệu tham khảo'
                  : fixedType === 'SUBMISSION_REQ'
                    ? 'Tạo yêu cầu nộp bài'
                    : 'Giao yêu cầu nộp bài / Gửi tài liệu'}
              </h2>
              <button
                onClick={() => setShowCreate(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              {/* Target Scope: Whole Class vs Specific Project */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Đối tượng nhận *
                </label>
                {projectId ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCreateForm({ ...createForm, targetProjectId: projectId })
                      }
                      className={`rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                        createForm.targetProjectId === projectId
                          ? 'border-violet-600 bg-violet-50 text-violet-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Riêng đồ án: {projectTitle || 'Đồ án hiện tại'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateForm({ ...createForm, targetProjectId: '' })}
                      className={`rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                        !createForm.targetProjectId
                          ? 'border-[#C02135] bg-[#FDF2F4] text-[#8C1524]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Chung cho cả lớp
                    </button>
                  </div>
                ) : (
                  <select
                    value={createForm.targetProjectId}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, targetProjectId: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  >
                    <option value="">Chung cho cả lớp (tất cả sinh viên trong lớp)</option>
                    {classProjects?.map((p) => (
                      <option key={p.id} value={p.id}>
                        Riêng [{p.type === 'GROUP' ? 'Nhóm' : 'Cá nhân'}]: {p.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {!fixedType && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Loại thông báo *
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setCreateForm({ ...createForm, type: 'SUBMISSION_REQ' })}
                      className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                        createForm.type === 'SUBMISSION_REQ'
                          ? 'border-[#C02135] bg-[#FDF2F4] text-[#8C1524]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <CalendarClock className="h-4 w-4" />
                      Yêu cầu nộp bài (có hạn nộp)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateForm({ ...createForm, type: 'MATERIAL', dueDate: '' })}
                      className={`flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                        createForm.type === 'MATERIAL'
                          ? 'border-[#C02135] bg-[#FDF2F4] text-[#8C1524]'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      <BookOpen className="h-4 w-4" />
                      Tài liệu tham khảo
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tiêu đề *
                </label>
                <input
                  required
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  placeholder={
                    createForm.type === 'SUBMISSION_REQ'
                      ? 'VD: Nộp báo cáo tiến độ giữa kỳ'
                      : 'VD: Mẫu báo cáo đồ án chuẩn SoICT - HUST'
                  }
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nội dung chi tiết
                </label>
                <textarea
                  rows={5}
                  value={createForm.content}
                  onChange={(e) => setCreateForm({ ...createForm, content: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  placeholder="Nhập yêu cầu cụ thể hoặc hướng dẫn sử dụng tài liệu..."
                />
              </div>

              {createForm.type === 'SUBMISSION_REQ' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Hạn nộp (Deadline)
                  </label>
                  <input
                    type="datetime-local"
                    value={createForm.dueDate}
                    onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp đính kèm (tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-[#C02135] hover:bg-[#FDF2F4]/40">
                  <Upload className="h-5 w-5 text-[#C02135]" />
                  <span className="mt-1.5 text-xs font-medium text-slate-700">
                    {createFile
                      ? `${createFile.name} (${formatFileSize(createFile.size)})`
                      : 'Nhấn để chọn tệp đính kèm (.pdf, .docx, .xlsx, .pptx, .zip...)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                    className="hidden"
                    onChange={(e) => setCreateFile(e.target.files?.[0] || null)}
                  />
                </label>
                {createFile && (
                  <button
                    type="button"
                    onClick={() => setCreateFile(null)}
                    className="mt-1.5 text-xs font-medium text-rose-600 hover:underline"
                  >
                    Gỡ tệp đã chọn
                  </button>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-xl bg-[#C02135] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  {creating
                    ? 'Đang gửi...'
                    : createForm.targetProjectId
                      ? 'Gửi riêng cho đồ án'
                      : 'Gửi cho cả lớp'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Submit Modal */}
      {submitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Nộp bài: {submitTarget.title}</h2>
              <button
                onClick={() => setSubmitTarget(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSubmitNotice} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Ghi chú / Link bài nộp
                </label>
                <textarea
                  rows={5}
                  value={submitContent}
                  onChange={(e) => setSubmitContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  placeholder="Nhập ghi chú hoặc dán link báo cáo / GitHub..."
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp đính kèm (tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-[#C02135] hover:bg-[#FDF2F4]/40">
                  <Upload className="h-5 w-5 text-[#C02135]" />
                  <span className="mt-1.5 text-xs font-medium text-slate-700">
                    {submitFile
                      ? `${submitFile.name} (${formatFileSize(submitFile.size)})`
                      : 'Nhấn để chọn tệp nộp bài (.pdf, .docx, .pptx, .zip...)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                    className="hidden"
                    onChange={(e) => setSubmitFile(e.target.files?.[0] || null)}
                  />
                </label>
                {submitFile && (
                  <button
                    type="button"
                    onClick={() => setSubmitFile(null)}
                    className="mt-1.5 text-xs font-medium text-rose-600 hover:underline"
                  >
                    Gỡ tệp đã chọn
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-[#C02135] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#A11B2C] disabled:opacity-60"
                >
                  {submitting ? 'Đang nộp...' : 'Xác nhận nộp bài'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Xác nhận xóa yêu cầu / tài liệu"
        description={
          deleteTarget ? (
            <>
              Bạn có chắc muốn xóa <b>{deleteTarget.title}</b>? Toàn bộ bài nộp liên quan cũng sẽ bị
              xóa.
            </>
          ) : null
        }
        confirmLabel="Xóa"
        variant="danger"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
