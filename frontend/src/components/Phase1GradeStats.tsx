'use client';

import React, { useMemo, useState } from 'react';
import { Award, Calculator, Download, TrendingUp } from 'lucide-react';
import { formatDateTime } from '@/lib/api';
import type { ClassAssignment, User } from '@/lib/types';

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function toScale10(score: number, maxScore: number): number {
  if (!maxScore || maxScore <= 0) return score;
  return (score / maxScore) * 10;
}

export function Phase1GradeStats({
  assignments,
  enrolledStudents,
  isAdvisor,
  classLabel,
  onSelectAssignment,
}: {
  assignments: ClassAssignment[];
  enrolledStudents: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email'>[];
  isAdvisor: boolean;
  classLabel: string;
  onSelectAssignment?: (assignment: ClassAssignment) => void;
}) {
  const [countMissingAsZero, setCountMissingAsZero] = useState(false);

  // Order assignments oldest -> newest for chronological BT 1, BT 2, ...
  const orderedAssignments = useMemo(
    () =>
      [...assignments].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      ),
    [assignments],
  );

  // ---- STUDENT VIEW STATS ----
  const studentRows = useMemo(() => {
    if (isAdvisor) return [];
    return orderedAssignments.map((as, idx) => {
      const sub = as.submissions[0] || null;
      const hasScore = sub && sub.score !== null && sub.score !== undefined;
      const normalized = hasScore ? toScale10(Number(sub.score), as.maxScore) : null;
      return {
        index: idx + 1,
        assignment: as,
        submission: sub,
        hasScore: Boolean(hasScore),
        rawScore: hasScore ? Number(sub!.score) : null,
        normalizedScore: normalized,
      };
    });
  }, [isAdvisor, orderedAssignments]);

  const studentSummary = useMemo(() => {
    const total = studentRows.length;
    const submitted = studentRows.filter((r) => Boolean(r.submission)).length;
    const graded = studentRows.filter((r) => r.hasScore);
    if (total === 0) {
      return { total: 0, submitted: 0, gradedCount: 0, exactAvg: null as number | null, roundedAvg: null as number | null };
    }
    if (countMissingAsZero) {
      const sum = studentRows.reduce((acc, r) => acc + (r.normalizedScore ?? 0), 0);
      const exactAvg = sum / total;
      return {
        total,
        submitted,
        gradedCount: graded.length,
        exactAvg,
        roundedAvg: roundToHalf(exactAvg),
      };
    }
    if (graded.length === 0) {
      return { total, submitted, gradedCount: 0, exactAvg: null, roundedAvg: null };
    }
    const sum = graded.reduce((acc, r) => acc + (r.normalizedScore ?? 0), 0);
    const exactAvg = sum / graded.length;
    return {
      total,
      submitted,
      gradedCount: graded.length,
      exactAvg,
      roundedAvg: roundToHalf(exactAvg),
    };
  }, [studentRows, countMissingAsZero]);

  // ---- ADVISOR VIEW STATS (FULL CLASS GRADEBOOK) ----
  const advisorRows = useMemo(() => {
    if (!isAdvisor) return [];
    return enrolledStudents.map((st, idx) => {
      const perAssignment = orderedAssignments.map((as) => {
        const sub = as.submissions.find((s) => s.studentId === st.id) || null;
        const hasScore = sub && sub.score !== null && sub.score !== undefined;
        return {
          assignmentId: as.id,
          maxScore: as.maxScore,
          submitted: Boolean(sub),
          rawScore: hasScore ? Number(sub!.score) : null,
          normalizedScore: hasScore ? toScale10(Number(sub!.score), as.maxScore) : null,
        };
      });

      const graded = perAssignment.filter((x) => x.normalizedScore !== null);
      let exactAvg: number | null = null;
      if (orderedAssignments.length > 0) {
        if (countMissingAsZero) {
          const sum = perAssignment.reduce((acc, x) => acc + (x.normalizedScore ?? 0), 0);
          exactAvg = sum / orderedAssignments.length;
        } else if (graded.length > 0) {
          const sum = graded.reduce((acc, x) => acc + (x.normalizedScore ?? 0), 0);
          exactAvg = sum / graded.length;
        }
      }

      return {
        index: idx + 1,
        student: st,
        perAssignment,
        gradedCount: graded.length,
        submittedCount: perAssignment.filter((x) => x.submitted).length,
        exactAvg,
        roundedAvg: exactAvg !== null ? roundToHalf(exactAvg) : null,
      };
    });
  }, [isAdvisor, enrolledStudents, orderedAssignments, countMissingAsZero]);

  const classSummary = useMemo(() => {
    const withAvg = advisorRows.filter((r) => r.exactAvg !== null);
    const classExact =
      withAvg.length > 0
        ? withAvg.reduce((acc, r) => acc + (r.exactAvg || 0), 0) / withAvg.length
        : null;
    const totalPossible = enrolledStudents.length * orderedAssignments.length;
    const totalGraded = advisorRows.reduce((acc, r) => acc + r.gradedCount, 0);
    return {
      studentCount: enrolledStudents.length,
      assignmentCount: orderedAssignments.length,
      gradedStudents: withAvg.length,
      classExact,
      classRounded: classExact !== null ? roundToHalf(classExact) : null,
      gradedRatio: totalPossible > 0 ? Math.round((totalGraded / totalPossible) * 100) : 0,
    };
  }, [advisorRows, enrolledStudents.length, orderedAssignments.length]);

  const exportCsv = () => {
    const header = [
      'STT',
      'Họ và tên',
      'MSSV',
      'Email',
      ...orderedAssignments.map((a, i) => `BT ${i + 1}: ${a.title}`),
      'Đã chấm',
      'Điểm TB thực tế',
      'Điểm GĐ1 (làm tròn .0/.5)',
    ];
    const lines = [
      header.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...advisorRows.map((r) =>
        [
          r.index,
          r.student.fullName,
          r.student.studentCode || '',
          r.student.email,
          ...r.perAssignment.map((a) => (a.rawScore !== null ? a.rawScore : a.submitted ? 'Chưa chấm' : 'Chưa nộp')),
          `${r.gradedCount}/${orderedAssignments.length}`,
          r.exactAvg !== null ? r.exactAvg.toFixed(2) : '',
          r.roundedAvg !== null ? r.roundedAvg.toFixed(1) : '',
        ]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(','),
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Bang_diem_GD1_${classLabel.replace(/[^a-zA-Z0-9_-]+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (assignments.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-4 lg:flex-row lg:items-center">
        <div>
          <div className="flex items-center gap-2">
            <Calculator className="h-4 w-4 text-[#C02135]" />
            <h3 className="text-sm font-bold text-slate-900">
              {isAdvisor
                ? 'Thống kê Điểm Giai đoạn 1 — Toàn lớp (Project I)'
                : 'Thống kê Điểm Giai đoạn 1 của bạn (Project I)'}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-200/70 p-1 text-[11px]">
            <button
              type="button"
              onClick={() => setCountMissingAsZero(false)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                !countMissingAsZero ? 'bg-white text-[#A11B2C] shadow-sm' : 'text-slate-600'
              }`}
            >
              Chỉ tính bài đã chấm
            </button>
            <button
              type="button"
              onClick={() => setCountMissingAsZero(true)}
              className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                countMissingAsZero ? 'bg-white text-[#A11B2C] shadow-sm' : 'text-slate-600'
              }`}
            >
              Tính tất cả (chưa nộp = 0đ)
            </button>
          </div>
          {isAdvisor && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất bảng điểm (.csv)
            </button>
          )}
        </div>
      </div>

      {/* ==================== STUDENT SUMMARY & TABLE ==================== */}
      {!isAdvisor && (
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Bài tập đã nộp</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {studentSummary.submitted}/{studentSummary.total}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Bài đã được chấm</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {studentSummary.gradedCount}/{studentSummary.total}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Điểm TB thực tế (thang 10)</div>
              <div className="mt-1 text-xl font-bold text-slate-800">
                {studentSummary.exactAvg !== null ? studentSummary.exactAvg.toFixed(2) : '—'}
              </div>
            </div>
            <div className="rounded-xl border border-[#f9d0d7] bg-[#fdf2f4] p-3.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#A11B2C]">
                <Award className="h-3.5 w-3.5" />
                Điểm TB Giai đoạn 1 (.0 / .5)
              </div>
              <div className="mt-1 text-2xl font-extrabold text-[#C02135]">
                {studentSummary.roundedAvg !== null
                  ? `${studentSummary.roundedAvg.toFixed(1)} / 10`
                  : 'Chưa có'}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-2.5 text-center">STT</th>
                  <th className="px-4 py-2.5">Bài tập</th>
                  <th className="px-4 py-2.5">Hạn nộp</th>
                  <th className="px-4 py-2.5">Trạng thái</th>
                  <th className="px-4 py-2.5 text-center">Điểm</th>
                  <th className="px-4 py-2.5">Nhận xét GVHD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {studentRows.map((r) => (
                  <tr
                    key={r.assignment.id}
                    onClick={() => onSelectAssignment?.(r.assignment)}
                    className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                  >
                    <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-500">
                      {r.index}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                      {r.assignment.title}
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-slate-500">
                      {formatDateTime(r.assignment.dueDate)}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.hasScore ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                          Đã chấm điểm
                        </span>
                      ) : r.submission ? (
                        <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                          Đã nộp (chờ chấm)
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                          Chưa nộp
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-900">
                      {r.rawScore !== null ? (
                        <span className="text-[#C02135]">
                          {r.rawScore}/{r.assignment.maxScore}
                        </span>
                      ) : countMissingAsZero ? (
                        <span className="text-slate-400">0/{r.assignment.maxScore}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="max-w-xs px-4 py-2.5 text-[11px] text-slate-600">
                      {r.submission?.advisorComment || <span className="text-slate-400">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== ADVISOR CLASS GRADEBOOK ==================== */}
      {isAdvisor && (
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Sĩ số lớp</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {classSummary.studentCount} SV
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Số bài tập Giai đoạn 1</div>
              <div className="mt-1 text-xl font-bold text-slate-900">
                {classSummary.assignmentCount} bài
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <div className="text-[11px] font-medium text-slate-500">Tỷ lệ đã chấm điểm</div>
              <div className="mt-1 text-xl font-bold text-emerald-700">
                {classSummary.gradedRatio}%
              </div>
            </div>
            <div className="rounded-xl border border-[#f9d0d7] bg-[#fdf2f4] p-3.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#A11B2C]">
                <TrendingUp className="h-3.5 w-3.5" />
                Điểm TB cả lớp (.0 / .5)
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-[#C02135]">
                  {classSummary.classRounded !== null
                    ? classSummary.classRounded.toFixed(1)
                    : '—'}
                </span>
                {classSummary.classExact !== null && (
                  <span className="text-[11px] text-slate-500">
                    (thực tế: {classSummary.classExact.toFixed(2)})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="w-12 px-3 py-3 text-center">STT</th>
                  <th className="px-4 py-3">Sinh viên</th>
                  <th className="px-3 py-3">MSSV</th>
                  {orderedAssignments.map((as, idx) => (
                    <th key={as.id} className="px-3 py-3 text-center" title={as.title}>
                      BT {idx + 1}
                      <div className="text-[9px] font-normal normal-case text-slate-400">
                        (/{as.maxScore})
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-3 text-center">Đã chấm</th>
                  <th className="px-3 py-3 text-center">TB thực tế</th>
                  <th className="px-4 py-3 text-center">Điểm GĐ 1 (.0/.5)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {advisorRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6 + orderedAssignments.length}
                      className="px-6 py-8 text-center text-slate-400"
                    >
                      Chưa có sinh viên nào trong lớp.
                    </td>
                  </tr>
                ) : (
                  advisorRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50/80">
                      <td className="px-3 py-2.5 text-center font-mono font-semibold text-slate-500">
                        {row.index}
                      </td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        {row.student.fullName}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                        {row.student.studentCode || '—'}
                      </td>
                      {row.perAssignment.map((cell) => (
                        <td key={cell.assignmentId} className="px-3 py-2.5 text-center font-mono">
                          {cell.rawScore !== null ? (
                            <span className="font-bold text-slate-800">{cell.rawScore}</span>
                          ) : cell.submitted ? (
                            <span className="text-[10px] font-medium text-amber-600">Chờ chấm</span>
                          ) : countMissingAsZero ? (
                            <span className="text-slate-400">0</span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                      ))}
                      <td className="px-3 py-2.5 text-center text-[11px] text-slate-600">
                        {row.gradedCount}/{orderedAssignments.length}
                      </td>
                      <td className="px-3 py-2.5 text-center font-mono text-slate-700">
                        {row.exactAvg !== null ? row.exactAvg.toFixed(2) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        {row.roundedAvg !== null ? (
                          <span className="inline-flex rounded-full bg-[#FDF2F4] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#C02135] ring-1 ring-[#f9d0d7]">
                            {row.roundedAvg.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
