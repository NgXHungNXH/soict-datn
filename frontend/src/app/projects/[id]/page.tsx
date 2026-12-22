'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  FileArchive,
  FileText,
  Kanban,
  MessageSquare,
  Users,
  Plus,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { KanbanBoard } from '@/components/KanbanBoard';
import { WeeklyReportsTab } from '@/components/WeeklyReportsTab';
import { DocumentHubTab } from '@/components/DocumentHubTab';
import { ClassNoticesPanel } from '@/components/ClassNoticesPanel';
import { ProjectGradesTab } from '@/components/ProjectGradesTab';
import { AppointmentsPanel } from '@/components/AppointmentsTab';
import { AnalyticsTab } from '@/components/AnalyticsTab';
import { ChatTab } from '@/components/ChatTab';
import { useAuth } from '@/context/AuthContext';
import { api, getApiErrorMessage, getCategoryMeta } from '@/lib/api';
import type { MemberRole, Project, User } from '@/lib/types';

type TabKey =
  | 'kanban'
  | 'reports'
  | 'requirements'
  | 'materials'
  | 'grades'
  | 'documents'
  | 'appointments'
  | 'analytics'
  | 'chat'
  | 'members';

export default function ProjectDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const projectId = String(params?.id || '');
  const { user } = useAuth();
  const [project, setProject] = useState<Project | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const q = searchParams?.get('tab');
    if (q === 'notices') return 'requirements';
    if (
      q &&
      [
        'kanban',
        'reports',
        'requirements',
        'materials',
        'grades',
        'documents',
        'appointments',
        'analytics',
        'chat',
        'members',
      ].includes(q)
    ) {
      return q as TabKey;
    }
    return 'kanban';
  });
  const [allStudents, setAllStudents] = useState<User[]>([]);
  const [newMemberId, setNewMemberId] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<MemberRole>('MEMBER');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: React.ReactNode;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    try {
      const { data } = await api.get<Project>(`/projects/${projectId}`);
      setProject(data);
      if (user?.role === 'ADMIN' || user?.role === 'ADVISOR') {
        api.get<User[]>('/users', { params: { role: 'STUDENT' } }).then((res) => setAllStudents(res.data));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  }, [projectId, user?.role]);

  useEffect(() => {
    if (user && projectId) loadProject();
  }, [user, projectId, loadProject]);

  const queryTab = searchParams?.get('tab');
  useEffect(() => {
    if (!queryTab) return;
    if (queryTab === 'notices') {
      setActiveTab('requirements');
      loadProject();
      return;
    }
    if (
      [
        'kanban',
        'reports',
        'requirements',
        'materials',
        'grades',
        'documents',
        'appointments',
        'analytics',
        'chat',
        'members',
      ].includes(queryTab)
    ) {
      setActiveTab(queryTab as TabKey);
      loadProject();
    }
  }, [queryTab, loadProject]);

  useEffect(() => {
    const onRefresh = () => {
      loadProject();
    };
    window.addEventListener('datn:refresh', onRefresh);
    return () => window.removeEventListener('datn:refresh', onRefresh);
  }, [loadProject]);

  const handleProgressChange = useCallback((pct: number) => {
    setProject((prev) => (prev ? { ...prev, progressPercent: pct } : prev));
  }, []);

  const canManageMembers =
    user &&
    project &&
    (user.role === 'ADMIN' ||
      project.advisorId === user.id ||
      project.members.some((m) => m.userId === user.id && m.role === 'LEADER'));

  const handleAddMember = async () => {
    if (!project || !newMemberId) return;
    try {
      await api.post(`/projects/${project.id}/members`, {
        userId: newMemberId,
        role: newMemberRole,
      });
      toast.success('Đã cập nhật thành viên nhóm');
      setNewMemberId('');
      loadProject();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleSwitchRole = (memberId: string, role: MemberRole) => {
    if (!project) return;
    const member = project.members.find((m) => m.id === memberId);
    setConfirmState({
      title: 'Xác nhận đổi vai trò thành viên',
      description: (
        <>
          Đổi vai trò của <b>{member?.user.fullName}</b> thành <b>{role}</b>?
        </>
      ),
      confirmLabel: 'Đổi vai trò',
      variant: 'primary',
      action: async () => {
        try {
          await api.patch(`/projects/${project.id}/members/${memberId}`, { role });
          toast.success('Đã cập nhật vai trò thành viên');
          loadProject();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    });
  };

  const handleRemoveMember = (memberId: string) => {
    if (!project) return;
    const member = project.members.find((m) => m.id === memberId);
    setConfirmState({
      title: 'Xác nhận xóa thành viên khỏi nhóm',
      description: (
        <>
          Bạn có chắc muốn xóa <b>{member?.user.fullName}</b> khỏi Workspace nhóm này?
        </>
      ),
      confirmLabel: 'Xóa thành viên',
      variant: 'danger',
      action: async () => {
        try {
          await api.delete(`/projects/${project.id}/members/${memberId}`);
          toast.success('Đã xóa thành viên khỏi nhóm');
          loadProject();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    });
  };

  const runConfirm = async () => {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.action();
      setConfirmState(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  if (!project || !user) {
    return (
      <AppShell>
        <div className="py-12 text-center text-sm text-slate-400">Đang tải không gian đồ án...</div>
      </AppShell>
    );
  }

  const tabs: { key: TabKey; label: string; icon: any }[] = [
    {
      key: 'kanban',
      label: project.type === 'GROUP' ? 'Bảng Kanban' : 'Công việc 1-1',
      icon: Kanban,
    },
    { key: 'reports', label: 'Báo cáo tuần', icon: FileText },
    { key: 'requirements', label: 'Yêu cầu nộp bài', icon: CalendarClock },
    { key: 'materials', label: 'Tài liệu tham khảo', icon: BookOpen },
    {
      key: 'grades',
      label: user.role === 'STUDENT' ? 'Điểm đồ án' : 'Chấm điểm',
      icon: Award,
    },
    { key: 'documents', label: 'Tổng hợp Tài liệu', icon: FileArchive },
    { key: 'appointments', label: 'Lịch hẹn', icon: Calendar },
    { key: 'analytics', label: 'Tiến độ & Đóng góp (%)', icon: BarChart3 },
    { key: 'chat', label: 'Trao đổi', icon: MessageSquare },
    ...(project.type === 'GROUP'
      ? [{ key: 'members' as TabKey, label: `Thành viên (${project.members.length})`, icon: Users }]
      : []),
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại danh sách đồ án
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  project.type === 'GROUP'
                    ? 'bg-violet-100 text-violet-700'
                    : 'bg-amber-100 text-amber-700'
                }`}
              >
                {project.type === 'GROUP' ? 'ĐỒ ÁN NHÓM' : 'ĐỒ ÁN CÁ NHÂN'}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  getCategoryMeta(project.category).cls
                }`}
              >
                {getCategoryMeta(project.category).label}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                {project.projectClass.code || project.projectClass.course.code} — {project.projectClass.name}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {project.title}
              </h1>
              {project.description && (
                <p className="mt-1 max-w-3xl text-sm text-slate-500">{project.description}</p>
              )}
              <div className="mt-2 text-xs text-slate-500">
                GVHD: <span className="font-semibold text-slate-800">{project.advisor.fullName}</span>
                <span className="mx-2">•</span>
                Thành viên:{' '}
                <span className="font-medium text-slate-700">
                  {project.members.map((m) => m.user.fullName).join(', ')}
                </span>
              </div>
            </div>

            <div className="w-full shrink-0 lg:w-60">
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-500">Tiến độ chung</span>
                <span className="font-bold text-indigo-600">{project.progressPercent}%</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${Math.min(100, project.progressPercent)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="mt-5 flex gap-1 overflow-x-auto border-t border-slate-100 pt-3">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Active Tab Body */}
        {activeTab === 'kanban' && (
          <KanbanBoard project={project} user={user} onProgressChange={handleProgressChange} />
        )}
        {activeTab === 'reports' && <WeeklyReportsTab project={project} user={user} />}
        {activeTab === 'requirements' && (
          <ClassNoticesPanel
            classId={project.classId}
            isAdvisor={user.role === 'ADMIN' || project.advisorId === user.id}
            projectId={project.id}
            projectTitle={project.title}
            fixedType="SUBMISSION_REQ"
          />
        )}
        {activeTab === 'materials' && (
          <ClassNoticesPanel
            classId={project.classId}
            isAdvisor={user.role === 'ADMIN' || project.advisorId === user.id}
            projectId={project.id}
            projectTitle={project.title}
            fixedType="MATERIAL"
          />
        )}
        {activeTab === 'grades' && <ProjectGradesTab project={project} user={user} />}
        {activeTab === 'documents' && <DocumentHubTab projectId={project.id} />}
        {activeTab === 'appointments' && <AppointmentsPanel user={user} project={project} />}
        {activeTab === 'analytics' && <AnalyticsTab projectId={project.id} />}
        {activeTab === 'chat' && <ChatTab projectId={project.id} user={user} />}
        {activeTab === 'members' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-base font-bold text-slate-900">Quản lý Thành viên Workspace Nhóm</h3>
            {canManageMembers && allStudents.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-slate-50 p-3">
                <select
                  value={newMemberId}
                  onChange={(e) => setNewMemberId(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none"
                >
                  <option value="">Chọn sinh viên thêm vào nhóm...</option>
                  {allStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.studentCode || s.email})
                    </option>
                  ))}
                </select>
                <select
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as MemberRole)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none"
                >
                  <option value="MEMBER">MEMBER</option>
                  <option value="LEADER">LEADER</option>
                </select>
                <button
                  onClick={handleAddMember}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm
                </button>
              </div>
            )}

            <div className="mt-4 divide-y divide-slate-100">
              {project.members.map((m) => (
                <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{m.user.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {m.user.email} {m.user.studentCode ? `• MSSV: ${m.user.studentCode}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {canManageMembers ? (
                      <select
                        value={m.role}
                        onChange={(e) => handleSwitchRole(m.id, e.target.value as MemberRole)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700"
                      >
                        <option value="LEADER">LEADER</option>
                        <option value="MEMBER">MEMBER</option>
                      </select>
                    ) : (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                        {m.role}
                      </span>
                    )}
                    {canManageMembers && (
                      <button
                        onClick={() => handleRemoveMember(m.id)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                        title="Xóa khỏi nhóm"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant || 'primary'}
        loading={confirmLoading}
        onConfirm={runConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </AppShell>
  );
}
