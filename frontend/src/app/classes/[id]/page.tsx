'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FolderKanban,
  Paperclip,
  Plus,
  Send,
  Trash2,
  Upload,
  User as UserIcon,
  Users,
  X,
  XCircle,
  Sparkles,
  Award,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Phase1GradeStats } from '@/components/Phase1GradeStats';
import { ClassNoticesPanel } from '@/components/ClassNoticesPanel';
import { ClassWeeklyReportsPanel } from '@/components/ClassWeeklyReportsPanel';
import { useAuth } from '@/context/AuthContext';
import {
  api,
  BACKEND_URL,
  CLASS_WORKFLOW_META,
  formatDateTime,
  formatFileSize,
  getApiErrorMessage,
  getCategoryMeta,
  getClassPhaseLabel,
} from '@/lib/api';
import type {
  ClassAssignment,
  ClassPhase,
  ClassWorkspaceResponse,
  ProjectType,
  TopicProposal,
  TopicRegistration,
} from '@/lib/types';

type TabKey =
  | 'exercises'
  | 'topics'
  | 'registrations'
  | 'projects'
  | 'reports'
  | 'requirements'
  | 'materials';

export default function ClassWorkspacePage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const classId = String(params?.id || '');
  const { user } = useAuth();

  const [workspace, setWorkspace] = useState<ClassWorkspaceResponse | null>(null);
  const [assignments, setAssignments] = useState<ClassAssignment[]>([]);
  const [topics, setTopics] = useState<TopicProposal[]>([]);
  const [registrations, setRegistrations] = useState<TopicRegistration[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const q = searchParams?.get('tab');
    if (q === 'notices') return 'requirements';
    if (
      q &&
      [
        'exercises',
        'topics',
        'registrations',
        'projects',
        'reports',
        'requirements',
        'materials',
      ].includes(q)
    ) {
      return q as TabKey;
    }
    return 'registrations';
  });
  const [classReportCount, setClassReportCount] = useState<number | undefined>(undefined);
  const [loading, setLoading] = useState(true);

  // Assignment modals/forms (Project I)
  const [showCreateAssignment, setShowCreateAssignment] = useState(false);
  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    description: '',
    dueDate: '',
    maxScore: '10',
  });
  const [assignmentFile, setAssignmentFile] = useState<File | null>(null);
  const [detailAssignment, setDetailAssignment] = useState<ClassAssignment | null>(null);
  const [submitTarget, setSubmitTarget] = useState<ClassAssignment | null>(null);
  const [submitContent, setSubmitContent] = useState('');
  const [submitFile, setSubmitFile] = useState<File | null>(null);
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeScore, setGradeScore] = useState('9');
  const [gradeComment, setGradeComment] = useState('');

  // Topic Proposal modal
  const [showCreateTopic, setShowCreateTopic] = useState(false);
  const [topicForm, setTopicForm] = useState({
    title: '',
    description: '',
    suggestedType: '' as '' | ProjectType,
  });
  const [topicFile, setTopicFile] = useState<File | null>(null);
  const [detailTopic, setDetailTopic] = useState<TopicProposal | null>(null);

  // Topic Registration modal (Student)
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regForm, setRegForm] = useState({
    topicProposalId: '',
    isCustomTopic: true,
    title: '',
    description: '',
    projectType: 'INDIVIDUAL' as ProjectType,
    memberIds: [] as string[],
    leaderId: '',
  });
  const [regFile, setRegFile] = useState<File | null>(null);
  const [detailReg, setDetailReg] = useState<TopicRegistration | null>(null);

  // Advisor registration review state
  const [reviewingRegId, setReviewingRegId] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [regFilter, setRegFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');

  // Generic confirmation state for delete/modify actions
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: React.ReactNode;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const askConfirm = (
    title: string,
    description: React.ReactNode,
    confirmLabel: string,
    variant: 'danger' | 'primary',
    action: () => Promise<void>,
  ) => {
    setConfirmState({ title, description, confirmLabel, variant, action });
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

  const loadAll = useCallback(async () => {
    if (!classId || !user) return;
    try {
      const [wsRes, asRes, tpRes, rgRes] = await Promise.all([
        api.get<ClassWorkspaceResponse>(`/classes/${classId}/workspace`),
        api.get<ClassAssignment[]>(`/classes/${classId}/assignments`),
        api.get<TopicProposal[]>(`/classes/${classId}/topics`),
        api.get<TopicRegistration[]>(`/classes/${classId}/registrations`),
      ]);
      setWorkspace(wsRes.data);
      setAssignments(asRes.data);
      setTopics(tpRes.data);
      setRegistrations(rgRes.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [classId, user]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Sync tab & refresh data when navigating via notification deep-links (?tab=...)
  const queryTab = searchParams?.get('tab');
  useEffect(() => {
    if (!queryTab) return;
    if (queryTab === 'notices') {
      setActiveTab('requirements');
      loadAll();
      return;
    }
    if (
      [
        'exercises',
        'topics',
        'registrations',
        'projects',
        'reports',
        'requirements',
        'materials',
      ].includes(queryTab)
    ) {
      setActiveTab(queryTab as TabKey);
      loadAll();
    }
  }, [queryTab, loadAll]);

  useEffect(() => {
    const onRefresh = () => {
      loadAll();
    };
    window.addEventListener('datn:refresh', onRefresh);
    return () => window.removeEventListener('datn:refresh', onRefresh);
  }, [loadAll]);

  // Pick smart default tab once workspace loads (unless a ?tab= deep-link was provided)
  useEffect(() => {
    if (!workspace || queryTab) return;
    const cat = workspace.projectClass.defaultCategory || 'DATN';
    if (cat === 'PROJECT_1' && workspace.projectClass.phase === 'EXERCISES') {
      setActiveTab('exercises');
    } else if (cat === 'DATN') {
      setActiveTab('registrations');
    } else {
      setActiveTab('topics');
    }
  }, [workspace?.projectClass.id, queryTab]);

  const cls = workspace?.projectClass;
  const isAdvisor = Boolean(workspace?.isAdvisor);
  const category = cls?.defaultCategory || 'DATN';
  const workflow = CLASS_WORKFLOW_META[category] || CLASS_WORKFLOW_META.DATN;
  const catMeta = getCategoryMeta(category);
  const phaseMeta = getClassPhaseLabel(cls?.phase);

  const filteredRegistrations = useMemo(() => {
    if (regFilter === 'ALL') return registrations;
    return registrations.filter((r) => r.status === regFilter);
  }, [registrations, regFilter]);

  const myActiveRegistration = useMemo(
    () =>
      registrations.find((r) => {
        if (r.status === 'APPROVED') {
          return r.memberIds.includes(user?.id || '');
        }
        if (r.status === 'PENDING') {
          return r.submittedById === user?.id || r.memberIds.includes(user?.id || '');
        }
        return false;
      }),
    [registrations, user?.id],
  );

  const canStudentRegisterNow = useMemo(() => {
    if (isAdvisor || !cls) return false;
    if (category === 'PROJECT_1' && cls.phase === 'EXERCISES') return false;
    return !myActiveRegistration;
  }, [isAdvisor, cls, category, myActiveRegistration]);

  const handlePhaseChange = (phase: ClassPhase) => {
    if (!cls) return;
    askConfirm(
      'Xác nhận chuyển giai đoạn lớp',
      <>
        Bạn có chắc muốn chuyển lớp <b>{cls.code || cls.name}</b> sang{' '}
        <b>{getClassPhaseLabel(phase).label}</b>?
      </>,
      'Chuyển giai đoạn',
      'primary',
      async () => {
        try {
          await api.patch(`/classes/${cls.id}/phase`, { phase });
          toast.success(`Đã chuyển lớp sang: ${getClassPhaseLabel(phase).label}`);
          loadAll();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    );
  };

  // ---- Assignments ----
  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', assignmentForm.title);
      if (assignmentForm.description) fd.append('description', assignmentForm.description);
      if (assignmentForm.dueDate) fd.append('dueDate', new Date(assignmentForm.dueDate).toISOString());
      fd.append('maxScore', String(Number(assignmentForm.maxScore) || 10));
      if (assignmentFile) fd.append('file', assignmentFile);
      await api.post(`/classes/${classId}/assignments`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Đã giao bài tập mới cho lớp');
      setShowCreateAssignment(false);
      setAssignmentForm({ title: '', description: '', dueDate: '', maxScore: '10' });
      setAssignmentFile(null);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteAssignment = (id: string) => {
    const target = assignments.find((a) => a.id === id);
    askConfirm(
      'Xác nhận xóa bài tập',
      <>
        Bạn có chắc muốn xóa bài tập <b>{target?.title || 'này'}</b>? Toàn bộ bài nộp và điểm của
        sinh viên cho bài tập này sẽ bị xóa.
      </>,
      'Xóa bài tập',
      'danger',
      async () => {
        try {
          await api.delete(`/assignments/${id}`);
          toast.success('Đã xóa bài tập');
          loadAll();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    );
  };

  const handleSubmitAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitTarget) return;
    const fd = new FormData();
    if (submitContent) fd.append('content', submitContent);
    if (submitFile) fd.append('file', submitFile);
    try {
      await api.post(`/assignments/${submitTarget.id}/submit`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Đã nộp bài tập thành công!');
      setSubmitTarget(null);
      setSubmitContent('');
      setSubmitFile(null);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleGradeSubmission = (submissionId: string) => {
    askConfirm(
      'Xác nhận lưu điểm & nhận xét',
      <>
        Lưu điểm <b>{gradeScore}</b>
        {gradeComment ? ` cùng nhận xét "${gradeComment}"` : ''} và gửi thông báo cho sinh viên?
      </>,
      'Lưu chấm điểm',
      'primary',
      async () => {
        try {
          await api.patch(`/submissions/${submissionId}/grade`, {
            score: Number(gradeScore),
            advisorComment: gradeComment,
          });
          toast.success('Đã lưu điểm và bình luận nhận xét');
          setGradingId(null);
          setGradeComment('');
          loadAll();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    );
  };

  // ---- Topic Proposals ----
  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', topicForm.title);
      if (topicForm.description) fd.append('description', topicForm.description);
      if (topicForm.suggestedType) fd.append('suggestedType', topicForm.suggestedType);
      if (topicFile) fd.append('file', topicFile);
      await api.post(`/classes/${classId}/topics`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Đã thêm đề tài đề xuất');
      setShowCreateTopic(false);
      setTopicForm({ title: '', description: '', suggestedType: '' });
      setTopicFile(null);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteTopic = (id: string) => {
    const target = topics.find((t) => t.id === id);
    askConfirm(
      'Xác nhận xóa đề tài đề xuất',
      <>
        Bạn có chắc muốn xóa đề tài đề xuất <b>{target?.title || 'này'}</b> khỏi danh sách lớp?
      </>,
      'Xóa đề tài',
      'danger',
      async () => {
        try {
          await api.delete(`/topics/${id}`);
          toast.success('Đã xóa đề tài đề xuất');
          loadAll();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    );
  };

  const handlePublishTopics = () => {
    askConfirm(
      'Xác nhận gửi danh sách đề xuất đề tài',
      <>
        Gửi danh sách <b>{topics.length} đề tài đề xuất</b> và thông báo cho toàn bộ sinh viên trong
        lớp để bắt đầu đăng ký?
      </>,
      'Gửi cho sinh viên',
      'primary',
      async () => {
        try {
          await api.post(`/classes/${classId}/topics/publish`);
          toast.success('Đã gửi danh sách đề xuất đề tài cho toàn bộ sinh viên trong lớp!');
          loadAll();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    );
  };

  // ---- Topic Registrations ----
  const openRegistrationModal = (proposal?: TopicProposal) => {
    if (!user) return;
    const isDatn = category === 'DATN';
    setRegForm({
      topicProposalId: !isDatn && proposal ? proposal.id : '',
      isCustomTopic: isDatn || !proposal,
      title: proposal ? proposal.title : '',
      description: proposal?.description || '',
      projectType: proposal?.suggestedType || 'INDIVIDUAL',
      memberIds: [user.id],
      leaderId: user.id,
    });
    setRegFile(null);
    setShowRegisterModal(true);
  };

  const toggleTeammate = (studentId: string) => {
    if (studentId === user?.id) return; // submitter is always included
    setRegForm((prev) => {
      const exists = prev.memberIds.includes(studentId);
      const next = exists
        ? prev.memberIds.filter((id) => id !== studentId)
        : [...prev.memberIds, studentId];
      return {
        ...prev,
        memberIds: next,
        leaderId: next.includes(prev.leaderId) ? prev.leaderId : user?.id || next[0] || '',
      };
    });
  };

  const handleCreateRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const fd = new FormData();
      if (!regForm.isCustomTopic && regForm.topicProposalId) {
        fd.append('topicProposalId', regForm.topicProposalId);
      }
      fd.append('isCustomTopic', String(regForm.isCustomTopic));
      fd.append('title', regForm.title);
      if (regForm.description) fd.append('description', regForm.description);
      fd.append('projectType', regForm.projectType);
      const members =
        regForm.projectType === 'GROUP'
          ? regForm.memberIds
          : user?.id
            ? [user.id]
            : [];
      fd.append('memberIds', JSON.stringify(members));
      if (regForm.projectType === 'GROUP' && regForm.leaderId) {
        fd.append('leaderId', regForm.leaderId);
      }
      if (regFile) fd.append('file', regFile);

      await api.post(`/classes/${classId}/registrations`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('Đã gửi Phiếu đăng ký đề tài tới GVHD!');
      setShowRegisterModal(false);
      setRegFile(null);
      setActiveTab('registrations');
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleReviewRegistration = (regId: string, approve: boolean) => {
    const reg = registrations.find((r) => r.id === regId);
    askConfirm(
      approve ? 'Xác nhận duyệt Phiếu đăng ký đề tài' : 'Xác nhận từ chối Phiếu đăng ký',
      approve ? (
        <>
          Duyệt đề tài <b>{reg?.title}</b> của <b>{reg?.submittedBy.fullName}</b> và tự động tạo Đồ
          án chính thức trong Danh sách Quản lý Đồ án?
        </>
      ) : (
        <>
          Từ chối đề tài <b>{reg?.title}</b> và yêu cầu sinh viên chỉnh sửa, đăng ký lại?
        </>
      ),
      approve ? 'Duyệt & Tạo Đồ án' : 'Từ chối phiếu',
      approve ? 'primary' : 'danger',
      async () => {
        try {
          await api.patch(`/registrations/${regId}/review`, {
            approve,
            advisorComment: reviewComment || undefined,
          });
          toast.success(
            approve
              ? 'Đã duyệt phiếu và TẠO ĐỒ ÁN chính thức trong Danh sách Quản lý Đồ án!'
              : 'Đã từ chối phiếu đăng ký và gửi phản hồi cho sinh viên.',
          );
          setReviewingRegId(null);
          setReviewComment('');
          loadAll();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    );
  };

  if (loading || !workspace || !cls || !user) {
    return (
      <AppShell>
        <div className="py-12 text-center text-sm text-slate-400">Đang tải không gian lớp học...</div>
      </AppShell>
    );
  }

  const tabs: { key: TabKey; label: string; icon: any; count?: number }[] = [
    ...(workflow.hasExercises
      ? [{ key: 'exercises' as TabKey, label: 'Bài tập nửa kỳ đầu', icon: FileText, count: assignments.length }]
      : []),
    ...(workflow.hasTopicList
      ? [{ key: 'topics' as TabKey, label: 'Danh sách Đề xuất Đề tài', icon: BookOpen, count: topics.length }]
      : []),
    {
      key: 'registrations',
      label: 'Phiếu Đăng ký Đề tài',
      icon: ClipboardCheck,
      count: registrations.filter((r) => r.status === 'PENDING').length || registrations.length,
    },
    {
      key: 'projects',
      label: 'Đồ án đã duyệt',
      icon: FolderKanban,
      count: workspace.approvedProjects.length,
    },
    ...(isAdvisor
      ? [
          {
            key: 'reports' as TabKey,
            label: 'Báo cáo tuần',
            icon: FileText,
            count: classReportCount,
          },
        ]
      : []),
    {
      key: 'requirements',
      label: 'Yêu cầu nộp bài',
      icon: CalendarClock,
    },
    {
      key: 'materials',
      label: 'Tài liệu tham khảo',
      icon: BookOpen,
    },
  ];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/classes"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại danh sách lớp
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-900 px-2.5 py-0.5 font-mono text-[11px] font-bold text-white">
                {cls.course.code}
              </span>
              {cls.code && (
                <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                  Mã lớp: {cls.code}
                </span>
              )}
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Kỳ {cls.semester || '2026.1'}
              </span>
              <span className={`rounded-md px-2.5 py-0.5 text-[11px] font-bold ${catMeta.cls}`}>
                {catMeta.label}
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${phaseMeta.cls}`}>
                {phaseMeta.label}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                {cls.name}
              </h1>
              <div className="mt-2 text-xs text-slate-500">
                GVHD: <b className="text-slate-800">{cls.advisor?.fullName}</b> •{' '}
                <span>{workspace.enrolledStudents.length} sinh viên trong lớp</span>
              </div>
            </div>

            {isAdvisor && category === 'PROJECT_1' && (
              <div className="flex flex-wrap items-center gap-2">
                {cls.phase === 'EXERCISES' ? (
                  <button
                    onClick={() => handlePhaseChange('TOPIC_REGISTRATION')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Chuyển sang Nửa kỳ sau (Mở ĐK Đề tài)
                  </button>
                ) : (
                  <button
                    onClick={() => handlePhaseChange('EXERCISES')}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Quay lại Giai đoạn Bài tập
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Contextual Tabs */}
          <div className="mt-5 flex gap-1.5 overflow-x-auto border-t border-slate-100 pt-3">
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
                  {typeof t.count === 'number' && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ==================== TAB 1: EXERCISES (PROJECT I) ==================== */}
        {activeTab === 'exercises' && workflow.hasExercises && (
          <div className="space-y-4">
            {isAdvisor && (
              <div className="flex justify-end">
                <button
                  onClick={() => setShowCreateAssignment(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Giao bài tập mới
                </button>
              </div>
            )}

            {/* Phase 1 Grade Statistics & Average (rounded to .0 / .5) */}
            <Phase1GradeStats
              assignments={assignments}
              enrolledStudents={workspace.enrolledStudents}
              isAdvisor={isAdvisor}
              classLabel={cls.code || cls.name}
              onSelectAssignment={(as) => setDetailAssignment(as)}
            />

            {assignments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-400">
                Chưa có bài tập nào được giao.
              </div>
            ) : (
              <div className="space-y-4">
                {assignments.map((as) => {
                  const mySub = !isAdvisor ? as.submissions[0] : null;
                  return (
                    <div
                      key={as.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-[#f4a8b5]"
                    >
                      <div
                        onClick={() => setDetailAssignment(as)}
                        className="flex cursor-pointer flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-bold text-slate-900 hover:text-[#C02135]">
                              {as.title}
                            </h3>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              Thang điểm: {as.maxScore}
                            </span>
                          </div>
                          {as.description && (
                            <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-slate-600">
                              {as.description}
                            </p>
                          )}
                          {as.fileUrl && (
                            <a
                              href={`${BACKEND_URL}${as.fileUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                            >
                              <Paperclip className="h-3.5 w-3.5" />
                              {as.fileName || 'Tệp đề bài'}{' '}
                              {as.fileSize ? `(${formatFileSize(as.fileSize)})` : ''}
                            </a>
                          )}
                          <div className="mt-1.5 text-[11px] text-slate-400">
                            Hạn nộp: <b>{formatDateTime(as.dueDate)}</b> • Đã nộp:{' '}
                            <b>
                              {as._count?.submissions ?? as.submissions.length}/
                              {workspace.enrolledStudents.length}
                            </b>{' '}
                            sinh viên
                          </div>
                        </div>

                        {isAdvisor ? (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteAssignment(as.id);
                            }}
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                            title="Xóa bài tập"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSubmitTarget(as);
                              setSubmitContent(mySub?.content || '');
                              setSubmitFile(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            {mySub ? 'Nộp lại bài' : 'Nộp bài'}
                          </button>
                        )}
                      </div>

                      {/* Student own submission view */}
                      {!isAdvisor && mySub && (
                        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-emerald-800">
                              Đã nộp lúc {formatDateTime(mySub.submittedAt)}
                            </span>
                            {mySub.score !== null && mySub.score !== undefined ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                                <Award className="h-3 w-3" />
                                Điểm: {mySub.score}/{as.maxScore}
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                                Chờ GVHD chấm
                              </span>
                            )}
                          </div>
                          {mySub.content && <p className="mt-1.5 text-slate-700">{mySub.content}</p>}
                          {mySub.fileUrl && (
                            <a
                              href={`${BACKEND_URL}${mySub.fileUrl}`}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-indigo-700 hover:bg-indigo-50"
                            >
                              <Paperclip className="h-3 w-3" />
                              {mySub.fileName} {mySub.fileSize ? `(${formatFileSize(mySub.fileSize)})` : ''}
                            </a>
                          )}
                          {mySub.advisorComment && (
                            <div className="mt-2 rounded-lg bg-white p-2.5 text-slate-700">
                              <b className="text-indigo-700">Bình luận của GVHD:</b> {mySub.advisorComment}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Advisor submissions list & grading */}
                      {isAdvisor && (
                        <div className="mt-3 space-y-2">
                          {as.submissions.length === 0 ? (
                            <div className="text-xs text-slate-400">Chưa có sinh viên nào nộp bài.</div>
                          ) : (
                            as.submissions.map((sub) => (
                              <div
                                key={sub.id}
                                className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className="font-bold text-slate-900">
                                      {sub.student.fullName}
                                    </span>{' '}
                                    <span className="text-slate-400">
                                      ({sub.student.studentCode}) • {formatDateTime(sub.submittedAt)}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    {sub.score !== null && sub.score !== undefined && (
                                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-700">
                                        {sub.score}/{as.maxScore}
                                      </span>
                                    )}
                                    <button
                                      onClick={() => {
                                        setGradingId(sub.id);
                                        setGradeScore(sub.score !== null && sub.score !== undefined ? String(sub.score) : '9');
                                        setGradeComment(sub.advisorComment || '');
                                      }}
                                      className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-semibold text-indigo-700 hover:bg-indigo-50"
                                    >
                                      {sub.score !== null && sub.score !== undefined ? 'Sửa điểm' : 'Chấm bài'}
                                    </button>
                                  </div>
                                </div>
                                {sub.content && <p className="mt-1.5 text-slate-600">{sub.content}</p>}
                                {sub.fileUrl && (
                                  <a
                                    href={`${BACKEND_URL}${sub.fileUrl}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="mt-1.5 inline-flex items-center gap-1 text-indigo-600 underline"
                                  >
                                    <Paperclip className="h-3 w-3" />
                                    {sub.fileName}
                                  </a>
                                )}
                                {sub.advisorComment && gradingId !== sub.id && (
                                  <div className="mt-1.5 text-emerald-800">
                                    <b>Nhận xét:</b> {sub.advisorComment}
                                  </div>
                                )}
                                {gradingId === sub.id && (
                                  <div className="mt-2.5 flex flex-wrap items-end gap-2 rounded-lg border border-indigo-200 bg-white p-3">
                                    <div className="w-24">
                                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                                        Điểm (/{as.maxScore})
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        max={as.maxScore}
                                        step={0.25}
                                        value={gradeScore}
                                        onChange={(e) => setGradeScore(e.target.value)}
                                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                                      />
                                    </div>
                                    <div className="flex-1 min-w-[200px]">
                                      <label className="mb-1 block text-[11px] font-medium text-slate-600">
                                        Bình luận / Nhận xét
                                      </label>
                                      <input
                                        value={gradeComment}
                                        onChange={(e) => setGradeComment(e.target.value)}
                                        placeholder="Nhận xét bài làm..."
                                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                                      />
                                    </div>
                                    <button
                                      onClick={() => handleGradeSubmission(sub.id)}
                                      className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                                    >
                                      Lưu chấm
                                    </button>
                                    <button
                                      onClick={() => setGradingId(null)}
                                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-600"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: TOPIC PROPOSALS ==================== */}
        {activeTab === 'topics' && workflow.hasTopicList && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs text-slate-600">
                Trạng thái danh sách đề xuất:{' '}
                {cls.topicsPublished ? (
                  <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-700">
                    Đã gửi cho Sinh viên
                  </span>
                ) : (
                  <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-700">
                    Bản nháp (Chưa gửi cho SV)
                  </span>
                )}
              </div>

              {isAdvisor ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setShowCreateTopic(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    <Plus className="h-4 w-4" />
                    Thêm đề tài đề xuất
                  </button>
                  <button
                    onClick={handlePublishTopics}
                    disabled={topics.length === 0}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {cls.topicsPublished ? 'Gửi thông báo cập nhật cho SV' : 'Gửi danh sách đề xuất cho SV'}
                  </button>
                </div>
              ) : (
                canStudentRegisterNow && (
                  <button
                    onClick={() => openRegistrationModal(undefined)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    Tự đề xuất đề tài riêng
                  </button>
                )
              )}
            </div>

            {!isAdvisor && category === 'PROJECT_1' && cls.phase === 'EXERCISES' ? (
              <div className="rounded-2xl border border-sky-200 bg-sky-50 p-8 text-center text-sm text-sky-800">
                Lớp <b>Project I</b> đang ở giai đoạn <b>Bài tập nửa kỳ đầu</b>. GVHD sẽ gửi danh
                sách đề xuất đề tài vào nửa kỳ sau.
              </div>
            ) : !isAdvisor && !cls.topicsPublished ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-sm text-slate-500">
                  GVHD chưa gửi danh sách đề xuất đề tài cho lớp này. Bạn vẫn có thể tự đề xuất đề
                  tài riêng để gửi Phiếu đăng ký!
                </p>
                {canStudentRegisterNow && (
                  <button
                    onClick={() => openRegistrationModal(undefined)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                  >
                    <Plus className="h-4 w-4" />
                    Tự đề xuất đề tài riêng (Điền phiếu ĐK)
                  </button>
                )}
              </div>
            ) : topics.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-400">
                Chưa có đề tài đề xuất nào. {isAdvisor && 'Nhấn "Thêm đề tài đề xuất" để tạo danh sách gửi sinh viên.'}
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="w-14 px-4 py-3.5 text-center">STT</th>
                        <th className="px-4 py-3.5">Tên đề tài</th>
                        <th className="px-4 py-3.5">Mô tả / Yêu cầu</th>
                        <th className="px-4 py-3.5">Gợi ý hình thức</th>
                        <th className="px-4 py-3.5 text-center">Đã duyệt</th>
                        {(isAdvisor || canStudentRegisterNow) && (
                          <th className="px-5 py-3.5 text-right">Thao tác</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {topics.map((t, index) => (
                        <tr
                          key={t.id}
                          onClick={() => setDetailTopic(t)}
                          className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                        >
                          <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                            {index + 1}
                          </td>
                          <td className="px-4 py-3.5 font-bold text-slate-900">{t.title}</td>
                          <td className="max-w-md px-4 py-3.5 text-slate-600">
                            {t.description ? (
                              <p className="line-clamp-2 whitespace-pre-line">{t.description}</p>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                            {t.fileUrl && (
                              <a
                                href={`${BACKEND_URL}${t.fileUrl}`}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                              >
                                <Paperclip className="h-3 w-3" />
                                {t.fileName || 'Tệp đính kèm'}{' '}
                                {t.fileSize ? `(${formatFileSize(t.fileSize)})` : ''}
                              </a>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            {t.suggestedType === 'GROUP' ? (
                              <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                                Nhóm
                              </span>
                            ) : t.suggestedType === 'INDIVIDUAL' ? (
                              <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                                Cá nhân
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                                Cá nhân & Nhóm
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                t.approvedCount > 0
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {t.approvedCount}
                            </span>
                          </td>
                          {(isAdvisor || canStudentRegisterNow) && (
                            <td
                              className="px-5 py-3.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {isAdvisor ? (
                                <button
                                  onClick={() => handleDeleteTopic(t.id)}
                                  className="inline-flex items-center gap-1 rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                  title="Xóa đề tài đề xuất"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => openRegistrationModal(t)}
                                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                                >
                                  Chọn đề tài này
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 3: TOPIC REGISTRATIONS ==================== */}
        {activeTab === 'registrations' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {isAdvisor ? (
                <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
                  {(
                    [
                      { id: 'ALL', label: 'Tất cả' },
                      { id: 'PENDING', label: 'Chờ duyệt' },
                      { id: 'APPROVED', label: 'Đã duyệt' },
                      { id: 'REJECTED', label: 'Từ chối' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setRegFilter(f.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        regFilter === f.id ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div />
              )}

              {!isAdvisor && canStudentRegisterNow && (
                <button
                  onClick={() => openRegistrationModal(undefined)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                >
                  <ClipboardCheck className="h-4 w-4" />
                  Điền Phiếu Đăng ký Đề tài
                </button>
              )}
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="w-12 px-4 py-3 text-center">STT</th>
                      <th className="px-4 py-3">Đề tài đăng ký</th>
                      <th className="px-4 py-3">Người gửi &amp; Thành viên</th>
                      <th className="px-4 py-3">Hình thức</th>
                      <th className="px-4 py-3">Trạng thái</th>
                      <th className="px-5 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredRegistrations.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-sm text-slate-400">
                          {isAdvisor
                            ? 'Chưa có Phiếu đăng ký đề tài nào từ sinh viên.'
                            : 'Bạn chưa gửi Phiếu đăng ký đề tài nào cho lớp này.'}
                        </td>
                      </tr>
                    ) : (
                      filteredRegistrations.map((reg, index) => (
                        <React.Fragment key={reg.id}>
                          <tr
                            onClick={() => {
                              setDetailReg(reg);
                              setReviewComment('');
                            }}
                            className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                          >
                            <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                              {index + 1}
                            </td>
                            <td className="max-w-md px-4 py-3.5">
                              <div className="font-bold text-slate-900">{reg.title}</div>
                              {reg.description && (
                                <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                                  {reg.description}
                                </div>
                              )}
                              {reg.fileUrl && (
                                <a
                                  href={`${BACKEND_URL}${reg.fileUrl}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="mt-1.5 inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100"
                                >
                                  <Paperclip className="h-3 w-3" />
                                  {reg.fileName || 'Tệp đề cương'}{' '}
                                  {reg.fileSize ? `(${formatFileSize(reg.fileSize)})` : ''}
                                </a>
                              )}
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                  {reg.isCustomTopic ? 'SV tự đề xuất' : 'Từ danh sách GVHD'}
                                </span>
                                <span className="text-[10px] text-slate-400">
                                  {formatDateTime(reg.createdAt)}
                                </span>
                              </div>
                              {reg.advisorComment && (
                                <div
                                  className={`mt-2 rounded-lg px-2.5 py-1.5 text-[11px] ${
                                    reg.status === 'REJECTED'
                                      ? 'border border-rose-200 bg-rose-50 text-rose-800'
                                      : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                                  }`}
                                >
                                  <b>Nhận xét GVHD:</b> {reg.advisorComment}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-medium text-slate-800">
                                {reg.submittedBy.fullName}{' '}
                                <span className="font-mono text-[11px] text-slate-400">
                                  ({reg.submittedBy.studentCode})
                                </span>
                              </div>
                              {reg.members && reg.members.length > 0 && (
                                <div className="mt-1 flex flex-wrap gap-1">
                                  {reg.members.map((m) => (
                                    <span
                                      key={m.id}
                                      className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700"
                                    >
                                      {m.fullName}
                                      {reg.projectType === 'GROUP' && m.id === reg.leaderId
                                        ? ' (Leader)'
                                        : ''}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                  reg.projectType === 'GROUP'
                                    ? 'bg-violet-100 text-violet-700'
                                    : 'bg-amber-100 text-amber-700'
                                }`}
                              >
                                {reg.projectType === 'GROUP' ? 'Nhóm' : 'Cá nhân'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                  reg.status === 'APPROVED'
                                    ? 'bg-emerald-100 text-emerald-700'
                                    : reg.status === 'REJECTED'
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-amber-100 text-amber-700'
                                }`}
                              >
                                {reg.status === 'APPROVED'
                                  ? 'Đã duyệt → Đồ án'
                                  : reg.status === 'REJECTED'
                                    ? 'Từ chối / Cần sửa'
                                    : 'Chờ GVHD duyệt'}
                              </span>
                            </td>
                            <td
                              className="px-5 py-3.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1.5">
                                {reg.project && (
                                  <Link
                                    href={`/projects/${reg.project.id}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                                  >
                                    <FolderKanban className="h-3.5 w-3.5" />
                                    Mở Đồ án
                                  </Link>
                                )}
                                {isAdvisor && reg.status === 'PENDING' && reviewingRegId !== reg.id && (
                                  <button
                                    onClick={() => {
                                      setReviewingRegId(reg.id);
                                      setReviewComment('');
                                    }}
                                    className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                                  >
                                    Xét duyệt
                                  </button>
                                )}
                                {!reg.project && !(isAdvisor && reg.status === 'PENDING') && (
                                  <span className="text-[11px] text-slate-400">—</span>
                                )}
                              </div>
                            </td>
                          </tr>
                          {isAdvisor && reviewingRegId === reg.id && (
                            <tr className="bg-indigo-50/50">
                              <td colSpan={6} className="px-5 py-3.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <input
                                    value={reviewComment}
                                    onChange={(e) => setReviewComment(e.target.value)}
                                    placeholder="Nhập nhận xét hoặc lý do (tùy chọn khi duyệt, nên nhập khi từ chối)..."
                                    className="min-w-[260px] flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
                                  />
                                  <button
                                    onClick={() => setReviewingRegId(null)}
                                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600"
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    onClick={() => handleReviewRegistration(reg.id, false)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Từ chối
                                  </button>
                                  <button
                                    onClick={() => handleReviewRegistration(reg.id, true)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Duyệt &amp; Tạo Đồ án
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 4: APPROVED PROJECTS ==================== */}
        {activeTab === 'projects' && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="w-12 px-4 py-3 text-center">STT</th>
                    <th className="px-4 py-3">Tên đề tài</th>
                    <th className="px-4 py-3">Hình thức</th>
                    <th className="px-4 py-3">Thể loại</th>
                    <th className="px-4 py-3">Thành viên</th>
                    <th className="w-40 px-4 py-3">Tiến độ</th>
                    <th className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workspace.approvedProjects.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-sm text-slate-400">
                        Chưa có đồ án nào được duyệt trong lớp này. Khi GVHD duyệt Phiếu đăng ký đề
                        tài, đồ án sẽ tự động xuất hiện tại đây và trong mục &quot;Danh sách Đồ
                        án&quot;.
                      </td>
                    </tr>
                  ) : (
                    workspace.approvedProjects.map((p, index) => (
                      <tr
                        key={p.id}
                        onClick={() => router.push(`/projects/${p.id}`)}
                        className="cursor-pointer transition hover:bg-indigo-50/40"
                      >
                        <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                          {index + 1}
                        </td>
                        <td className="max-w-xs px-4 py-3.5 font-bold text-slate-900">{p.title}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                              p.type === 'GROUP'
                                ? 'bg-violet-100 text-violet-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {p.type === 'GROUP' ? 'Nhóm' : 'Cá nhân'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold ${
                              getCategoryMeta(p.category).cls
                            }`}
                          >
                            {getCategoryMeta(p.category).label}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {p.members.map((m) => m.user.fullName).join(', ')}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="mb-1 flex justify-between text-[11px]">
                            <span className="font-bold text-indigo-600">{p.progressPercent}%</span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-600"
                              style={{ width: `${Math.min(100, p.progressPercent)}%` }}
                            />
                          </div>
                        </td>
                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Link
                            href={`/projects/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                          >
                            Mở đồ án
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {/* ==================== TAB: YÊU CẦU NỘP BÀI ==================== */}
        {activeTab === 'requirements' && (
          <ClassNoticesPanel
            classId={cls.id}
            isAdvisor={isAdvisor}
            fixedType="SUBMISSION_REQ"
            classProjects={workspace.approvedProjects.map((p) => ({
              id: p.id,
              title: p.title,
              type: p.type,
            }))}
            enrolledCount={workspace.enrolledStudents.length}
          />
        )}

        {/* ==================== TAB: TÀI LIỆU THAM KHẢO ==================== */}
        {activeTab === 'materials' && (
          <ClassNoticesPanel
            classId={cls.id}
            isAdvisor={isAdvisor}
            fixedType="MATERIAL"
            classProjects={workspace.approvedProjects.map((p) => ({
              id: p.id,
              title: p.title,
              type: p.type,
            }))}
            enrolledCount={workspace.enrolledStudents.length}
          />
        )}

        {/* ==================== TAB: BÁO CÁO TUẦN CỦA CẢ LỚP ==================== */}
        {activeTab === 'reports' && (
          <ClassWeeklyReportsPanel
            classId={classId}
            isAdvisor={isAdvisor}
            onCountChange={setClassReportCount}
          />
        )}
      </div>

      {/* ==================== MODAL: ASSIGNMENT DETAIL (ZOOM VIEW) ==================== */}
      {detailAssignment && (
        <div
          onClick={() => setDetailAssignment(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[11px] font-bold text-[#A11B2C]">
                    Bài tập Project I
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                    Thang điểm: {detailAssignment.maxScore}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-bold text-slate-900">
                  {detailAssignment.title}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>
                    Đã nộp:{' '}
                    <b>
                      {detailAssignment._count?.submissions ?? detailAssignment.submissions.length}/
                      {workspace.enrolledStudents.length}
                    </b>{' '}
                    sinh viên
                  </span>
                  <span>•</span>
                  <span>Giao lúc: {formatDateTime(detailAssignment.createdAt)}</span>
                </div>
              </div>
              <button
                onClick={() => setDetailAssignment(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {detailAssignment.dueDate && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#f9d0d7] bg-[#FDF2F4] px-4 py-3 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-[#8C1524]">
                    <CalendarClock className="h-4 w-4 text-[#C02135]" />
                    <span>Hạn nộp: {formatDateTime(detailAssignment.dueDate)}</span>
                  </div>
                  {new Date(detailAssignment.dueDate).getTime() < Date.now() && (
                    <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      Đã quá hạn
                    </span>
                  )}
                </div>
              )}

              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Nội dung / Yêu cầu chi tiết
                </div>
                <div className="min-h-[110px] whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {detailAssignment.description || 'Không có mô tả chi tiết.'}
                </div>
              </div>

              {detailAssignment.fileUrl && (
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Tệp đề bài đính kèm
                  </div>
                  <a
                    href={`${BACKEND_URL}${detailAssignment.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm transition hover:border-[#C02135] hover:bg-[#FDF2F4]/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Paperclip className="h-4 w-4 shrink-0 text-[#C02135]" />
                      <span className="truncate font-semibold text-slate-800">
                        {detailAssignment.fileName || 'Tải tệp đề bài'}
                      </span>
                      {detailAssignment.fileSize ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          ({formatFileSize(detailAssignment.fileSize)})
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#FDF2F4] px-3 py-1.5 text-xs font-semibold text-[#A11B2C]">
                      Tải về
                    </span>
                  </a>
                </div>
              )}

              {!isAdvisor && detailAssignment.submissions[0] && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-emerald-800">
                      Bài nộp của bạn ({formatDateTime(detailAssignment.submissions[0].submittedAt)})
                    </span>
                    {detailAssignment.submissions[0].score !== null &&
                    detailAssignment.submissions[0].score !== undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C02135] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <Award className="h-3 w-3" />
                        Điểm: {detailAssignment.submissions[0].score}/{detailAssignment.maxScore}
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                        Chờ GVHD chấm
                      </span>
                    )}
                  </div>
                  {detailAssignment.submissions[0].content && (
                    <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                      {detailAssignment.submissions[0].content}
                    </p>
                  )}
                  {detailAssignment.submissions[0].fileUrl && (
                    <a
                      href={`${BACKEND_URL}${detailAssignment.submissions[0].fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 font-semibold text-[#A11B2C] hover:bg-[#FDF2F4]"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      {detailAssignment.submissions[0].fileName}
                    </a>
                  )}
                  {detailAssignment.submissions[0].advisorComment && (
                    <div className="mt-2.5 rounded-lg bg-white p-3 text-slate-700">
                      <b className="text-[#A11B2C]">Nhận xét GVHD:</b>{' '}
                      {detailAssignment.submissions[0].advisorComment}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailAssignment(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              {!isAdvisor && (
                <button
                  type="button"
                  onClick={() => {
                    const target = detailAssignment;
                    const existing = target.submissions[0];
                    setDetailAssignment(null);
                    setSubmitTarget(target);
                    setSubmitContent(existing?.content || '');
                    setSubmitFile(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-5 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {detailAssignment.submissions[0] ? 'Nộp lại bài' : 'Nộp bài'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: TOPIC PROPOSAL DETAIL (ZOOM VIEW) ==================== */}
      {detailTopic && (
        <div
          onClick={() => setDetailTopic(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex rounded-full bg-[#FDF2F4] px-2.5 py-0.5 text-[11px] font-bold text-[#A11B2C]">
                    Đề tài đề xuất
                  </span>
                  {detailTopic.suggestedType === 'GROUP' ? (
                    <span className="inline-flex rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                      Gợi ý: Nhóm
                    </span>
                  ) : detailTopic.suggestedType === 'INDIVIDUAL' ? (
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                      Gợi ý: Cá nhân
                    </span>
                  ) : (
                    <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      Cá nhân &amp; Nhóm
                    </span>
                  )}
                  <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Đã duyệt: {detailTopic.approvedCount}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-bold text-slate-900">{detailTopic.title}</h2>
                <div className="mt-1 text-xs text-slate-500">
                  Ngày tạo: {formatDateTime(detailTopic.createdAt)}
                </div>
              </div>
              <button
                onClick={() => setDetailTopic(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Mô tả / Yêu cầu chi tiết
                </div>
                <div className="min-h-[120px] whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {detailTopic.description || 'Không có mô tả chi tiết.'}
                </div>
              </div>

              {detailTopic.fileUrl && (
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Tệp đính kèm mô tả đề tài
                  </div>
                  <a
                    href={`${BACKEND_URL}${detailTopic.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm transition hover:border-[#C02135] hover:bg-[#FDF2F4]/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Paperclip className="h-4 w-4 shrink-0 text-[#C02135]" />
                      <span className="truncate font-semibold text-slate-800">
                        {detailTopic.fileName || 'Tải tệp mô tả đề tài'}
                      </span>
                      {detailTopic.fileSize ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          ({formatFileSize(detailTopic.fileSize)})
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#FDF2F4] px-3 py-1.5 text-xs font-semibold text-[#A11B2C]">
                      Tải về
                    </span>
                  </a>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailTopic(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              {!isAdvisor && canStudentRegisterNow && (
                <button
                  type="button"
                  onClick={() => {
                    const chosen = detailTopic;
                    setDetailTopic(null);
                    openRegistrationModal(chosen);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C02135] px-5 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
                >
                  Chọn đề tài này (Điền phiếu ĐK)
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: REGISTRATION DETAIL (ZOOM VIEW) ==================== */}
      {detailReg && (
        <div
          onClick={() => setDetailReg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      detailReg.status === 'APPROVED'
                        ? 'bg-emerald-100 text-emerald-700'
                        : detailReg.status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {detailReg.status === 'APPROVED'
                      ? 'Đã duyệt → Đồ án'
                      : detailReg.status === 'REJECTED'
                        ? 'Từ chối / Cần sửa'
                        : 'Chờ GVHD duyệt'}
                  </span>
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      detailReg.projectType === 'GROUP'
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {detailReg.projectType === 'GROUP' ? 'Đồ án Nhóm' : 'Đồ án Cá nhân'}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    {detailReg.isCustomTopic ? 'SV tự đề xuất' : 'Từ danh sách GVHD'}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-bold text-slate-900">{detailReg.title}</h2>
                <div className="mt-1 text-xs text-slate-500">
                  Người gửi: <b className="text-slate-800">{detailReg.submittedBy.fullName}</b> (
                  {detailReg.submittedBy.studentCode}) • {formatDateTime(detailReg.createdAt)}
                </div>
              </div>
              <button
                onClick={() => setDetailReg(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {detailReg.members && detailReg.members.length > 0 && (
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Thành viên đăng ký ({detailReg.members.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {detailReg.members.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#f9d0d7] bg-[#FDF2F4] px-3 py-1.5 text-xs font-semibold text-[#8C1524]"
                      >
                        {m.fullName}
                        {m.studentCode ? (
                          <span className="font-mono text-[11px] text-slate-500">
                            ({m.studentCode})
                          </span>
                        ) : null}
                        {detailReg.projectType === 'GROUP' && m.id === detailReg.leaderId && (
                          <span className="rounded bg-[#C02135] px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Leader
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Mô tả mục tiêu / Yêu cầu đề tài
                </div>
                <div className="min-h-[110px] whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {detailReg.description || 'Không có mô tả chi tiết.'}
                </div>
              </div>

              {detailReg.fileUrl && (
                <div>
                  <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                    Tệp đề cương / Tài liệu đính kèm
                  </div>
                  <a
                    href={`${BACKEND_URL}${detailReg.fileUrl}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm transition hover:border-[#C02135] hover:bg-[#FDF2F4]/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Paperclip className="h-4 w-4 shrink-0 text-[#C02135]" />
                      <span className="truncate font-semibold text-slate-800">
                        {detailReg.fileName || 'Tải tệp đề cương'}
                      </span>
                      {detailReg.fileSize ? (
                        <span className="shrink-0 text-xs text-slate-400">
                          ({formatFileSize(detailReg.fileSize)})
                        </span>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#FDF2F4] px-3 py-1.5 text-xs font-semibold text-[#A11B2C]">
                      Tải về
                    </span>
                  </a>
                </div>
              )}

              {detailReg.advisorComment && (
                <div
                  className={`rounded-xl p-4 text-xs ${
                    detailReg.status === 'REJECTED'
                      ? 'border border-rose-200 bg-rose-50 text-rose-800'
                      : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  <b>Nhận xét của GVHD:</b> {detailReg.advisorComment}
                </div>
              )}

              {isAdvisor && detailReg.status === 'PENDING' && (
                <div className="space-y-3 rounded-xl border border-[#f9d0d7] bg-[#FDF2F4]/50 p-4">
                  <label className="block text-xs font-semibold text-slate-700">
                    Nhận xét / Lý do xét duyệt (tùy chọn khi duyệt, nên nhập khi từ chối)
                  </label>
                  <input
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder="Nhập nhận xét gửi tới sinh viên..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  />
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailReg(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              {detailReg.project && (
                <Link
                  href={`/projects/${detailReg.project.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <FolderKanban className="h-3.5 w-3.5" />
                  Mở Đồ án
                </Link>
              )}
              {isAdvisor && detailReg.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailReg.id;
                      setDetailReg(null);
                      handleReviewRegistration(id, false);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Từ chối
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailReg.id;
                      setDetailReg(null);
                      handleReviewRegistration(id, true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Duyệt &amp; Tạo Đồ án
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CREATE ASSIGNMENT ==================== */}
      {showCreateAssignment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Giao Bài tập mới (Project I)</h2>
              <button
                onClick={() => setShowCreateAssignment(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateAssignment} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tiêu đề bài tập *
                </label>
                <input
                  required
                  value={assignmentForm.title}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="VD: Bài tập tuần 2 - Thiết kế CSDL"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Yêu cầu chi tiết
                </label>
                <textarea
                  rows={5}
                  value={assignmentForm.description}
                  onChange={(e) =>
                    setAssignmentForm({ ...assignmentForm, description: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Mô tả chi tiết yêu cầu, tiêu chí chấm điểm và hướng dẫn nộp bài..."
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Hạn nộp
                  </label>
                  <input
                    type="datetime-local"
                    value={assignmentForm.dueDate}
                    onChange={(e) =>
                      setAssignmentForm({ ...assignmentForm, dueDate: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Thang điểm
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={assignmentForm.maxScore}
                    onChange={(e) =>
                      setAssignmentForm({ ...assignmentForm, maxScore: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp đính kèm đề bài / tài liệu hướng dẫn (tùy chọn, tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                  <Upload className="h-5 w-5 text-indigo-600" />
                  <span className="mt-1.5 text-xs font-medium text-slate-700">
                    {assignmentFile
                      ? `${assignmentFile.name} (${formatFileSize(assignmentFile.size)})`
                      : 'Nhấn để chọn tệp đính kèm (.pdf, .docx, .xlsx, .pptx, .zip, .png, .jpg...)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                    className="hidden"
                    onChange={(e) => setAssignmentFile(e.target.files?.[0] || null)}
                  />
                </label>
                {assignmentFile && (
                  <button
                    type="button"
                    onClick={() => setAssignmentFile(null)}
                    className="mt-1.5 text-xs font-medium text-rose-600 hover:underline"
                  >
                    Gỡ tệp đã chọn
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateAssignment(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Giao bài tập
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: SUBMIT ASSIGNMENT ==================== */}
      {submitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Nộp bài: {submitTarget.title}</h2>
              <button onClick={() => setSubmitTarget(null)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSubmitAssignment} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Ghi chú / Link bài làm
                </label>
                <textarea
                  rows={5}
                  value={submitContent}
                  onChange={(e) => setSubmitContent(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Mô tả bài làm hoặc dán link GitHub / Google Drive..."
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp đính kèm (.pdf, .docx, .xlsx, .pptx, .zip, .png... — tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                  <Upload className="h-5 w-5 text-indigo-600" />
                  <span className="mt-1.5 text-xs font-medium text-slate-700">
                    {submitFile
                      ? `${submitFile.name} (${formatFileSize(submitFile.size)})`
                      : 'Chọn tệp bài nộp'}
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
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Xác nhận nộp bài
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: CREATE TOPIC PROPOSAL ==================== */}
      {showCreateTopic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Thêm Đề tài Đề xuất</h2>
              <button
                onClick={() => setShowCreateTopic(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateTopic} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tên đề tài *
                </label>
                <input
                  required
                  value={topicForm.title}
                  onChange={(e) => setTopicForm({ ...topicForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="VD: Xây dựng ứng dụng quản lý chi tiêu cá nhân"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mô tả / Yêu cầu
                </label>
                <textarea
                  rows={5}
                  value={topicForm.description}
                  onChange={(e) => setTopicForm({ ...topicForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Mô tả phạm vi, công nghệ dự kiến và yêu cầu đầu ra..."
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Gợi ý hình thức
                </label>
                <select
                  value={topicForm.suggestedType}
                  onChange={(e) =>
                    setTopicForm({ ...topicForm, suggestedType: e.target.value as '' | ProjectType })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">Cả Cá nhân &amp; Nhóm</option>
                  <option value="INDIVIDUAL">Cá nhân</option>
                  <option value="GROUP">Nhóm</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp đính kèm mô tả đề tài (tùy chọn, tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                  <Upload className="h-5 w-5 text-indigo-600" />
                  <span className="mt-1.5 text-xs font-medium text-slate-700">
                    {topicFile
                      ? `${topicFile.name} (${formatFileSize(topicFile.size)})`
                      : 'Nhấn để chọn tệp đính kèm (.pdf, .docx, .xlsx, .pptx, .zip...)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                    className="hidden"
                    onChange={(e) => setTopicFile(e.target.files?.[0] || null)}
                  />
                </label>
                {topicFile && (
                  <button
                    type="button"
                    onClick={() => setTopicFile(null)}
                    className="mt-1.5 text-xs font-medium text-rose-600 hover:underline"
                  >
                    Gỡ tệp đã chọn
                  </button>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateTopic(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Lưu đề tài
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL: TOPIC REGISTRATION FORM (STUDENT) ==================== */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Phiếu Đăng ký Đề tài</h2>
                <p className="text-xs text-slate-500">
                  {cls.code || cls.name} • {catMeta.label}
                </p>
              </div>
              <button
                onClick={() => setShowRegisterModal(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleCreateRegistration} className="space-y-4">
              {workflow.hasTopicList && topics.length > 0 && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Nguồn đề tài
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRegForm({ ...regForm, isCustomTopic: false })}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                        !regForm.isCustomTopic
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Chọn từ danh sách GVHD
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRegForm({ ...regForm, isCustomTopic: true, topicProposalId: '' })
                      }
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                        regForm.isCustomTopic
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      Tự đề xuất đề tài riêng
                    </button>
                  </div>
                </div>
              )}

              {!regForm.isCustomTopic && workflow.hasTopicList && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    Chọn đề tài đề xuất *
                  </label>
                  <select
                    required
                    value={regForm.topicProposalId}
                    onChange={(e) => {
                      const found = topics.find((t) => t.id === e.target.value);
                      setRegForm({
                        ...regForm,
                        topicProposalId: e.target.value,
                        title: found?.title || '',
                        description: found?.description || '',
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Chọn đề tài --</option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tên đề tài *
                </label>
                <input
                  required
                  value={regForm.title}
                  onChange={(e) => setRegForm({ ...regForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Nhập tên đề tài đăng ký..."
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mô tả mục tiêu / Công nghệ dự kiến
                </label>
                <textarea
                  rows={5}
                  value={regForm.description}
                  onChange={(e) => setRegForm({ ...regForm, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Mô tả ngắn gọn phạm vi, mục tiêu và công nghệ dự kiến của đề tài..."
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp đính kèm đề cương / tài liệu (tùy chọn, tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                  <Upload className="h-5 w-5 text-indigo-600" />
                  <span className="mt-1.5 text-xs font-medium text-slate-700">
                    {regFile
                      ? `${regFile.name} (${formatFileSize(regFile.size)})`
                      : 'Nhấn để chọn tệp đính kèm (.pdf, .docx, .xlsx, .pptx, .zip...)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                    className="hidden"
                    onChange={(e) => setRegFile(e.target.files?.[0] || null)}
                  />
                </label>
                {regFile && (
                  <button
                    type="button"
                    onClick={() => setRegFile(null)}
                    className="mt-1.5 text-xs font-medium text-rose-600 hover:underline"
                  >
                    Gỡ tệp đã chọn
                  </button>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Hình thức thực hiện *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRegForm({
                        ...regForm,
                        projectType: 'INDIVIDUAL',
                        memberIds: [user.id],
                        leaderId: user.id,
                      })
                    }
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      regForm.projectType === 'INDIVIDUAL'
                        ? 'border-amber-500 bg-amber-50 text-amber-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <UserIcon className="h-3.5 w-3.5" />
                    Cá nhân
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegForm({ ...regForm, projectType: 'GROUP' })}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold ${
                      regForm.projectType === 'GROUP'
                        ? 'border-violet-600 bg-violet-50 text-violet-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Nhóm sinh viên
                  </button>
                </div>
              </div>

              {regForm.projectType === 'GROUP' && (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-700">
                    Chọn thành viên cùng lớp & Trưởng nhóm (Leader)
                  </label>
                  <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
                    {workspace.enrolledStudents.map((st) => {
                      const checked = regForm.memberIds.includes(st.id);
                      const isMe = st.id === user.id;
                      return (
                        <div
                          key={st.id}
                          className="flex items-center justify-between rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                        >
                          <label className="flex cursor-pointer items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isMe}
                              onChange={() => toggleTeammate(st.id)}
                            />
                            <span className="font-medium text-slate-800">
                              {st.fullName} {isMe ? '(Bạn)' : ''}
                            </span>
                            <span className="text-slate-400">({st.studentCode})</span>
                          </label>
                          {checked && (
                            <button
                              type="button"
                              onClick={() => setRegForm({ ...regForm, leaderId: st.id })}
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                regForm.leaderId === st.id
                                  ? 'bg-violet-600 text-white'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {regForm.leaderId === st.id ? 'LEADER' : 'Chọn Leader'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Gửi Phiếu đăng ký
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
