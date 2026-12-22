'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, Lock, Save } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { api, formatDateTime, getApiErrorMessage } from '@/lib/api';
import type { Project, User } from '@/lib/types';

interface GradeMemberRow {
  memberId: string;
  userId: string;
  role: string;
  user: { id: string; fullName: string; studentCode?: string | null; email: string };
  phase1AvgScore: number | null;
  processScore: number | null;
  finalScore: number | null;
  totalScore: number | null;
  gradeComment: string | null;
  gradedAt: string | null;
}

interface ProjectGradesResponse {
  projectId: string;
  title: string;
  type: 'INDIVIDUAL' | 'GROUP';
  category: string;
  isProject1: boolean;
  members: GradeMemberRow[];
}

export function ProjectGradesTab({ project, user }: { project: Project; user: User }) {
  const isAdvisor = user.role === 'ADMIN' || project.advisorId === user.id;
  const [data, setData] = useState<ProjectGradesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [drafts, setDrafts] = useState<
    Record<string, { processScore: string; finalScore: string; gradeComment: string }>
  >({});
  const [confirmSave, setConfirmSave] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadGrades = useCallback(async () => {
    try {
      const res = await api.get<ProjectGradesResponse>(`/projects/${project.id}/grades`);
      setData(res.data);
      const nextDrafts: Record<
        string,
        { processScore: string; finalScore: string; gradeComment: string }
      > = {};
      for (const m of res.data.members) {
        nextDrafts[m.memberId] = {
          processScore:
            m.processScore !== null && m.processScore !== undefined ? String(m.processScore) : '',
          finalScore:
            m.finalScore !== null && m.finalScore !== undefined ? String(m.finalScore) : '',
          gradeComment: m.gradeComment || '',
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [project.id]);

  useEffect(() => {
    loadGrades();
  }, [loadGrades]);

  const handleSave = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const payload = data.members.map((m) => {
        const d = drafts[m.memberId] || { processScore: '', finalScore: '', gradeComment: '' };
        const qtNum =
          data.isProject1
            ? m.phase1AvgScore
            : d.processScore.trim() !== ''
              ? Number(d.processScore)
              : null;
        const ckNum = d.finalScore.trim() !== '' ? Number(d.finalScore) : null;
        return {
          memberId: m.memberId,
          processScore: qtNum,
          finalScore: ckNum,
          gradeComment: d.gradeComment,
        };
      });

      await api.patch(`/projects/${project.id}/grades`, { grades: payload });
      toast.success('Đã lưu bảng điểm và gửi thông báo cho sinh viên!');
      setConfirmSave(false);
      loadGrades();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !data) {
    return <div className="py-10 text-center text-sm text-slate-400">Đang tải bảng điểm...</div>;
  }

  // ==================== STUDENT VIEW ====================
  if (!isAdvisor) {
    const mine = data.members[0];
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-[#C02135]" />
              <h3 className="text-base font-bold text-slate-900">Kết quả Đánh giá &amp; Điểm số</h3>
            </div>
            {mine?.gradedAt && (
              <span className="text-xs text-slate-400">
                Cập nhật: {formatDateTime(mine.gradedAt)}
              </span>
            )}
          </div>

          {!mine ? (
            <div className="py-8 text-center text-sm text-slate-400">
              Không tìm thấy thông tin điểm của bạn trong đồ án này.
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Điểm Quá trình (QT)</span>
                    {data.isProject1 && (
                      <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                        TB GĐ 1
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {mine.processScore !== null && mine.processScore !== undefined
                      ? mine.processScore
                      : '—'}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="text-xs font-medium text-slate-500">Điểm Cuối kỳ (CK)</div>
                  <div className="mt-2 text-2xl font-bold text-slate-900">
                    {mine.finalScore !== null && mine.finalScore !== undefined
                      ? mine.finalScore
                      : '—'}
                  </div>
                </div>

                <div className="rounded-2xl border border-[#f9d0d7] bg-[#FDF2F4] p-4">
                  <div className="text-xs font-bold text-[#A11B2C]">Điểm Tổng kết (QT+CK)/2</div>
                  <div className="mt-2 text-3xl font-extrabold text-[#C02135]">
                    {mine.totalScore !== null && mine.totalScore !== undefined
                      ? `${mine.totalScore} / 10`
                      : 'Chưa có'}
                  </div>
                </div>
              </div>

              {mine.gradeComment && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
                  <b>Nhận xét của GVHD:</b> {mine.gradeComment}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== ADVISOR GRADING VIEW ====================
  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-[#C02135]" />
            <h3 className="text-base font-bold text-slate-900">
              Chấm điểm Đồ án ({data.type === 'GROUP' ? 'Theo từng thành viên' : 'Cá nhân'})
            </h3>
            {data.isProject1 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700">
                <Lock className="h-3 w-3" />
                Project I: Điểm QT tự động lấy từ TB bài tập GĐ 1
              </span>
            )}
          </div>
          <button
            onClick={() => setConfirmSave(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#A11B2C]"
          >
            <Save className="h-4 w-4" />
            Lưu bảng điểm
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3">Sinh viên</th>
                <th className="px-4 py-3">MSSV</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="w-36 px-4 py-3">Điểm QT (/10)</th>
                <th className="w-36 px-4 py-3">Điểm CK (/10)</th>
                <th className="w-32 px-4 py-3 text-center">Tổng kết</th>
                <th className="px-4 py-3">Nhận xét</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.members.map((m, idx) => {
                const draft = drafts[m.memberId] || {
                  processScore: '',
                  finalScore: '',
                  gradeComment: '',
                };
                const qtVal = data.isProject1
                  ? m.phase1AvgScore
                  : draft.processScore.trim() !== ''
                    ? Number(draft.processScore)
                    : null;
                const ckVal = draft.finalScore.trim() !== '' ? Number(draft.finalScore) : null;
                const previewTotal =
                  qtVal !== null && ckVal !== null && !isNaN(qtVal) && !isNaN(ckVal)
                    ? Math.round(((qtVal + ckVal) / 2) * 100) / 100
                    : null;

                return (
                  <tr key={m.memberId} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-slate-900">{m.user.fullName}</td>
                    <td className="px-4 py-3.5 font-mono text-slate-600">
                      {m.user.studentCode || '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {m.role}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      {data.isProject1 ? (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 font-mono text-xs font-bold text-sky-800">
                          <Lock className="h-3 w-3" />
                          {m.phase1AvgScore !== null ? m.phase1AvgScore.toFixed(1) : 'Chưa có'}
                        </div>
                      ) : (
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.25}
                          value={draft.processScore}
                          onChange={(e) =>
                            setDrafts((prev) => ({
                              ...prev,
                              [m.memberId]: { ...draft, processScore: e.target.value },
                            }))
                          }
                          placeholder="0 - 10"
                          className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[#C02135]"
                        />
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.25}
                        value={draft.finalScore}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [m.memberId]: { ...draft, finalScore: e.target.value },
                          }))
                        }
                        placeholder="0 - 10"
                        className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs outline-none focus:border-[#C02135]"
                      />
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      {previewTotal !== null ? (
                        <span className="inline-flex rounded-full bg-[#FDF2F4] px-3 py-1 font-mono text-xs font-extrabold text-[#C02135] ring-1 ring-[#f9d0d7]">
                          {previewTotal}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <input
                        value={draft.gradeComment}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [m.memberId]: { ...draft, gradeComment: e.target.value },
                          }))
                        }
                        placeholder="Nhận xét (tùy chọn)..."
                        className="w-full min-w-[180px] rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-[#C02135]"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSave}
        title="Xác nhận lưu bảng điểm đồ án"
        description={
          <>
            Lưu điểm Quá trình, Cuối kỳ và Tổng kết cho{' '}
            <b>{data.members.length} sinh viên</b> trong đồ án <b>{data.title}</b> và gửi thông báo
            điểm tới sinh viên?
          </>
        }
        confirmLabel="Lưu bảng điểm"
        variant="primary"
        loading={saving}
        onConfirm={handleSave}
        onCancel={() => setConfirmSave(false)}
      />
    </div>
  );
}
