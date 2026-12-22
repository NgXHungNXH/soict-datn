'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, FolderKanban, Plus, Search, User as UserIcon, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/context/AuthContext';
import { api, getApiErrorMessage, getCategoryMeta, PROJECT_CATEGORY_OPTIONS } from '@/lib/api';
import type { Project, ProjectCategory, ProjectClass, ProjectType, User } from '@/lib/types';

export default function ProjectsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [classes, setClasses] = useState<ProjectClass[]>([]);
  const [students, setStudents] = useState<User[]>([]);
  const [activeTab, setActiveTab] = useState<'ALL' | ProjectType>('ALL');
  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'' | ProjectCategory>('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const [newProject, setNewProject] = useState({
    title: '',
    description: '',
    type: 'GROUP' as ProjectType,
    category: 'DATN' as ProjectCategory,
    classId: '',
    memberIds: [] as string[],
    leaderId: '',
  });

  const canCreate = user?.role === 'ADMIN' || user?.role === 'ADVISOR';

  const loadData = useCallback(async () => {
    try {
      const [projRes, classRes] = await Promise.all([
        api.get<Project[]>('/projects', {
          params: {
            classId: selectedClassId || undefined,
            category: selectedCategory || undefined,
            search: search || undefined,
          },
        }),
        api.get<ProjectClass[]>('/classes'),
      ]);
      setProjects(projRes.data);
      setClasses(classRes.data);
      if (canCreate) {
        const stuRes = await api.get<User[]>('/users', { params: { role: 'STUDENT' } });
        setStudents(stuRes.data);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  }, [selectedClassId, selectedCategory, search, canCreate]);

  useEffect(() => {
    if (user) loadData();
  }, [user, loadData]);

  const semesters = Array.from(
    new Set(
      [
        ...classes.map((c) => c.semester || c.course?.semester),
        ...projects.map((p) => p.projectClass?.semester || p.projectClass?.course?.semester),
      ].filter((s): s is string => Boolean(s)),
    ),
  ).sort((a, b) => b.localeCompare(a));

  const visibleClasses = selectedSemester
    ? classes.filter((c) => (c.semester || c.course?.semester) === selectedSemester)
    : classes;

  const semesterFilteredProjects = selectedSemester
    ? projects.filter(
        (p) => (p.projectClass?.semester || p.projectClass?.course?.semester) === selectedSemester,
      )
    : projects;

  const displayedProjects =
    canCreate && activeTab !== 'ALL'
      ? semesterFilteredProjects.filter((p) => p.type === activeTab)
      : semesterFilteredProjects;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProject.classId) {
      toast.error('Vui lòng chọn lớp đồ án');
      return;
    }
    try {
      const members =
        newProject.type === 'INDIVIDUAL'
          ? newProject.memberIds.slice(0, 1).map((userId) => ({ userId, role: 'SOLO' }))
          : newProject.memberIds.map((userId) => ({
              userId,
              role: userId === newProject.leaderId ? 'LEADER' : 'MEMBER',
            }));

      await api.post('/projects', {
        title: newProject.title,
        description: newProject.description,
        type: newProject.type,
        category: newProject.category,
        classId: newProject.classId,
        members,
      });
      toast.success('Đã tạo đồ án mới thành công');
      setShowCreate(false);
      setActiveTab(newProject.type);
      setNewProject({
        title: '',
        description: '',
        type: 'GROUP',
        category: 'DATN',
        classId: '',
        memberIds: [],
        leaderId: '',
      });
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const toggleStudent = (id: string) => {
    setNewProject((prev) => {
      if (prev.type === 'INDIVIDUAL') {
        return { ...prev, memberIds: [id], leaderId: id };
      }
      const exists = prev.memberIds.includes(id);
      const next = exists ? prev.memberIds.filter((x) => x !== id) : [...prev.memberIds, id];
      return {
        ...prev,
        memberIds: next,
        leaderId: exists && prev.leaderId === id ? next[0] || '' : prev.leaderId || next[0] || '',
      };
    });
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Quản lý Đồ án</h1>
          </div>
          {canCreate && (
            <button
              onClick={() => {
                setNewProject((prev) => ({
                  ...prev,
                  classId: classes[0]?.id || '',
                  type: activeTab === 'ALL' ? 'GROUP' : activeTab,
                }));
                setShowCreate(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Tạo Đồ án mới
            </button>
          )}
        </div>

        {/* Filter Bar + Tab View */}
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
          {canCreate ? (
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
              <button
                onClick={() => setActiveTab('ALL')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTab === 'ALL'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FolderKanban className="h-4 w-4" />
                Tất cả ({semesterFilteredProjects.length})
              </button>
              <button
                onClick={() => setActiveTab('INDIVIDUAL')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTab === 'INDIVIDUAL'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserIcon className="h-4 w-4" />
                Cá nhân ({semesterFilteredProjects.filter((p) => p.type === 'INDIVIDUAL').length})
              </button>
              <button
                onClick={() => setActiveTab('GROUP')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  activeTab === 'GROUP'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-4 w-4" />
                Nhóm ({semesterFilteredProjects.filter((p) => p.type === 'GROUP').length})
              </button>
            </div>
          ) : (
            <div className="text-sm font-semibold text-slate-700">
              Tổng cộng: {displayedProjects.length} đồ án
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <select
              value={selectedSemester}
              onChange={(e) => {
                const nextSem = e.target.value;
                setSelectedSemester(nextSem);
                if (
                  nextSem &&
                  selectedClassId &&
                  !classes.some(
                    (c) =>
                      c.id === selectedClassId &&
                      (c.semester || c.course?.semester) === nextSem,
                  )
                ) {
                  setSelectedClassId('');
                }
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
            >
              <option value="">Tất cả Kỳ</option>
              {semesters.map((sem) => (
                <option key={sem} value={sem}>
                  Kỳ {sem}
                </option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as '' | ProjectCategory)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
            >
              <option value="">Tất cả Thể loại</option>
              {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-indigo-500"
            >
              <option value="">Tất cả Lớp đồ án</option>
              {visibleClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code || c.course.code} — {c.name}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm tên đề tài..."
                className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 sm:w-56"
              />
            </div>
          </div>
        </div>

        {/* Projects Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
            <div className="text-sm font-bold text-slate-900">
              Danh sách Đồ án ({displayedProjects.length} đồ án)
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="w-12 px-4 py-3 text-center">STT</th>
                  <th className="px-4 py-3">Tên đề tài</th>
                  <th className="px-4 py-3">Hình thức</th>
                  <th className="px-4 py-3">Thể loại</th>
                  <th className="px-4 py-3">Mã lớp / Lớp</th>
                  <th className="px-4 py-3">Thành viên</th>
                  <th className="w-40 px-4 py-3">Tiến độ</th>
                  <th className="px-4 py-3">Task / Báo cáo</th>
                  <th className="px-5 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayedProjects.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center">
                      <FolderKanban className="mx-auto h-9 w-9 text-slate-300" />
                      <p className="mt-2 text-sm text-slate-500">
                        Không tìm thấy đồ án nào phù hợp.
                      </p>
                    </td>
                  </tr>
                ) : (
                  displayedProjects.map((p, index) => (
                    <tr
                      key={p.id}
                      onClick={() => router.push(`/projects/${p.id}`)}
                      className="cursor-pointer transition hover:bg-indigo-50/40"
                    >
                      <td className="px-4 py-3.5 text-center font-mono font-semibold text-slate-500">
                        {index + 1}
                      </td>
                      <td className="max-w-xs px-4 py-3.5">
                        <div className="font-bold text-slate-900">{p.title}</div>
                        {p.description && (
                          <div className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                            {p.description}
                          </div>
                        )}
                      </td>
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
                      <td className="px-4 py-3.5">
                        <div className="font-mono font-semibold text-indigo-700">
                          {p.projectClass.code || p.projectClass.course.code}
                        </div>
                        <div className="text-[11px] text-slate-500">{p.projectClass.name}</div>
                      </td>
                      <td className="max-w-[200px] px-4 py-3.5 text-slate-700">
                        <div className="font-medium">
                          {p.members.map((m) => m.user.fullName).join(', ') || '—'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.members.length} thành viên
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="mb-1 flex items-center justify-between text-[11px]">
                          <span className="font-bold text-indigo-600">{p.progressPercent}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-indigo-600"
                            style={{ width: `${Math.min(100, p.progressPercent)}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[11px] text-slate-500">
                        {p._count?.tasks ?? 0} task • {p._count?.weeklyReports ?? 0} báo cáo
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
      </div>

      {/* Create Project Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Tạo Đồ án mới</h2>
              <button onClick={() => setShowCreate(false)} className="rounded-lg p-1 hover:bg-slate-100">
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Hình thức</label>
                  <select
                    value={newProject.type}
                    onChange={(e) =>
                      setNewProject({
                        ...newProject,
                        type: e.target.value as ProjectType,
                        memberIds: [],
                        leaderId: '',
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    <option value="GROUP">Nhóm</option>
                    <option value="INDIVIDUAL">Cá nhân</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Thể loại</label>
                  <select
                    value={newProject.category}
                    onChange={(e) =>
                      setNewProject({
                        ...newProject,
                        category: e.target.value as ProjectCategory,
                      })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Lớp đồ án</label>
                  <select
                    required
                    value={newProject.classId}
                    onChange={(e) => setNewProject({ ...newProject, classId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                  >
                    <option value="">Chọn lớp</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code || c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tên đề tài</label>
                <input
                  required
                  value={newProject.title}
                  onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder="Nhập tên đề tài đồ án..."
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Mô tả</label>
                <textarea
                  rows={5}
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500"
                  placeholder="Mô tả mục tiêu, phạm vi đồ án..."
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {newProject.type === 'INDIVIDUAL' ? 'Chọn Sinh viên thực hiện' : 'Chọn Thành viên nhóm'}
                </label>
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
                  {students.map((s) => {
                    const checked = newProject.memberIds.includes(s.id);
                    return (
                      <div key={s.id} className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50">
                        <label className="flex cursor-pointer items-center gap-2 text-xs">
                          <input
                            type={newProject.type === 'INDIVIDUAL' ? 'radio' : 'checkbox'}
                            checked={checked}
                            onChange={() => toggleStudent(s.id)}
                          />
                          <span className="font-medium text-slate-800">{s.fullName}</span>
                          <span className="text-slate-400">({s.studentCode || s.email})</span>
                        </label>
                        {newProject.type === 'GROUP' && checked && (
                          <button
                            type="button"
                            onClick={() => setNewProject((p) => ({ ...p, leaderId: s.id }))}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                              newProject.leaderId === s.id
                                ? 'bg-indigo-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {newProject.leaderId === s.id ? 'Leader' : 'Chọn Leader'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  Lưu Đồ án
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
