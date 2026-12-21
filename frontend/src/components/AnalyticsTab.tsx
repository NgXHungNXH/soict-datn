'use client';

import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Info } from 'lucide-react';
import { api } from '@/lib/api';
import type { ProjectAnalytics } from '@/lib/types';

const STATUS_COLORS = [
  { key: 'TODO', name: 'To Do', color: '#94a3b8' },
  { key: 'IN_PROGRESS', name: 'In Progress', color: '#3b82f6' },
  { key: 'REVIEW', name: 'Review', color: '#f59e0b' },
  { key: 'DONE', name: 'Done', color: '#10b981' },
];

export function AnalyticsTab({ projectId }: { projectId: string }) {
  const [data, setData] = useState<ProjectAnalytics | null>(null);

  useEffect(() => {
    api.get<ProjectAnalytics>(`/projects/${projectId}/analytics`).then((res) => setData(res.data));
  }, [projectId]);

  if (!data) {
    return <div className="py-10 text-center text-sm text-slate-400">Đang tính toán thống kê...</div>;
  }

  const pieData = STATUS_COLORS.map((s) => ({
    name: s.name,
    value: data.statusBreakdown[s.key as keyof typeof data.statusBreakdown] || 0,
    color: s.color,
  })).filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Phân bố Trạng thái Task</h3>
          <div className="mt-4 h-64">
            {pieData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Chưa có dữ liệu công việc
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs">
            {STATUS_COLORS.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                <span className="text-slate-600">
                  {s.name}: <b>{data.statusBreakdown[s.key as keyof typeof data.statusBreakdown]}</b>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold text-slate-900">Biểu đồ % Đóng góp (Contribution %)</h3>
          <div className="mt-4 h-64">
            {data.contributions.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Chưa có thành viên
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.contributions} margin={{ top: 10, right: 16, left: -12, bottom: 5 }}>
                  <XAxis dataKey="fullName" tick={{ fontSize: 11 }} />
                  <YAxis unit="%" tick={{ fontSize: 11 }} domain={[0, 100]} />
                  <Tooltip formatter={(val: any) => [`${val}%`, 'Đóng góp']} />
                  <Bar dataKey="contributionPercent" fill="#C02135" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Contribution Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h3 className="text-sm font-bold text-slate-900">Bảng Chi tiết Mức độ Đóng góp Thành viên</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3">Thành viên</th>
                <th className="px-4 py-3">Vai trò</th>
                <th className="px-4 py-3 text-center">Task được giao</th>
                <th className="px-4 py-3 text-center">Hoàn thành</th>
                <th className="px-4 py-3 text-center">Đúng hạn</th>
                <th className="px-4 py-3 text-center">Điểm trọng số</th>
                <th className="px-5 py-3 text-right">Đóng góp (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.contributions.map((c) => (
                <tr key={c.userId} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-slate-900">
                    {c.fullName}
                    {c.studentCode && (
                      <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                        ({c.studentCode})
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {c.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-center">{c.tasksAssigned}</td>
                  <td className="px-4 py-3 text-center font-medium text-emerald-700">{c.tasksDone}</td>
                  <td className="px-4 py-3 text-center">{c.tasksOnTime}</td>
                  <td className="px-4 py-3 text-center font-mono font-semibold">{c.score}</td>
                  <td className="px-5 py-3 text-right">
                    <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-0.5 font-bold text-indigo-700">
                      {c.contributionPercent}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formula Note */}
      <div className="flex items-start gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 text-xs text-slate-700">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
        <div>
          <span className="font-bold text-indigo-900">Công thức tính % đóng góp (minh bạch học thuật):</span>{' '}
          Trọng số ưu tiên <code>LOW = 1</code>, <code>MEDIUM = 2</code>, <code>HIGH = 3</code>.
          Hệ số theo trạng thái: <code>DONE đúng hạn = 1.0×</code>, <code>DONE trễ hạn = 0.7×</code>,{' '}
          <code>REVIEW = 0.5×</code>, <code>IN_PROGRESS = 0.2×</code>, <code>TODO = 0</code>.
        </div>
      </div>
    </div>
  );
}
