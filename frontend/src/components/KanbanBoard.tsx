'use client';

import React, { useEffect, useState, useMemo } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDroppable,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import {
  Calendar,
  CheckSquare,
  MessageSquare,
  Paperclip,
  Plus,
  Trash2,
  Upload,
  X,
  Send,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  api,
  BACKEND_URL,
  formatDate,
  formatDateTime,
  formatFileSize,
  getApiErrorMessage,
} from '@/lib/api';
import { getSocket } from '@/lib/socket';
import type { Milestone, Project, Task, TaskPriority, TaskStatus, User } from '@/lib/types';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const COLUMNS: { id: TaskStatus; title: string; badge: string; headerBg: string }[] = [
  { id: 'TODO', title: 'Cần làm (To Do)', badge: 'bg-slate-200 text-slate-700', headerBg: 'border-t-slate-400' },
  { id: 'IN_PROGRESS', title: 'Đang làm (In Progress)', badge: 'bg-blue-100 text-blue-700', headerBg: 'border-t-blue-500' },
  { id: 'REVIEW', title: 'Chờ duyệt (Review)', badge: 'bg-amber-100 text-amber-700', headerBg: 'border-t-amber-500' },
  { id: 'DONE', title: 'Hoàn thành (Done)', badge: 'bg-emerald-100 text-emerald-700', headerBg: 'border-t-emerald-500' },
];

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  HIGH: 'bg-rose-100 text-rose-700',
  MEDIUM: 'bg-amber-100 text-amber-700',
  LOW: 'bg-slate-100 text-slate-600',
};

function TaskCardContent({ task }: { task: Task }) {
  const doneChecks = task.checklists.filter((c) => c.isDone).length;
  const isOverdue =
    task.deadline && task.status !== 'DONE' && new Date(task.deadline).getTime() < Date.now();

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${PRIORITY_STYLE[task.priority]}`}>
          {task.priority}
        </span>
        <span className="text-[10px] text-slate-400">v{task.version}</span>
      </div>
      <h4 className="mt-2 text-sm font-semibold leading-snug text-slate-900">{task.title}</h4>
      {task.labels?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {task.labels.slice(0, 3).map((label) => (
            <span
              key={label}
              className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600"
            >
              #{label}
            </span>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
        <div className="flex items-center gap-2">
          {task.deadline && (
            <span
              className={`inline-flex items-center gap-1 ${isOverdue ? 'font-semibold text-rose-600' : ''}`}
            >
              <Calendar className="h-3 w-3" />
              {formatDate(task.deadline)}
            </span>
          )}
          {task.checklists.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <CheckSquare className="h-3 w-3" />
              {doneChecks}/{task.checklists.length}
            </span>
          )}
          {task.comments.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="h-3 w-3" />
              {task.comments.length}
            </span>
          )}
          {task.attachments.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Paperclip className="h-3 w-3" />
              {task.attachments.length}
            </span>
          )}
        </div>
        {task.assignee && (
          <span
            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white"
            title={task.assignee.fullName}
          >
            {task.assignee.fullName
              .split(' ')
              .slice(-1)[0]?.[0]
              ?.toUpperCase() || 'U'}
          </span>
        )}
      </div>
    </>
  );
}

function DraggableTaskCard({
  task,
  onClick,
  readOnly,
}: {
  task: Task;
  onClick: () => void;
  readOnly: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
    disabled: readOnly,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...(readOnly ? {} : listeners)}
      {...(readOnly ? {} : attributes)}
      onClick={onClick}
      className={`${
        readOnly ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
      } rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:border-indigo-300 hover:shadow`}
    >
      <TaskCardContent task={task} />
    </div>
  );
}

function KanbanColumn({
  col,
  tasks,
  onAddClick,
  onTaskClick,
  readOnly,
}: {
  col: (typeof COLUMNS)[number];
  tasks: Task[];
  onAddClick: (status: TaskStatus) => void;
  onTaskClick: (task: Task) => void;
  readOnly: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: col.id, disabled: readOnly });

  return (
    <div
      ref={setNodeRef}
      className={`flex min-h-[420px] flex-col rounded-2xl border border-t-4 border-slate-200 bg-slate-100/70 p-3 transition ${
        col.headerBg
      } ${!readOnly && isOver ? 'ring-2 ring-indigo-400 bg-indigo-50/40' : ''}`}
    >
      <div className="mb-3 flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">{col.title}</h3>
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${col.badge}`}>
            {tasks.length}
          </span>
        </div>
        {!readOnly && (
          <button
            onClick={() => onAddClick(col.id)}
            className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-indigo-600"
            title="Thêm công việc"
          >
            <Plus className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-2.5">
        {tasks.map((task) => (
          <DraggableTaskCard
            key={task.id}
            task={task}
            onClick={() => onTaskClick(task)}
            readOnly={readOnly}
          />
        ))}
        {tasks.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-400">
            {readOnly ? 'Chưa có công việc nào' : 'Kéo thả thẻ vào cột này'}
          </div>
        )}
      </div>
    </div>
  );
}

export function KanbanBoard({
  project,
  user,
  onProgressChange,
}: {
  project: Project;
  user: User;
  onProgressChange: (pct: number) => void;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [milestones, setMilestones] = useState<Milestone[]>(project.milestones || []);
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createError, setCreateError] = useState('');

  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    status: 'TODO' as TaskStatus,
    priority: 'MEDIUM' as TaskPriority,
    deadline: '',
    assigneeId: '',
    milestoneId: '',
    labelsText: '',
    checklistText: '',
  });

  const [newTaskFile, setNewTaskFile] = useState<File | null>(null);
  const [newChecklistTitle, setNewChecklistTitle] = useState('');
  const [newCommentText, setNewCommentText] = useState('');
  const [deleteTaskTarget, setDeleteTaskTarget] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const memberRole = useMemo(() => {
    if (user.role === 'ADMIN') return 'ADMIN';
    if (project.advisorId === user.id || user.role === 'ADVISOR') return 'ADVISOR';
    return project.members.find((m) => m.userId === user.id)?.role || 'MEMBER';
  }, [project, user]);

  const isReadOnly = memberRole === 'ADVISOR';
  const canDelete =
    !isReadOnly && (memberRole === 'ADMIN' || memberRole === 'LEADER' || memberRole === 'SOLO');

  useEffect(() => {
    api.get<Task[]>(`/projects/${project.id}/tasks`).then((res) => setTasks(res.data));
    api.get<Milestone[]>(`/projects/${project.id}/milestones`).then((res) => setMilestones(res.data));

    const socket = getSocket();
    if (!socket) return;

    socket.emit('JOIN_PROJECT', { projectId: project.id });

    const onCreated = (task: Task) => {
      setTasks((prev) => (prev.some((t) => t.id === task.id) ? prev : [...prev, task]));
    };
    const onUpdated = (task: Task) => {
      setTasks((prev) => prev.map((t) => (t.id === task.id ? task : t)));
      setSelectedTask((prev) => (prev?.id === task.id ? task : prev));
    };
    const onMoved = (payload: { task: Task; progressPercent: number; movedBy: string }) => {
      setTasks((prev) => prev.map((t) => (t.id === payload.task.id ? payload.task : t)));
      setSelectedTask((prev) => (prev?.id === payload.task.id ? payload.task : prev));
      onProgressChange(payload.progressPercent);
    };
    const onDeleted = (payload: { taskId: string; progressPercent: number }) => {
      setTasks((prev) => prev.filter((t) => t.id !== payload.taskId));
      setSelectedTask((prev) => (prev?.id === payload.taskId ? null : prev));
      onProgressChange(payload.progressPercent);
    };

    socket.on('TASK_CREATED', onCreated);
    socket.on('TASK_UPDATED', onUpdated);
    socket.on('TASK_MOVED', onMoved);
    socket.on('TASK_DELETED', onDeleted);

    return () => {
      socket.emit('LEAVE_PROJECT', { projectId: project.id });
      socket.off('TASK_CREATED', onCreated);
      socket.off('TASK_UPDATED', onUpdated);
      socket.off('TASK_MOVED', onMoved);
      socket.off('TASK_DELETED', onDeleted);
    };
  }, [project.id, onProgressChange]);

  const handleDragStart = (event: DragStartEvent) => {
    const task = tasks.find((t) => t.id === event.active.id);
    if (task) setActiveTask(task);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = event;
    if (!over) return;

    const taskId = String(active.id);
    const targetStatus = String(over.id) as TaskStatus;
    if (!COLUMNS.some((c) => c.id === targetStatus)) return;

    const currentTask = tasks.find((t) => t.id === taskId);
    if (!currentTask || currentTask.status === targetStatus) return;

    // Save snapshot for Optimistic UI rollback
    const previousTasks = tasks;
    const position = tasks.filter((t) => t.status === targetStatus).length;

    // Optimistic UI update (UC-12 step 2)
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: targetStatus, position } : t)),
    );

    try {
      const { data } = await api.patch(`/tasks/${taskId}/move`, {
        status: targetStatus,
        position,
        expectedVersion: currentTask.version,
      });
      setTasks((prev) => prev.map((t) => (t.id === taskId ? data.task : t)));
      onProgressChange(data.progressPercent);
      if (targetStatus === 'REVIEW') {
        toast.info('Đã gửi yêu cầu kiểm duyệt tới Trưởng nhóm và GVHD');
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 409) {
        // UC-12 4a-4b rollback with latest state
        const latestTask = err?.response?.data?.latestTask;
        if (latestTask) {
          setTasks((prev) => prev.map((t) => (t.id === taskId ? latestTask : t)));
        } else {
          setTasks(previousTasks);
        }
        toast.error('Dữ liệu vừa được cập nhật bởi người dùng khác');
      } else {
        setTasks(previousTasks);
        toast.error(getApiErrorMessage(err));
      }
    }
  };

  const openCreate = (status: TaskStatus) => {
    setCreateError('');
    setNewTask({
      title: '',
      description: '',
      status,
      priority: 'MEDIUM',
      deadline: '',
      assigneeId: project.members[0]?.userId || '',
      milestoneId: milestones[0]?.id || '',
      labelsText: '',
      checklistText: '',
    });
    setNewTaskFile(null);
    setShowCreateModal(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');

    // UC-11 client validation
    if (!newTask.title.trim()) {
      setCreateError('Tiêu đề công việc không được để trống');
      return;
    }
    if (newTask.deadline && new Date(newTask.deadline).getTime() < Date.now()) {
      setCreateError('Hạn nộp (Deadline) phải lớn hơn thời gian hiện tại');
      return;
    }

    try {
      const { data } = await api.post<Task>(`/projects/${project.id}/tasks`, {
        title: newTask.title.trim(),
        description: newTask.description.trim() || undefined,
        status: newTask.status,
        priority: newTask.priority,
        deadline: newTask.deadline ? new Date(newTask.deadline).toISOString() : undefined,
        assigneeId: newTask.assigneeId || undefined,
        milestoneId: newTask.milestoneId || undefined,
        labels: newTask.labelsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        checklists: newTask.checklistText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      let created = data;
      if (newTaskFile) {
        const fd = new FormData();
        fd.append('file', newTaskFile);
        const attRes = await api.post(`/tasks/${data.id}/attachments`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        created = { ...data, attachments: [...(data.attachments || []), attRes.data] };
      }
      setTasks((prev) => (prev.some((t) => t.id === created.id) ? prev : [...prev, created]));
      setNewTaskFile(null);
      setShowCreateModal(false);
      toast.success('Đã tạo công việc mới và đồng bộ Real-time');
    } catch (err) {
      setCreateError(getApiErrorMessage(err));
    }
  };

  const handleAddChecklist = async () => {
    if (!selectedTask || !newChecklistTitle.trim()) return;
    try {
      const { data } = await api.post<Task>(`/tasks/${selectedTask.id}/checklists`, {
        title: newChecklistTitle.trim(),
      });
      setSelectedTask(data);
      setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      setNewChecklistTitle('');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleToggleChecklist = async (checklistId: string, isDone: boolean) => {
    try {
      const { data } = await api.patch<Task>(`/checklists/${checklistId}`, { isDone: !isDone });
      setSelectedTask(data);
      setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)));
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleAddComment = async () => {
    if (!selectedTask || !newCommentText.trim()) return;
    try {
      const { data } = await api.post<Task>(`/tasks/${selectedTask.id}/comments`, {
        content: newCommentText.trim(),
      });
      setSelectedTask(data);
      setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      setNewCommentText('');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleUploadAttachment = async (file?: File) => {
    if (!selectedTask || !file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const { data } = await api.post<Task>(`/tasks/${selectedTask.id}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSelectedTask(data);
      setTasks((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      toast.success('Đã đính kèm tài liệu');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteTask = async () => {
    if (!deleteTaskTarget) return;
    setDeletingTask(true);
    try {
      const { data } = await api.delete(`/tasks/${deleteTaskTarget.id}`);
      setTasks((prev) => prev.filter((t) => t.id !== deleteTaskTarget.id));
      setSelectedTask(null);
      setDeleteTaskTarget(null);
      onProgressChange(data.progressPercent);
      toast.success('Đã xóa công việc');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeletingTask(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500">
          Vai trò của bạn trong đồ án:{' '}
          <span className="font-bold text-indigo-700">{memberRole}</span>
          {isReadOnly && (
            <span className="ml-2 rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-600">
              Chế độ chỉ xem (Chỉ sinh viên được thêm, sửa, kéo-thả và xóa công việc)
            </span>
          )}
          {memberRole === 'MEMBER' && (
            <span className="ml-2 text-amber-600">
              • Thành viên chỉ được kéo tới Review (Trưởng nhóm duyệt sang Done)
            </span>
          )}
        </div>
        {!isReadOnly && (
          <button
            onClick={() => openCreate('TODO')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Thêm công việc
          </button>
        )}
      </div>

      <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.id}
              col={col}
              tasks={tasks.filter((t) => t.status === col.id)}
              onAddClick={openCreate}
              onTaskClick={setSelectedTask}
              readOnly={isReadOnly}
            />
          ))}
        </div>
        <DragOverlay>
          {activeTask ? (
            <div className="w-72 rotate-2 rounded-xl border-2 border-indigo-400 bg-white p-3.5 shadow-2xl">
              <TaskCardContent task={activeTask} />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Create Task Modal (UC-11) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Tạo & Phân công Task</h2>
              <button onClick={() => setShowCreateModal(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            {createError && (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateTask} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tiêu đề Task *</label>
                <input
                  value={newTask.title}
                  onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder="Ví dụ: Xây dựng API Upload báo cáo tuần"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Mô tả chi tiết</label>
                <textarea
                  rows={4}
                  value={newTask.description}
                  onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Độ ưu tiên</label>
                  <select
                    value={newTask.priority}
                    onChange={(e) => setNewTask({ ...newTask, priority: e.target.value as TaskPriority })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="HIGH">HIGH (Trọng số 3)</option>
                    <option value="MEDIUM">MEDIUM (Trọng số 2)</option>
                    <option value="LOW">LOW (Trọng số 1)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hạn nộp (Deadline)</label>
                  <input
                    type="datetime-local"
                    value={newTask.deadline}
                    onChange={(e) => setNewTask({ ...newTask, deadline: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Người thực hiện</label>
                  <select
                    value={newTask.assigneeId}
                    onChange={(e) => setNewTask({ ...newTask, assigneeId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">Chưa gán</option>
                    {project.members.map((m) => (
                      <option key={m.userId} value={m.userId}>
                        {m.user.fullName} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Cột mốc (Milestone)</label>
                  <select
                    value={newTask.milestoneId}
                    onChange={(e) => setNewTask({ ...newTask, milestoneId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">Không gắn</option>
                    {milestones.map((ms) => (
                      <option key={ms.id} value={ms.id}>
                        {ms.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Nhãn (cách nhau dấu phẩy)</label>
                <input
                  value={newTask.labelsText}
                  onChange={(e) => setNewTask({ ...newTask, labelsText: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  placeholder="backend, socket, api"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Checklist phụ (mỗi dòng 1 mục)</label>
                <textarea
                  rows={3}
                  value={newTask.checklistText}
                  onChange={(e) => setNewTask({ ...newTask, checklistText: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder={'Thiết kế DTO\nViết Unit test'}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Tệp đính kèm (tùy chọn, tối đa 50MB)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center transition hover:border-indigo-400 hover:bg-indigo-50/30">
                  <Upload className="h-5 w-5 text-indigo-600" />
                  <span className="mt-1 text-xs font-medium text-slate-700">
                    {newTaskFile
                      ? `${newTaskFile.name} (${formatFileSize(newTaskFile.size)})`
                      : 'Nhấn để chọn tệp đính kèm (.pdf, .docx, .xlsx, .pptx, .zip, .png...)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                    className="hidden"
                    onChange={(e) => setNewTaskFile(e.target.files?.[0] || null)}
                  />
                </label>
                {newTaskFile && (
                  <button
                    type="button"
                    onClick={() => setNewTaskFile(null)}
                    className="mt-1 text-xs font-medium text-rose-600 hover:underline"
                  >
                    Gỡ tệp đã chọn
                  </button>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Lưu Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Task Detail Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${PRIORITY_STYLE[selectedTask.priority]}`}>
                    {selectedTask.priority}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                    {selectedTask.status}
                  </span>
                  <span className="text-[11px] text-slate-400">Version: v{selectedTask.version}</span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900">{selectedTask.title}</h2>
                {selectedTask.description && (
                  <p className="mt-1 text-sm text-slate-600">{selectedTask.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1">
                {canDelete && (
                  <button
                    onClick={() => setDeleteTaskTarget(selectedTask)}
                    className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"
                    title="Xóa Task"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  onClick={() => setSelectedTask(null)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3 text-xs sm:grid-cols-3">
              <div>
                <span className="text-slate-400">Người thực hiện:</span>
                <div className="font-semibold text-slate-800">
                  {selectedTask.assignee?.fullName || 'Chưa phân công'}
                </div>
              </div>
              <div>
                <span className="text-slate-400">Hạn nộp:</span>
                <div className="font-semibold text-slate-800">{formatDateTime(selectedTask.deadline)}</div>
              </div>
              <div>
                <span className="text-slate-400">Cột mốc:</span>
                <div className="font-semibold text-slate-800">
                  {selectedTask.milestone?.title || 'Không gắn'}
                </div>
              </div>
            </div>

            {/* Checklists */}
            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Checklist ({selectedTask.checklists.filter((c) => c.isDone).length}/
                {selectedTask.checklists.length})
              </h3>
              <div className="mt-2 space-y-1.5">
                {selectedTask.checklists.map((c) => (
                  <label
                    key={c.id}
                    className={`flex items-center gap-2 rounded-lg border border-slate-100 px-3 py-2 text-xs ${
                      isReadOnly ? '' : 'cursor-pointer hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={c.isDone}
                      disabled={isReadOnly}
                      onChange={() => !isReadOnly && handleToggleChecklist(c.id, c.isDone)}
                    />
                    <span className={c.isDone ? 'text-slate-400 line-through' : 'text-slate-800'}>
                      {c.title}
                    </span>
                  </label>
                ))}
              </div>
              {!isReadOnly && (
                <div className="mt-2 flex gap-2">
                  <input
                    value={newChecklistTitle}
                    onChange={(e) => setNewChecklistTitle(e.target.value)}
                    placeholder="Thêm đầu việc nhỏ..."
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                  />
                  <button
                    onClick={handleAddChecklist}
                    className="rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
                  >
                    Thêm
                  </button>
                </div>
              )}
            </div>

            {/* Attachments */}
            <div className="mt-5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Tài liệu đính kèm ({selectedTask.attachments.length})
                </h3>
                {!isReadOnly && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50">
                    <Upload className="h-3 w-3" />
                    Tải file đính kèm
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.png,.jpg,.jpeg,.txt"
                      className="hidden"
                      onChange={(e) => handleUploadAttachment(e.target.files?.[0])}
                    />
                  </label>
                )}
              </div>
              {selectedTask.attachments.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {selectedTask.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`${BACKEND_URL}${att.fileUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs hover:bg-indigo-50/40"
                    >
                      <span className="truncate font-medium text-indigo-700">{att.fileName}</span>
                      <span className="shrink-0 text-slate-400">{formatFileSize(att.fileSize)}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Comments */}
            <div className="mt-5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Bình luận ({selectedTask.comments.length})
              </h3>
              <div className="mt-2 max-h-48 space-y-2 overflow-y-auto">
                {selectedTask.comments.map((cm) => (
                  <div key={cm.id} className="rounded-xl bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">{cm.author.fullName}</span>
                      <span className="text-[10px] text-slate-400">{formatDateTime(cm.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-slate-600">{cm.content}</p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  value={newCommentText}
                  onChange={(e) => setNewCommentText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                  placeholder="Viết bình luận trao đổi..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                />
                <button
                  onClick={handleAddComment}
                  className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Send className="h-3.5 w-3.5" />
                  Gửi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTaskTarget)}
        title="Xác nhận xóa công việc"
        description={
          deleteTaskTarget ? (
            <>
              Bạn có chắc muốn xóa thẻ công việc <b>{deleteTaskTarget.title}</b> cùng toàn bộ
              checklist và bình luận liên quan?
            </>
          ) : null
        }
        confirmLabel="Xóa công việc"
        variant="danger"
        loading={deletingTask}
        onConfirm={handleDeleteTask}
        onCancel={() => setDeleteTaskTarget(null)}
      />
    </div>
  );
}
