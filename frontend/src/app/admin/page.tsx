'use client';

import React, { useEffect, useState } from 'react';
import { BookOpen, History, Plus, ShieldCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useAuth } from '@/context/AuthContext';
import { api, formatDateTime, getApiErrorMessage } from '@/lib/api';
import type { AuditLogItem, Course, ProjectClass, SystemRole, User } from '@/lib/types';

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'users' | 'classes' | 'logs'>('users');
  const [users, setUsers] = useState<User[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<ProjectClass[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  const [newUser, setNewUser] = useState({
    email: '',
    password: 'Password123!',
    fullName: '',
    studentCode: '',
    role: 'STUDENT' as SystemRole,
  });

  const [newCourse, setNewCourse] = useState({ code: '', name: '', semester: '20261' });
  const [newClass, setNewClass] = useState({ name: '', courseId: '', advisorId: '' });
  const [toggleTarget, setToggleTarget] = useState<User | null>(null);
  const [toggling, setToggling] = useState(false);

  const loadAll = async () => {
    try {
      const [uRes, cRes, clRes, lRes] = await Promise.all([
        api.get<User[]>('/users'),
        api.get<Course[]>('/courses'),
        api.get<ProjectClass[]>('/classes'),
        api.get<AuditLogItem[]>('/audit-logs'),
      ]);
      setUsers(uRes.data);
      setCourses(cRes.data);
      setClasses(clRes.data);
      setLogs(lRes.data);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  useEffect(() => {
    if (user?.role === 'ADMIN') loadAll();
  }, [user]);

  if (user && user.role !== 'ADMIN') {
    return (
      <AppShell>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm font-medium text-rose-700">
          Trang này chỉ dành cho Quản trị viên (Admin).
        </div>
      </AppShell>
    );
  }

  const advisors = users.filter((u) => u.role === 'ADVISOR');

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/users', newUser);
      toast.success('Đã tạo tài khoản người dùng mới');
      setNewUser({ email: '', password: 'Password123!', fullName: '', studentCode: '', role: 'STUDENT' });
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const confirmToggleActive = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      await api.patch(`/users/${toggleTarget.id}`, { isActive: !toggleTarget.isActive });
      toast.success('Đã cập nhật trạng thái tài khoản');
      setToggleTarget(null);
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setToggling(false);
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/courses', newCourse);
      toast.success('Đã thêm học phần mới');
      setNewCourse({ code: '', name: '', semester: '20261' });
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/classes', newClass);
      toast.success('Đã tạo lớp đồ án mới');
      setNewClass({ name: '', courseId: '', advisorId: '' });
      loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản trị Hệ thống</h1>
            <p className="text-sm text-slate-500">
              Quản lý tài khoản, học phần, phân bổ GVHD và giám sát nhật ký hệ thống (Audit Log).
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
          <button
            onClick={() => setTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'users' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Người dùng ({users.length})
          </button>
          <button
            onClick={() => setTab('classes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'classes' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            Học phần & Lớp ({classes.length})
          </button>
          <button
            onClick={() => setTab('logs')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold ${
              tab === 'logs' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Audit Log ({logs.length})
          </button>
        </div>

        {tab === 'users' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateUser}
              className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-5"
            >
              <input
                required
                placeholder="Họ và tên"
                value={newUser.fullName}
                onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
              <input
                placeholder="MSSV (nếu là SV)"
                value={newUser.studentCode}
                onChange={(e) => setNewUser({ ...newUser, studentCode: e.target.value })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
              />
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value as SystemRole })}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none"
              >
                <option value="STUDENT">STUDENT</option>
                <option value="ADVISOR">ADVISOR (GVHD)</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm tài khoản
              </button>
            </form>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Họ tên</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">MSSV</th>
                    <th className="px-4 py-3">Vai trò</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3 font-semibold text-slate-900">{u.fullName}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3 text-slate-500">{u.studentCode || '—'}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          {u.role}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            u.isActive ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {u.id !== user?.id && (
                          <button
                            onClick={() => setToggleTarget(u)}
                            className="text-xs font-semibold text-indigo-600 hover:underline"
                          >
                            {u.isActive ? 'Khóa' : 'Mở khóa'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'classes' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">Học phần Đồ án</h3>
              <form onSubmit={handleCreateCourse} className="grid gap-2 sm:grid-cols-3">
                <input
                  required
                  placeholder="Mã (VD: IT4996)"
                  value={newCourse.code}
                  onChange={(e) => setNewCourse({ ...newCourse, code: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  required
                  placeholder="Tên học phần"
                  value={newCourse.name}
                  onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                  className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <button className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white">
                  + Học phần
                </button>
              </form>
              <div className="divide-y divide-slate-100">
                {courses.map((c) => (
                  <div key={c.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <span className="font-bold text-indigo-700">{c.code}</span> — {c.name}
                    </div>
                    <span className="text-slate-400">Kỳ {c.semester}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">Lớp Đồ án & Phân bổ GVHD</h3>
              <form onSubmit={handleCreateClass} className="space-y-2">
                <input
                  required
                  placeholder="Tên lớp đồ án..."
                  value={newClass.name}
                  onChange={(e) => setNewClass({ ...newClass, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    required
                    value={newClass.courseId}
                    onChange={(e) => setNewClass({ ...newClass, courseId: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">Chọn học phần</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} - {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    required
                    value={newClass.advisorId}
                    onChange={(e) => setNewClass({ ...newClass, advisorId: e.target.value })}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="">Chọn GVHD</option>
                    {advisors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="w-full rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white">
                  + Tạo Lớp đồ án
                </button>
              </form>
              <div className="divide-y divide-slate-100">
                {classes.map((cl) => (
                  <div key={cl.id} className="py-2.5 text-xs">
                    <div className="font-bold text-slate-800">{cl.name}</div>
                    <div className="text-slate-500">
                      GVHD: {cl.advisor?.fullName || '—'} • {cl._count?.projects ?? 0} đồ án
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'logs' && (
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người thực hiện</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng</th>
                  <th className="px-5 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-5 py-3 text-slate-500">{formatDateTime(l.createdAt)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {l.actor?.fullName || 'Hệ thống'}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{l.entityType}</td>
                    <td className="px-5 py-3 font-mono text-[10px] text-slate-500">
                      {l.metadata ? JSON.stringify(l.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        title={toggleTarget?.isActive ? 'Xác nhận khóa tài khoản' : 'Xác nhận mở khóa tài khoản'}
        description={
          toggleTarget ? (
            <>
              Bạn có chắc muốn <b>{toggleTarget.isActive ? 'khóa' : 'mở khóa'}</b> tài khoản của{' '}
              <b>{toggleTarget.fullName}</b> ({toggleTarget.email})?
            </>
          ) : null
        }
        confirmLabel={toggleTarget?.isActive ? 'Khóa tài khoản' : 'Mở khóa'}
        variant={toggleTarget?.isActive ? 'danger' : 'primary'}
        loading={toggling}
        onConfirm={confirmToggleActive}
        onCancel={() => setToggleTarget(null)}
      />
    </AppShell>
  );
}
