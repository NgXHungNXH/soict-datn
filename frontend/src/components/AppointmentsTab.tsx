'use client';

import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, formatDateTime, getApiErrorMessage } from '@/lib/api';
import type {
  Appointment,
  AppointmentMode,
  AppointmentStatus,
  Project,
  ProjectClass,
  User,
} from '@/lib/types';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const STATUS_META: Record<AppointmentStatus, { label: string; cls: string }> = {
  PENDING: { label: 'Chờ xác nhận', cls: 'bg-amber-100 text-amber-700' },
  CONFIRMED: { label: 'Đã xác nhận', cls: 'bg-emerald-100 text-emerald-700' },
  RESCHEDULE_REQUESTED: { label: 'Chờ GVHD duyệt đổi lịch', cls: 'bg-rose-100 text-rose-700' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-slate-200 text-slate-600' },
  COMPLETED: { label: 'Hoàn thành', cls: 'bg-indigo-100 text-indigo-700' },
};

export function AppointmentsPanel({
  user,
  project,
  projects,
  classes,
}: {
  user: User;
  project?: Project;
  projects?: Project[];
  classes?: ProjectClass[];
}) {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [detailAppt, setDetailAppt] = useState<Appointment | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editTarget, setEditTarget] = useState<Appointment | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    startTime: '',
    mode: 'ONLINE' as AppointmentMode,
    locationOrLink: '',
    notes: '',
  });
  const [scope, setScope] = useState<'PROJECT' | 'CLASS'>('PROJECT');
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [proposedTime, setProposedTime] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: React.ReactNode;
    confirmLabel: string;
    variant: 'danger' | 'primary';
    action: () => Promise<void>;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [form, setForm] = useState({
    projectId: project?.id || '',
    classId: project?.classId || '',
    title: '',
    startTime: '',
    mode: 'ONLINE' as AppointmentMode,
    locationOrLink: '',
    notes: '',
  });

  const canCreate = user.role === 'ADMIN' || user.role === 'ADVISOR';

  const load = async () => {
    const { data } = await api.get<Appointment[]>('/appointments', {
      params: project ? { projectId: project.id } : undefined,
    });
    setAppointments(data);
  };

  useEffect(() => {
    load().catch(() => {});
  }, [project?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = {
        title: form.title,
        startTime: new Date(form.startTime).toISOString(),
        mode: form.mode,
        locationOrLink: form.locationOrLink,
        notes: form.notes || undefined,
      };
      if (scope === 'CLASS') {
        payload.classId = project?.classId || form.classId;
      } else {
        payload.projectId = project?.id || form.projectId;
      }

      await api.post('/appointments', payload);
      toast.success(
        scope === 'CLASS'
          ? 'Đã đặt lịch hẹn chung cho toàn bộ lớp và gửi thông báo tới sinh viên!'
          : 'Đã tạo lịch hẹn riêng cho đồ án và gửi thông báo tới thành viên!',
      );
      setShowCreate(false);
      setForm({
        projectId: project?.id || '',
        classId: project?.classId || '',
        title: '',
        startTime: '',
        mode: 'ONLINE',
        locationOrLink: '',
        notes: '',
      });
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleConfirm = (id: string) => {
    const appt = appointments.find((a) => a.id === id);
    setConfirmState({
      title: 'Xác nhận tham gia lịch hẹn',
      description: (
        <>
          Xác nhận tham gia buổi hẹn <b>{appt?.title}</b> lúc {formatDateTime(appt?.startTime)}?
        </>
      ),
      confirmLabel: 'Xác nhận tham gia',
      variant: 'primary',
      action: async () => {
        try {
          await api.patch(`/appointments/${id}/confirm`);
          toast.success('Đã xác nhận tham gia lịch hẹn!');
          load();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    });
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    try {
      await api.patch(`/appointments/${rescheduleTarget.id}/reschedule`, {
        proposedTime: new Date(proposedTime).toISOString(),
        rescheduleReason,
      });
      toast.success('Đã gửi đề xuất đổi lịch tới GVHD');
      setRescheduleTarget(null);
      setProposedTime('');
      setRescheduleReason('');
      load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRespond = (id: string, approve: boolean) => {
    const appt = appointments.find((a) => a.id === id);
    setConfirmState({
      title: approve ? 'Xác nhận đồng ý đổi lịch' : 'Xác nhận từ chối đổi lịch',
      description: approve ? (
        <>
          Đồng ý dời lịch hẹn <b>{appt?.title}</b> sang{' '}
          <b>{formatDateTime(appt?.proposedTime)}</b>?
        </>
      ) : (
        <>
          Từ chối đề xuất đổi lịch cho buổi hẹn <b>{appt?.title}</b>?
        </>
      ),
      confirmLabel: approve ? 'Đồng ý đổi lịch' : 'Từ chối',
      variant: approve ? 'primary' : 'danger',
      action: async () => {
        try {
          await api.patch(`/appointments/${id}/respond-reschedule`, { approve });
          toast.success(approve ? 'Đã đồng ý đổi lịch' : 'Đã từ chối đề xuất đổi lịch');
          load();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    });
  };

  const toLocalDateTimeInput = (iso?: string | null) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openEditModal = (appt: Appointment) => {
    setEditTarget(appt);
    setEditForm({
      title: appt.title,
      startTime: toLocalDateTimeInput(appt.startTime),
      mode: appt.mode,
      locationOrLink: appt.locationOrLink,
      notes: appt.notes || '',
    });
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const target = editTarget;
    setConfirmState({
      title: 'Xác nhận chỉnh sửa lịch hẹn',
      description: (
        <>
          Lưu các thay đổi cho buổi hẹn <b>{editForm.title}</b> và gửi thông báo cập nhật tới sinh
          viên?
        </>
      ),
      confirmLabel: 'Lưu thay đổi',
      variant: 'primary',
      action: async () => {
        try {
          await api.patch(`/appointments/${target.id}`, {
            title: editForm.title,
            startTime: new Date(editForm.startTime).toISOString(),
            mode: editForm.mode,
            locationOrLink: editForm.locationOrLink,
            notes: editForm.notes,
          });
          toast.success('Đã cập nhật lịch hẹn thành công!');
          setEditTarget(null);
          load();
        } catch (err) {
          toast.error(getApiErrorMessage(err));
        }
      },
    });
  };

  const handleDeleteAppointment = (appt: Appointment) => {
    setConfirmState({
      title: 'Xác nhận xóa lịch hẹn',
      description: (
        <>
          Bạn có chắc muốn xóa buổi hẹn <b>{appt.title}</b> lúc {formatDateTime(appt.startTime)}?
          Sinh viên sẽ nhận được thông báo hủy lịch.
        </>
      ),
      confirmLabel: 'Xóa lịch hẹn',
      variant: 'danger',
      action: async () => {
        try {
          await api.delete(`/appointments/${appt.id}`);
          toast.success('Đã xóa lịch hẹn');
          load();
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

  const canRespondAsStudent = (appt: Appointment) => {
    if (canCreate) return false;
    if (!appt.project) return false; // class-wide appointment is already confirmed
    const member = appt.project.members?.find((m) => m.userId === user.id);
    if (!member) return true;
    return member.role === 'SOLO' || member.role === 'LEADER';
  };

  return (
    <div className="space-y-4">
      {canCreate && (
        <div className="flex justify-end">
          <button
            onClick={() => {
              setScope('PROJECT');
              setForm((prev) => ({
                ...prev,
                projectId: project?.id || projects?.[0]?.id || '',
                classId: project?.classId || classes?.[0]?.id || '',
              }));
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            Đặt lịch hẹn mới
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3">Tiêu đề &amp; Ghi chú</th>
                {!project && <th className="px-4 py-3">Đồ án</th>}
                <th className="px-4 py-3">Thời gian</th>
                <th className="px-4 py-3">Hình thức &amp; Địa điểm / Link</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-5 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {appointments.length === 0 ? (
                <tr>
                  <td colSpan={project ? 6 : 7} className="px-6 py-12 text-center">
                    <Calendar className="mx-auto h-9 w-9 text-slate-300" />
                    <p className="mt-2 text-sm text-slate-500">
                      Chưa có lịch hẹn nào được thiết lập.
                    </p>
                  </td>
                </tr>
              ) : (
                appointments.map((appt, index) => {
                  const meta = STATUS_META[appt.status];
                  return (
                    <tr
                      key={appt.id}
                      onClick={() => setDetailAppt(appt)}
                      className="cursor-pointer transition hover:bg-[#FDF2F4]/40"
                    >
                      <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                        {index + 1}
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="mb-1">
                          {appt.project ? (
                            <span className="inline-flex rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                              Riêng đồ án
                            </span>
                          ) : (
                            <span className="inline-flex rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">
                              Chung cả lớp
                              {appt.projectClass
                                ? `: ${appt.projectClass.code || appt.projectClass.name}`
                                : ''}
                            </span>
                          )}
                        </div>
                        <div className="font-bold text-slate-900">{appt.title}</div>
                        {appt.notes && (
                          <div className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                            {appt.notes}
                          </div>
                        )}
                      </td>
                      {!project && (
                        <td className="max-w-[200px] px-4 py-3.5 font-medium text-indigo-700">
                          {appt.project?.title ||
                            (appt.projectClass
                              ? `Cả lớp ${appt.projectClass.code || appt.projectClass.name}`
                              : 'Lịch hẹn lớp')}
                        </td>
                      )}
                      <td className="px-4 py-3.5 text-slate-700">
                        <div className="inline-flex items-center gap-1.5 font-medium">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {formatDateTime(appt.startTime)}
                        </div>
                        {appt.status === 'RESCHEDULE_REQUESTED' && (
                          <div className="mt-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">
                            <div className="font-bold">
                              Đề xuất mới: {formatDateTime(appt.proposedTime)}
                            </div>
                            {appt.rescheduleReason && (
                              <div className="mt-0.5">Lý do: {appt.rescheduleReason}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="max-w-[240px] px-4 py-3.5">
                        <div className="mb-1">
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {appt.mode === 'ONLINE' ? (
                              <Video className="h-3 w-3 text-indigo-600" />
                            ) : (
                              <MapPin className="h-3 w-3 text-rose-600" />
                            )}
                            {appt.mode}
                          </span>
                        </div>
                        {appt.locationOrLink.startsWith('http') ? (
                          <a
                            href={appt.locationOrLink}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="block truncate text-[11px] text-indigo-600 underline"
                          >
                            {appt.locationOrLink}
                          </a>
                        ) : (
                          <span className="text-[11px] text-slate-600">{appt.locationOrLink}</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${meta.cls}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td
                        className="px-5 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {canRespondAsStudent(appt) && appt.status === 'PENDING' && (
                            <>
                              <button
                                onClick={() => setRescheduleTarget(appt)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Đổi lịch
                              </button>
                              <button
                                onClick={() => handleConfirm(appt.id)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                <Check className="h-3 w-3" />
                                Xác nhận
                              </button>
                            </>
                          )}

                          {canCreate && appt.status === 'RESCHEDULE_REQUESTED' && (
                            <>
                              <button
                                onClick={() => handleRespond(appt.id, false)}
                                className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                              >
                                Từ chối
                              </button>
                              <button
                                onClick={() => handleRespond(appt.id, true)}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                              >
                                Đồng ý
                              </button>
                            </>
                          )}

                          {canCreate && (
                            <>
                              <button
                                onClick={() => openEditModal(appt)}
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#C02135]"
                                title="Chỉnh sửa lịch hẹn"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteAppointment(appt)}
                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                title="Xóa lịch hẹn"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}

                          {!canCreate && !(canRespondAsStudent(appt) && appt.status === 'PENDING') && (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Appointment Detail Modal (Zoom View) */}
      {detailAppt && (
        <div
          onClick={() => setDetailAppt(null)}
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
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_META[detailAppt.status].cls}`}
                  >
                    {STATUS_META[detailAppt.status].label}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                    {detailAppt.mode === 'ONLINE' ? (
                      <Video className="h-3.5 w-3.5 text-[#C02135]" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 text-rose-600" />
                    )}
                    {detailAppt.mode}
                  </span>
                </div>
                <h2 className="mt-2.5 text-xl font-bold text-slate-900">{detailAppt.title}</h2>
                {detailAppt.project?.title && (
                  <div className="mt-1 text-xs font-semibold text-[#A11B2C]">
                    Đồ án: {detailAppt.project.title}
                  </div>
                )}
              </div>
              <button
                onClick={() => setDetailAppt(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-slate-400">Thời gian hẹn</div>
                  <div className="mt-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Clock className="h-4 w-4 text-[#C02135]" />
                    {formatDateTime(detailAppt.startTime)}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="text-[11px] font-bold uppercase text-slate-400">
                    {detailAppt.mode === 'ONLINE' ? 'Link Meeting' : 'Địa điểm phòng họp'}
                  </div>
                  <div className="mt-1 text-sm font-semibold">
                    {detailAppt.locationOrLink.startsWith('http') ? (
                      <a
                        href={detailAppt.locationOrLink}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-[#A11B2C] underline"
                      >
                        {detailAppt.locationOrLink}
                      </a>
                    ) : (
                      <span className="text-slate-800">{detailAppt.locationOrLink}</span>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Nội dung / Ghi chú buổi hẹn
                </div>
                <div className="min-h-[90px] whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800">
                  {detailAppt.notes || 'Không có ghi chú thêm.'}
                </div>
              </div>

              {detailAppt.status === 'RESCHEDULE_REQUESTED' && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                  <div className="font-bold">
                    Đề xuất khung giờ mới: {formatDateTime(detailAppt.proposedTime)}
                  </div>
                  {detailAppt.rescheduleReason && (
                    <div className="mt-1">
                      <b>Lý do:</b> {detailAppt.rescheduleReason}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setDetailAppt(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Đóng
              </button>
              {canRespondAsStudent(detailAppt) && detailAppt.status === 'PENDING' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailAppt;
                      setDetailAppt(null);
                      setRescheduleTarget(target);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Đề xuất đổi lịch
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailAppt.id;
                      setDetailAppt(null);
                      handleConfirm(id);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Xác nhận tham gia
                  </button>
                </>
              )}
              {canCreate && detailAppt.status === 'RESCHEDULE_REQUESTED' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailAppt.id;
                      setDetailAppt(null);
                      handleRespond(id, false);
                    }}
                    className="rounded-xl border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Từ chối
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const id = detailAppt.id;
                      setDetailAppt(null);
                      handleRespond(id, true);
                    }}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Đồng ý đổi lịch
                  </button>
                </>
              )}
              {canCreate && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailAppt;
                      setDetailAppt(null);
                      openEditModal(target);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Chỉnh sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailAppt;
                      setDetailAppt(null);
                      handleDeleteAppointment(target);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa lịch
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Appointment Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Chỉnh sửa lịch hẹn</h2>
              <button
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Tiêu đề buổi hẹn *
                </label>
                <input
                  required
                  value={editForm.title}
                  onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Thời gian *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={editForm.startTime}
                    onChange={(e) => setEditForm({ ...editForm, startTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hình thức</label>
                  <select
                    value={editForm.mode}
                    onChange={(e) =>
                      setEditForm({ ...editForm, mode: e.target.value as AppointmentMode })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                  >
                    <option value="ONLINE">ONLINE</option>
                    <option value="OFFLINE">OFFLINE</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {editForm.mode === 'ONLINE' ? 'Link Meeting' : 'Địa điểm phòng họp'} *
                </label>
                <input
                  required
                  value={editForm.locationOrLink}
                  onChange={(e) => setEditForm({ ...editForm, locationOrLink: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Ghi chú nội dung
                </label>
                <textarea
                  rows={4}
                  value={editForm.notes}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#C02135]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#C02135] px-5 py-2 text-xs font-semibold text-white hover:bg-[#A11B2C]"
                >
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Appointment Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Đặt lịch hẹn tư vấn</h2>
              <button onClick={() => setShowCreate(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              {/* Target Scope: Specific Project vs Whole Class */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Phạm vi lịch hẹn *
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setScope('PROJECT')}
                    className={`rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                      scope === 'PROJECT'
                        ? 'border-violet-600 bg-violet-50 text-violet-800'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {project ? `Riêng đồ án: ${project.title}` : 'Riêng từng đồ án'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('CLASS')}
                    className={`rounded-xl border-2 px-3 py-2.5 text-xs font-bold transition ${
                      scope === 'CLASS'
                        ? 'border-[#C02135] bg-[#FDF2F4] text-[#8C1524]'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {project
                      ? `Chung cả lớp: ${project.projectClass.code || project.projectClass.name}`
                      : 'Chung cho cả lớp'}
                  </button>
                </div>
              </div>

              {!project && scope === 'PROJECT' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Chọn Đồ án *</label>
                  <select
                    required
                    value={form.projectId}
                    onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Chọn đồ án --</option>
                    {projects?.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.type === 'GROUP' ? 'Nhóm' : 'Cá nhân'}] {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!project && scope === 'CLASS' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Chọn Lớp *</label>
                  <select
                    required
                    value={form.classId}
                    onChange={(e) => setForm({ ...form, classId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="">-- Chọn lớp --</option>
                    {classes?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code || c.course?.code} — {c.name} (Kỳ {c.semester || '2026.1'})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tiêu đề buổi hẹn</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder="Ví dụ: Họp review Sprint 2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Thời gian</label>
                  <input
                    type="datetime-local"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hình thức</label>
                  <select
                    value={form.mode}
                    onChange={(e) => setForm({ ...form, mode: e.target.value as AppointmentMode })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="ONLINE">ONLINE</option>
                    <option value="OFFLINE">OFFLINE</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {form.mode === 'ONLINE' ? 'Link Meeting' : 'Địa điểm phòng họp'}
                </label>
                <input
                  required
                  value={form.locationOrLink}
                  onChange={(e) => setForm({ ...form, locationOrLink: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder={form.mode === 'ONLINE' ? 'https://meet.google.com/...' : 'Phòng B1-405'}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Ghi chú nội dung</label>
                <textarea
                  rows={4}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Gửi lời mời lịch hẹn
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Đề xuất đổi lịch hẹn</h2>
              <button
                onClick={() => setRescheduleTarget(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleRescheduleSubmit} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Khung giờ mới đề xuất
                </label>
                <input
                  type="datetime-local"
                  required
                  value={proposedTime}
                  onChange={(e) => setProposedTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Lý do bận</label>
                <textarea
                  rows={4}
                  required
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Nhập lý do xin đổi lịch hẹn..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Gửi đề xuất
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
    </div>
  );
}
