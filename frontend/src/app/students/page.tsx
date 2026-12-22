'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Download,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  Upload,
  User as UserIcon,
  Users,
  X,
  CheckCircle2,
  AlertTriangle,
  School,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '@/components/AppShell';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useAuth } from '@/context/AuthContext';
import {
  api,
  CLASS_WORKFLOW_META,
  getApiErrorMessage,
  getCategoryMeta,
  PROJECT_CATEGORY_OPTIONS,
} from '@/lib/api';
import type {
  Course,
  ImportExcelResult,
  ManagedStudentRow,
  ManagedStudentsResponse,
  ProjectCategory,
  ProjectClass,
} from '@/lib/types';

type AssignmentFilter = '' | 'UNASSIGNED' | 'INDIVIDUAL' | 'GROUP';

export default function StudentsPage() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ProjectClass[]>([]);
  const [allClassesMeta, setAllClassesMeta] = useState<ProjectClass[]>([]);
  const [students, setStudents] = useState<ManagedStudentRow[]>([]);
  const [groupProjects, setGroupProjects] = useState<
    { id: string; title: string; classId: string; category: ProjectCategory; memberCount: number }[]
  >([]);
  const [courses, setCourses] = useState<Course[]>([]);

  const [selectedClassId, setSelectedClassId] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [courseCodeFilter, setCourseCodeFilter] = useState('');
  const [classSearch, setClassSearch] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AssignmentFilter>('');
  const [categoryFilter, setCategoryFilter] = useState<'' | ProjectCategory>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // Create Class modal
  const [showCreateClass, setShowCreateClass] = useState(false);
  const [creatingClass, setCreatingClass] = useState(false);
  const [deleteClassTarget, setDeleteClassTarget] = useState<ProjectClass | null>(null);
  const [deletingClass, setDeletingClass] = useState(false);
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<ManagedStudentRow | null>(null);
  const [deletingStudent, setDeletingStudent] = useState(false);
  const [classForm, setClassForm] = useState({
    semester: '2026.1',
    courseCode: 'IT3150',
    code: '',
    name: '',
    defaultCategory: 'PROJECT_1' as ProjectCategory,
  });

  // Import Excel modal
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importCourseId, setImportCourseId] = useState('');
  const [importTargetClassId, setImportTargetClassId] = useState('');
  const [forceTargetClass, setForceTargetClass] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportExcelResult | null>(null);

  // Manual add modal
  const [showManual, setShowManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    fullName: '',
    studentCode: '',
    account: '',
    classId: '',
    classCode: '',
    courseId: '',
  });

  // Assign modal
  const [assignMode, setAssignMode] = useState<null | 'INDIVIDUAL' | 'GROUP' | 'ADD_TO_EXISTING_GROUP'>(null);
  const [individualItems, setIndividualItems] = useState<
    {
      studentId: string;
      fullName: string;
      title: string;
      description: string;
      category: ProjectCategory;
    }[]
  >([]);
  const [bulkCategory, setBulkCategory] = useState<ProjectCategory>('DATN');
  const [groupForm, setGroupForm] = useState({
    title: '',
    description: '',
    category: 'DATN' as ProjectCategory,
    leaderId: '',
    existingProjectId: '',
  });
  const [assigning, setAssigning] = useState(false);

  const isAllowed = user?.role === 'ADVISOR' || user?.role === 'ADMIN';

  const loadData = useCallback(async () => {
    if (!isAllowed) return;
    try {
      const [stuRes, courseRes, allClsRes] = await Promise.all([
        api.get<ManagedStudentsResponse>('/students', {
          params: {
            classId: selectedClassId || undefined,
            semester: semesterFilter || undefined,
            courseCode: courseCodeFilter || undefined,
            search: search || undefined,
            assignmentStatus: statusFilter || undefined,
            category: categoryFilter || undefined,
          },
        }),
        api.get<Course[]>('/courses'),
        api.get<ProjectClass[]>('/classes'),
      ]);
      setClasses(stuRes.data.classes);
      setAllClassesMeta(allClsRes.data);
      setStudents(stuRes.data.students);
      setGroupProjects(stuRes.data.existingGroupProjects);
      setCourses(courseRes.data);
      if (!importCourseId && courseRes.data[0]) {
        setImportCourseId(courseRes.data[0].id);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    isAllowed,
    selectedClassId,
    semesterFilter,
    courseCodeFilter,
    search,
    statusFilter,
    categoryFilter,
    importCourseId,
  ]);

  useEffect(() => {
    if (user && isAllowed) {
      loadData();
    } else if (user) {
      setLoading(false);
    }
  }, [user, isAllowed, loadData]);

  useEffect(() => {
    const visibleKeys = new Set(students.map((s) => s.enrollmentId));
    setSelectedIds((prev) => prev.filter((id) => visibleKeys.has(id)));
  }, [students]);

  const selectedRows = useMemo(
    () => students.filter((s) => selectedIds.includes(s.enrollmentId)),
    [students, selectedIds],
  );

  const selectedClassIds = useMemo(
    () => [...new Set(selectedRows.map((r) => r.classId))],
    [selectedRows],
  );

  const isSingleClassSelected = selectedClassIds.length === 1;
  const targetClassIdForBulk = isSingleClassSelected ? selectedClassIds[0] : '';
  const selectedClassObj = useMemo(
    () => classes.find((c) => c.id === (targetClassIdForBulk || selectedClassId)),
    [classes, targetClassIdForBulk, selectedClassId],
  );
  const availableExistingGroups = useMemo(
    () => groupProjects.filter((p) => p.classId === targetClassIdForBulk),
    [groupProjects, targetClassIdForBulk],
  );

  const totalEnrollments = useMemo(
    () => classes.reduce((sum, c) => sum + (c._count?.enrollments ?? 0), 0),
    [classes],
  );

  const availableSemesters = useMemo(
    () =>
      [...new Set(allClassesMeta.map((c) => c.semester || '2026.1').filter(Boolean))].sort().reverse(),
    [allClassesMeta],
  );

  const availableCourseCodes = useMemo(
    () =>
      [...new Set(allClassesMeta.map((c) => c.course?.code).filter(Boolean) as string[])].sort(),
    [allClassesMeta],
  );

  const displayedClasses = useMemo(() => {
    const q = classSearch.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter((c) =>
      `${c.code || ''} ${c.name} ${c.course?.code || ''} ${c.semester || ''}`
        .toLowerCase()
        .includes(q),
    );
  }, [classes, classSearch]);

  const toggleAll = () => {
    if (selectedIds.length === students.length && students.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(students.map((s) => s.enrollmentId));
    }
  };

  const toggleOne = (enrollmentId: string) => {
    setSelectedIds((prev) =>
      prev.includes(enrollmentId) ? prev.filter((x) => x !== enrollmentId) : [...prev, enrollmentId],
    );
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/students/template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'mau-danh-sach-sinh-vien.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã tải file Excel mẫu');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classForm.code.trim()) {
      toast.error('Vui lòng nhập Mã lớp');
      return;
    }
    if (!classForm.courseCode.trim()) {
      toast.error('Vui lòng nhập Mã môn học');
      return;
    }
    setCreatingClass(true);
    try {
      const normalizedCode = classForm.code.trim().toUpperCase();
      const normalizedCourseCode = classForm.courseCode.trim().toUpperCase();
      const { data } = await api.post<ProjectClass>('/classes', {
        semester: classForm.semester.trim() || '2026.1',
        courseCode: normalizedCourseCode,
        code: normalizedCode,
        name: classForm.name.trim() || `${normalizedCourseCode} - Lớp ${normalizedCode}`,
        defaultCategory: classForm.defaultCategory,
      });
      toast.success(
        `Đã tạo lớp ${data.code || data.name} (Kỳ ${data.semester})! Bạn có thể Upload Excel hoặc thêm sinh viên thủ công vào lớp này.`,
      );
      setShowCreateClass(false);
      setClassForm({
        semester: classForm.semester || '2026.1',
        courseCode: 'IT3150',
        code: '',
        name: '',
        defaultCategory: 'PROJECT_1',
      });
      setSemesterFilter('');
      setCourseCodeFilter('');
      setSelectedClassId(data.id);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setCreatingClass(false);
    }
  };

  const handleDeleteClass = async () => {
    if (!deleteClassTarget) return;
    setDeletingClass(true);
    try {
      await api.delete(`/classes/${deleteClassTarget.id}`);
      toast.success(`Đã xóa lớp ${deleteClassTarget.code || deleteClassTarget.name}`);
      if (selectedClassId === deleteClassTarget.id) {
        setSelectedClassId('');
      }
      setDeleteClassTarget(null);
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeletingClass(false);
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) {
      toast.error('Vui lòng chọn file Excel (.xlsx, .xls, .csv)');
      return;
    }
    const formData = new FormData();
    formData.append('file', importFile);
    if (importCourseId) formData.append('courseId', importCourseId);
    if (importTargetClassId) {
      formData.append('classId', importTargetClassId);
      formData.append('forceTargetClass', forceTargetClass ? 'true' : 'false');
    }

    setImporting(true);
    setImportResult(null);
    try {
      const { data } = await api.post<ImportExcelResult>('/students/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportResult(data);
      toast.success(
        `Đã import ${data.processedRows}/${data.totalRows} sinh viên (${data.createdClasses} lớp mới)`,
      );
      setImportFile(null);
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setImporting(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { data } = await api.post('/students/manual', {
        fullName: manualForm.fullName,
        studentCode: manualForm.studentCode,
        account: manualForm.account,
        classId: manualForm.classId || undefined,
        classCode: !manualForm.classId ? manualForm.classCode : undefined,
        courseId: manualForm.courseId || undefined,
      });
      toast.success(
        data.isNewAccount
          ? `Đã thêm sinh viên vào lớp ${data.classCode} (Tài khoản mới — mật khẩu ban đầu là MSSV: ${data.defaultPassword})`
          : `Đã thêm sinh viên vào lớp ${data.classCode}`,
      );
      setShowManual(false);
      setManualForm({
        fullName: '',
        studentCode: '',
        account: '',
        classId: '',
        classCode: '',
        courseId: '',
      });
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleRemoveEnrollment = async () => {
    if (!deleteStudentTarget) return;
    setDeletingStudent(true);
    try {
      await api.delete(`/students/enrollments/${deleteStudentTarget.enrollmentId}`);
      toast.success(
        `Đã xóa ${deleteStudentTarget.student.fullName} khỏi lớp ${deleteStudentTarget.classCode}`,
      );
      setDeleteStudentTarget(null);
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeletingStudent(false);
    }
  };

  const openIndividualAssign = (rows: ManagedStudentRow[]) => {
    const uniqueClassSet = new Set(rows.map((r) => r.classId));
    if (uniqueClassSet.size !== 1) {
      toast.warning('Vui lòng chọn các sinh viên cùng một lớp để phân đồ án');
      return;
    }
    const defaultCat: ProjectCategory = rows[0]?.defaultCategory || 'DATN';
    setBulkCategory(defaultCat);
    setIndividualItems(
      rows.map((r) => ({
        studentId: r.student.id,
        fullName: r.student.fullName,
        title: `${getCategoryMeta(defaultCat).label} — ${r.student.fullName}`,
        description: '',
        category: defaultCat,
      })),
    );
    setSelectedIds(rows.map((r) => r.enrollmentId));
    setAssignMode('INDIVIDUAL');
  };

  const openGroupAssign = () => {
    if (!isSingleClassSelected) {
      toast.warning('Vui lòng chọn các sinh viên trong cùng một lớp để lập nhóm');
      return;
    }
    const defaultCat: ProjectCategory = selectedRows[0]?.defaultCategory || 'DATN';
    setGroupForm({
      title: '',
      description: '',
      category: defaultCat,
      leaderId: selectedRows[0]?.student.id || '',
      existingProjectId: availableExistingGroups[0]?.id || '',
    });
    setAssignMode('GROUP');
  };

  const openAddToExistingGroup = () => {
    if (!isSingleClassSelected) {
      toast.warning('Vui lòng chọn các sinh viên trong cùng một lớp');
      return;
    }
    if (availableExistingGroups.length === 0) {
      toast.warning('Lớp này chưa có đồ án Nhóm nào. Hãy chọn "Phân Đồ án Nhóm" để tạo mới.');
      return;
    }
    setGroupForm((prev) => ({
      ...prev,
      existingProjectId: availableExistingGroups[0]?.id || '',
    }));
    setAssignMode('ADD_TO_EXISTING_GROUP');
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetClassIdForBulk) return;
    setAssigning(true);
    try {
      if (assignMode === 'INDIVIDUAL') {
        await api.post('/students/assign-projects', {
          mode: 'INDIVIDUAL',
          classId: targetClassIdForBulk,
          category: bulkCategory,
          items: individualItems.map((it) => ({
            studentId: it.studentId,
            title: it.title,
            description: it.description || undefined,
            category: it.category,
          })),
        });
        toast.success(`Đã phân ${individualItems.length} đồ án Cá nhân thành công`);
      } else if (assignMode === 'GROUP') {
        await api.post('/students/assign-projects', {
          mode: 'GROUP',
          classId: targetClassIdForBulk,
          category: groupForm.category,
          title: groupForm.title,
          description: groupForm.description || undefined,
          studentIds: selectedRows.map((r) => r.student.id),
          leaderId: groupForm.leaderId,
        });
        toast.success(`Đã tạo đồ án Nhóm (${getCategoryMeta(groupForm.category).label}) cho ${selectedRows.length} sinh viên`);
      } else if (assignMode === 'ADD_TO_EXISTING_GROUP') {
        await api.post('/students/assign-projects', {
          mode: 'ADD_TO_EXISTING_GROUP',
          classId: targetClassIdForBulk,
          projectId: groupForm.existingProjectId,
          studentIds: selectedRows.map((r) => r.student.id),
        });
        toast.success(`Đã thêm ${selectedRows.length} sinh viên vào nhóm có sẵn`);
      }
      setAssignMode(null);
      setSelectedIds([]);
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setAssigning(false);
    }
  };

  if (user && !isAllowed) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm font-medium text-rose-700">
          Chức năng Quản lý Sinh viên chỉ dành cho Giảng viên hướng dẫn (GVHD) và Quản trị viên.
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Quản lý Sinh viên & Lớp Đồ án
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!selectedClassId ? (
              <button
                onClick={() => {
                  setClassForm({
                    semester: semesterFilter || '2026.1',
                    courseCode: 'IT3150',
                    code: '',
                    name: '',
                    defaultCategory: 'PROJECT_1',
                  });
                  setShowCreateClass(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <School className="h-4 w-4" />
                + Tạo lớp mới
              </button>
            ) : (
              <>
                <button
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-emerald-600" />
                  Tải file mẫu (.xlsx)
                </button>
                <button
                  onClick={() => {
                    setImportResult(null);
                    setImportTargetClassId(selectedClassId);
                    setForceTargetClass(true);
                    setShowImport(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Upload Excel Sinh viên
                </button>
                <button
                  onClick={() => {
                    setManualForm((prev) => ({
                      ...prev,
                      classId: selectedClassId,
                      courseId: courses[0]?.id || '',
                    }));
                    setShowManual(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  Thêm sinh viên
                </button>
              </>
            )}
          </div>
        </div>

        {/* ==================== LEVEL 1: CLASSES TABLE (WHEN NO CLASS SELECTED) ==================== */}
        {!selectedClassId ? (
          <div className="space-y-4">
            {/* Filter Classes by Semester, Course Code & Search */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">Lọc lớp học:</span>
                <select
                  value={semesterFilter}
                  onChange={(e) => setSemesterFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
                >
                  <option value="">Tất cả học kỳ</option>
                  {availableSemesters.map((sem) => (
                    <option key={sem} value={sem}>
                      Kỳ {sem}
                    </option>
                  ))}
                </select>

                <select
                  value={courseCodeFilter}
                  onChange={(e) => setCourseCodeFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
                >
                  <option value="">Tất cả mã môn học</option>
                  {availableCourseCodes.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>

                {(semesterFilter || courseCodeFilter || classSearch) && (
                  <button
                    onClick={() => {
                      setSemesterFilter('');
                      setCourseCodeFilter('');
                      setClassSearch('');
                    }}
                    className="text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    Xóa bộ lọc
                  </button>
                )}
              </div>

              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={classSearch}
                  onChange={(e) => setClassSearch(e.target.value)}
                  placeholder="Tìm mã lớp, tên lớp, mã môn..."
                  className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 sm:w-64"
                />
              </div>
            </div>

            {/* Classes Table */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <div className="text-sm font-bold text-slate-900">
                  Danh sách Lớp quản lý ({displayedClasses.length} lớp • {totalEnrollments} sinh viên)
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3.5">Kỳ học</th>
                      <th className="px-4 py-3.5">Mã môn học</th>
                      <th className="px-4 py-3.5">Mã lớp</th>
                      <th className="px-4 py-3.5">Tên lớp</th>
                      <th className="px-4 py-3.5">Loại đồ án</th>
                      <th className="px-4 py-3.5 text-center">Sĩ số / Đồ án</th>
                      <th className="px-5 py-3.5 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-12 text-center text-slate-400">
                          Đang tải danh sách lớp...
                        </td>
                      </tr>
                    ) : displayedClasses.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-5 py-12 text-center">
                          <School className="mx-auto h-10 w-10 text-slate-300" />
                          <p className="mt-2 text-sm font-medium text-slate-500">
                            Chưa có lớp học nào phù hợp
                          </p>
                          <p className="mt-0.5 text-xs text-slate-400">
                            Nhấn &quot;+ Tạo lớp mới&quot; để tạo lớp đầu tiên.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      displayedClasses.map((c) => {
                        const catMeta = getCategoryMeta(c.defaultCategory);
                        return (
                          <tr
                            key={c.id}
                            onClick={() => setSelectedClassId(c.id)}
                            className="cursor-pointer transition hover:bg-indigo-50/40"
                          >
                            <td className="px-5 py-3.5">
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                                {c.semester || '2026.1'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                                {c.course?.code || '—'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 font-mono font-bold text-indigo-700">
                              {c.code || '—'}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="font-semibold text-slate-900">{c.name}</div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-md px-2.5 py-0.5 text-[11px] font-bold ${catMeta.cls}`}
                              >
                                {catMeta.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-center">
                              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                                {c._count?.enrollments ?? 0} SV • {c._count?.projects ?? 0} ĐA
                              </span>
                            </td>
                            <td
                              className="px-5 py-3.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => setSelectedClassId(c.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700"
                                >
                                  Xem sinh viên
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                                <Link
                                  href={`/classes/${c.id}`}
                                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                                >
                                  Đề tài / BT
                                </Link>
                                <button
                                  onClick={() => setDeleteClassTarget(c)}
                                  className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                  title="Xóa lớp"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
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
          </div>
        ) : (
          /* ==================== LEVEL 2: SELECTED CLASS STUDENTS VIEW ==================== */
          <div className="space-y-4">
            <button
              onClick={() => {
                setSelectedClassId('');
                setSelectedIds([]);
                setSearch('');
                setStatusFilter('');
                setCategoryFilter('');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-indigo-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Danh sách Lớp ({classes.length} lớp)
            </button>

            {/* Selected Class Workflow Quick Banner */}
            {selectedClassObj && (
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 to-white p-4 shadow-sm sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-indigo-900">
                      Mã lớp: {selectedClassObj.code || selectedClassObj.name}
                    </span>
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                      {selectedClassObj.course?.code}
                    </span>
                    <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      Kỳ {selectedClassObj.semester || '2026.1'}
                    </span>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                        getCategoryMeta(selectedClassObj.defaultCategory).cls
                      }`}
                    >
                      {getCategoryMeta(selectedClassObj.defaultCategory).label}
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{selectedClassObj.name}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/classes/${selectedClassId}`}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
                  >
                    Mở Không gian Lớp (Bài tập / Đề xuất & Duyệt Đề tài) →
                  </Link>
                  <button
                    onClick={() => setDeleteClassTarget(selectedClassObj)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                    title="Xóa lớp này"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa lớp
                  </button>
                </div>
              </div>
            )}

            {/* Search & Filters Bar */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
              {[
                { id: '' as AssignmentFilter, label: 'Tất cả' },
                { id: 'UNASSIGNED' as AssignmentFilter, label: 'Chưa phân đồ án' },
                { id: 'INDIVIDUAL' as AssignmentFilter, label: 'Cá nhân' },
                { id: 'GROUP' as AssignmentFilter, label: 'Nhóm' },
              ].map((f) => (
                <button
                  key={f.id || 'all'}
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    statusFilter === f.id
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, MSSV, tài khoản..."
              className="w-full rounded-xl border border-slate-200 py-2 pl-8 pr-3 text-xs outline-none focus:border-indigo-500 sm:w-64"
            />
          </div>
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50 px-5 py-3.5 sm:flex-row sm:items-center">
            <div className="text-xs font-semibold text-indigo-900">
              Đã chọn <span className="font-bold">{selectedIds.length}</span> sinh viên
              {!isSingleClassSelected && (
                <span className="ml-2 inline-flex items-center gap-1 text-rose-600">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Đang chọn nhiều lớp khác nhau — hãy lọc 1 lớp để phân đồ án
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                disabled={!isSingleClassSelected}
                onClick={() => openIndividualAssign(selectedRows)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
              >
                <UserIcon className="h-3.5 w-3.5" />
                Phân Đồ án Cá nhân
              </button>
              <button
                disabled={!isSingleClassSelected}
                onClick={openGroupAssign}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
              >
                <Users className="h-3.5 w-3.5" />
                Phân Đồ án Nhóm
              </button>
              <button
                disabled={!isSingleClassSelected}
                onClick={openAddToExistingGroup}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <FolderPlus className="h-3.5 w-3.5" />
                Thêm vào Nhóm có sẵn
              </button>
              <button
                onClick={() => setSelectedIds([])}
                className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-white/60"
              >
                Bỏ chọn
              </button>
            </div>
          </div>
        )}

        {/* Students Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="w-10 px-4 py-3.5">
                    <input
                      type="checkbox"
                      checked={students.length > 0 && selectedIds.length === students.length}
                      onChange={toggleAll}
                    />
                  </th>
                  <th className="px-4 py-3.5">Họ và tên</th>
                  <th className="px-4 py-3.5">MSSV</th>
                  <th className="px-4 py-3.5">Tài khoản (Email)</th>
                  <th className="px-4 py-3.5">Mã lớp</th>
                  <th className="px-4 py-3.5">Hình thức</th>
                  <th className="px-4 py-3.5">Thể loại đồ án</th>
                  <th className="px-4 py-3.5">Đồ án đang làm</th>
                  <th className="px-3 py-3.5 text-center">Điểm QT</th>
                  <th className="px-3 py-3.5 text-center">Điểm CK</th>
                  <th className="px-3 py-3.5 text-center">Tổng kết</th>
                  <th className="px-4 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-12 text-center text-slate-400">
                      Đang tải danh sách sinh viên...
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-12 text-center">
                      <FileSpreadsheet className="mx-auto h-10 w-10 text-slate-300" />
                      <p className="mt-2 text-sm font-medium text-slate-500">
                        Chưa có sinh viên nào trong danh sách
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Hãy nhấn &quot;+ Tạo lớp mới&quot;, sau đó &quot;Upload Excel Sinh viên&quot;
                        hoặc &quot;Thêm sinh viên&quot; để bắt đầu.
                      </p>
                    </td>
                  </tr>
                ) : (
                  students.map((row) => {
                    const checked = selectedIds.includes(row.enrollmentId);
                    const defaultCatMeta = getCategoryMeta(row.defaultCategory);
                    return (
                      <tr
                        key={row.enrollmentId}
                        className={checked ? 'bg-indigo-50/40' : 'hover:bg-slate-50/80'}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOne(row.enrollmentId)}
                          />
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {row.student.fullName}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {row.student.studentCode || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{row.student.email}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                            {row.classCode}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {row.assignedProjects.length === 0 ? (
                            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                              Chưa phân
                            </span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {row.assignedProjects.map((ap) => (
                                <span
                                  key={ap.projectId}
                                  className={`inline-flex w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                    ap.type === 'GROUP'
                                      ? 'bg-violet-100 text-violet-700'
                                      : 'bg-amber-100 text-amber-700'
                                  }`}
                                >
                                  {ap.type === 'GROUP'
                                    ? `Nhóm (${ap.memberRole === 'LEADER' ? 'Leader' : 'Member'})`
                                    : 'Cá nhân'}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {row.assignedProjects.length === 0 ? (
                            <span
                              className={`inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold opacity-60 ${defaultCatMeta.cls}`}
                              title="Thể loại mặc định của lớp"
                            >
                              {defaultCatMeta.label}
                            </span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {row.assignedProjects.map((ap) => {
                                const cat = getCategoryMeta(ap.category);
                                return (
                                  <span
                                    key={ap.projectId}
                                    className={`inline-flex w-fit rounded-md px-2 py-0.5 text-[10px] font-bold ${cat.cls}`}
                                  >
                                    {cat.label}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {row.assignedProjects.length === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {row.assignedProjects.map((ap) => (
                                <Link
                                  key={ap.projectId}
                                  href={`/projects/${ap.projectId}`}
                                  className="max-w-[200px] truncate font-medium text-indigo-600 hover:underline"
                                  title={ap.title}
                                >
                                  {ap.title} ({ap.progressPercent}%)
                                </Link>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-semibold text-slate-700">
                          {row.processScore !== null && row.processScore !== undefined
                            ? row.processScore
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-center font-mono font-semibold text-slate-700">
                          {row.finalScore !== null && row.finalScore !== undefined
                            ? row.finalScore
                            : '—'}
                        </td>
                        <td className="px-3 py-3 text-center">
                          {row.totalScore !== null && row.totalScore !== undefined ? (
                            <span className="inline-flex rounded-full bg-[#FDF2F4] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[#C02135] ring-1 ring-[#f9d0d7]">
                              {row.totalScore}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => setDeleteStudentTarget(row)}
                            className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                            title="Xóa khỏi lớp"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
          </div>
        )}
      </div>

      {/* Confirm Remove Student From Class */}
      <ConfirmDialog
        open={Boolean(deleteStudentTarget)}
        title="Xác nhận xóa sinh viên khỏi lớp"
        description={
          deleteStudentTarget ? (
            <>
              Bạn có chắc muốn xóa sinh viên <b>{deleteStudentTarget.student.fullName}</b> (MSSV:{' '}
              {deleteStudentTarget.student.studentCode || '—'}) khỏi lớp{' '}
              <b>{deleteStudentTarget.classCode}</b>? Tài khoản đăng nhập của sinh viên vẫn được giữ
              lại.
            </>
          ) : null
        }
        confirmLabel="Xóa khỏi lớp"
        variant="danger"
        loading={deletingStudent}
        onConfirm={handleRemoveEnrollment}
        onCancel={() => setDeleteStudentTarget(null)}
      />

      {/* Delete Class Confirm Modal */}
      {deleteClassTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-rose-700">Xác nhận xóa lớp</h2>
              <button
                onClick={() => setDeleteClassTarget(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Bạn có chắc muốn xóa lớp{' '}
              <b>{deleteClassTarget.code || deleteClassTarget.name}</b> ({deleteClassTarget.name})?
            </p>
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              Thao tác này sẽ xóa toàn bộ danh sách ghi danh (
              <b>{deleteClassTarget._count?.enrollments ?? 0} SV</b>), bài tập, đề xuất đề tài,
              phiếu đăng ký và <b>{deleteClassTarget._count?.projects ?? 0} đồ án</b> thuộc lớp này.
              Tài khoản người dùng của sinh viên vẫn được giữ lại.
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteClassTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deletingClass}
                onClick={handleDeleteClass}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingClass ? 'Đang xóa...' : 'Xóa lớp vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Class Modal */}
      {showCreateClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Tạo Lớp Quản lý mới</h2>
              <button
                onClick={() => setShowCreateClass(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateClass} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Kỳ học *</label>
                  <input
                    required
                    value={classForm.semester}
                    onChange={(e) => setClassForm({ ...classForm, semester: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    placeholder="VD: 2026.1"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Loại đồ án *
                  </label>
                  <select
                    value={classForm.defaultCategory}
                    onChange={(e) => {
                      const cat = e.target.value as ProjectCategory;
                      const defaultCourse =
                        cat === 'PROJECT_1'
                          ? 'IT3150'
                          : cat === 'PROJECT_2'
                            ? 'IT3930'
                            : cat === 'PROJECT_3'
                              ? 'IT3940'
                              : cat === 'BAI_TAP_LON'
                                ? 'IT3180'
                                : 'IT4995';
                      setClassForm({
                        ...classForm,
                        defaultCategory: cat,
                        courseCode: defaultCourse,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Mã môn học *
                  </label>
                  <input
                    required
                    list="course-code-suggestions"
                    value={classForm.courseCode}
                    onChange={(e) => setClassForm({ ...classForm, courseCode: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500"
                    placeholder="VD: IT3150"
                  />
                  <datalist id="course-code-suggestions">
                    {courses.map((c) => (
                      <option key={c.id} value={c.code}>
                        {c.code} - {c.name}
                      </option>
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Mã lớp *</label>
                  <input
                    required
                    value={classForm.code}
                    onChange={(e) => setClassForm({ ...classForm, code: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase outline-none focus:border-indigo-500"
                    placeholder="VD: 123456"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Tên lớp *</label>
                <input
                  required
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder="VD: IT3150 Project I"
                />
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3 text-xs text-slate-700">
                <div className="font-bold text-indigo-900">
                  Quy trình tự động của {getCategoryMeta(classForm.defaultCategory).label}:
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                  {
                    (
                      CLASS_WORKFLOW_META[classForm.defaultCategory] ||
                      CLASS_WORKFLOW_META.DATN
                    ).description
                  }
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateClass(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creatingClass}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {creatingClass ? 'Đang tạo...' : 'Tạo lớp mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Excel Modal */}
      {showImport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Upload Excel Danh sách Sinh viên</h2>
              <button
                onClick={() => setShowImport(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs text-slate-700">
              <div className="font-bold text-indigo-900">Định dạng cột Excel hỗ trợ:</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {['Tên', 'Mã số sinh viên', 'Tài khoản', 'Mã lớp'].map((col) => (
                  <span
                    key={col}
                    className="rounded-md bg-white px-2 py-0.5 font-semibold text-indigo-700 shadow-sm"
                  >
                    {col}
                  </span>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Tài khoản sinh viên mới được tạo tự động: đăng nhập bằng <b>email</b>, mật khẩu ban
                đầu là <b>mã số sinh viên</b> (sinh viên có thể tự đổi sau khi đăng nhập). Nếu chọn sẵn{' '}
                <b>Lớp đích</b> bên dưới, file Excel không bắt buộc phải có cột <b>Mã lớp</b>.
              </p>
            </div>

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Nhập danh sách vào lớp
                </label>
                <select
                  value={importTargetClassId}
                  onChange={(e) => {
                    setImportTargetClassId(e.target.value);
                    setForceTargetClass(Boolean(e.target.value));
                  }}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">Tự động tạo / phân lớp theo cột &quot;Mã lớp&quot; trong Excel</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.name} — {c.name} ({getCategoryMeta(c.defaultCategory).label})
                    </option>
                  ))}
                </select>
                {importTargetClassId && (
                  <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={forceTargetClass}
                      onChange={(e) => setForceTargetClass(e.target.checked)}
                    />
                    Ép toàn bộ sinh viên trong file vào lớp này (bỏ qua cột Mã lớp trong Excel)
                  </label>
                )}
              </div>

              {!importTargetClassId && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Học phần áp dụng cho lớp mới tạo
                  </label>
                  <select
                    value={importCourseId}
                    onChange={(e) => setImportCourseId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.name} (Kỳ {c.semester})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Chọn file Excel (.xlsx, .xls, .csv)
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-6 text-center transition hover:border-emerald-500 hover:bg-emerald-50/30">
                  <Upload className="h-6 w-6 text-emerald-600" />
                  <span className="mt-2 text-xs font-semibold text-slate-700">
                    {importFile ? importFile.name : 'Nhấn để chọn file Excel danh sách sinh viên'}
                  </span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline"
                >
                  <Download className="h-3.5 w-3.5" />
                  Tải file mẫu
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImport(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={importing || !importFile}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {importing ? 'Đang xử lý Excel...' : 'Bắt đầu Import'}
                  </button>
                </div>
              </div>
            </form>

            {importResult && (
              <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                <div className="flex items-center gap-2 font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Kết quả Import ({importResult.processedRows}/{importResult.totalRows} dòng hợp lệ)
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div className="rounded-lg bg-white p-2.5 text-center shadow-sm">
                    <div className="text-lg font-bold text-indigo-600">
                      {importResult.createdClasses}
                    </div>
                    <div className="text-[10px] text-slate-500">Lớp mới tạo</div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 text-center shadow-sm">
                    <div className="text-lg font-bold text-emerald-600">
                      {importResult.createdStudents}
                    </div>
                    <div className="text-[10px] text-slate-500">SV tài khoản mới</div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 text-center shadow-sm">
                    <div className="text-lg font-bold text-slate-700">
                      {importResult.existingStudents}
                    </div>
                    <div className="text-[10px] text-slate-500">SV đã tồn tại</div>
                  </div>
                  <div className="rounded-lg bg-white p-2.5 text-center shadow-sm">
                    <div className="text-lg font-bold text-rose-600">
                      {importResult.errors.length}
                    </div>
                    <div className="text-[10px] text-slate-500">Dòng lỗi</div>
                  </div>
                </div>
                {importResult.classesAffected.length > 0 && (
                  <div className="text-slate-600">
                    Các lớp cập nhật:{' '}
                    <b>{importResult.classesAffected.map((c) => c.code).join(', ')}</b>
                  </div>
                )}
                {importResult.errors.length > 0 && (
                  <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-700">
                    {importResult.errors.map((e, i) => (
                      <div key={i}>
                        <b>Dòng {e.row}:</b> {e.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Manual Add Student Modal */}
      {showManual && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Thêm sinh viên thủ công</h2>
              <button
                onClick={() => setShowManual(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleManualAdd} className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Họ và tên *</label>
                <input
                  required
                  value={manualForm.fullName}
                  onChange={(e) => setManualForm({ ...manualForm, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  placeholder="Nguyễn Văn An"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">MSSV *</label>
                  <input
                    required
                    value={manualForm.studentCode}
                    onChange={(e) => setManualForm({ ...manualForm, studentCode: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    placeholder="21010150"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Tài khoản / Email *
                  </label>
                  <input
                    required
                    value={manualForm.account}
                    onChange={(e) => setManualForm({ ...manualForm, account: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    placeholder="an.nv@datn.edu.vn"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Chọn lớp có sẵn (hoặc để trống để nhập mã lớp mới)
                </label>
                <select
                  value={manualForm.classId}
                  onChange={(e) => setManualForm({ ...manualForm, classId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                >
                  <option value="">-- Tạo lớp mới theo mã lớp --</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.name} — {c.name} ({getCategoryMeta(c.defaultCategory).label})
                    </option>
                  ))}
                </select>
              </div>
              {!manualForm.classId && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Mã lớp mới *
                  </label>
                  <input
                    required
                    value={manualForm.classCode}
                    onChange={(e) => setManualForm({ ...manualForm, classCode: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    placeholder="IT3150-02"
                  />
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowManual(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  Lưu sinh viên
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Projects Modal */}
      {assignMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {assignMode === 'INDIVIDUAL'
                    ? 'Phân Đồ án Cá nhân'
                    : assignMode === 'GROUP'
                      ? 'Tạo & Phân Đồ án Nhóm'
                      : 'Thêm Sinh viên vào Nhóm có sẵn'}
                </h2>
                {selectedClassObj && (
                  <p className="text-xs text-slate-500">
                    Lớp: <b>{selectedClassObj.code || selectedClassObj.name}</b>
                  </p>
                )}
              </div>
              <button
                onClick={() => setAssignMode(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleAssignSubmit} className="space-y-4">
              {assignMode === 'INDIVIDUAL' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-indigo-50 p-3 text-xs">
                    <span className="font-semibold text-indigo-900">
                      Áp dụng nhanh thể loại cho tất cả:
                    </span>
                    <select
                      value={bulkCategory}
                      onChange={(e) => {
                        const cat = e.target.value as ProjectCategory;
                        setBulkCategory(cat);
                        setIndividualItems((prev) =>
                          prev.map((it) => ({ ...it, category: cat })),
                        );
                      }}
                      className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700"
                    >
                      {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {individualItems.map((item, idx) => (
                    <div
                      key={item.studentId}
                      className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-800">{item.fullName}</div>
                        <select
                          value={item.category}
                          onChange={(e) => {
                            const next = [...individualItems];
                            next[idx] = {
                              ...next[idx],
                              category: e.target.value as ProjectCategory,
                            };
                            setIndividualItems(next);
                          }}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        required
                        value={item.title}
                        onChange={(e) => {
                          const next = [...individualItems];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setIndividualItems(next);
                        }}
                        placeholder="Tên đề tài cá nhân..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-indigo-500"
                      />
                    </div>
                  ))}
                </div>
              )}

              {assignMode === 'GROUP' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Thể loại đồ án *
                    </label>
                    <select
                      value={groupForm.category}
                      onChange={(e) =>
                        setGroupForm({
                          ...groupForm,
                          category: e.target.value as ProjectCategory,
                        })
                      }
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium outline-none focus:border-indigo-500"
                    >
                      {PROJECT_CATEGORY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Tên đề tài nhóm *
                    </label>
                    <input
                      required
                      value={groupForm.title}
                      onChange={(e) => setGroupForm({ ...groupForm, title: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                      placeholder="Nhập tên đề tài cho nhóm..."
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">Mô tả</label>
                    <textarea
                      rows={2}
                      value={groupForm.description}
                      onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700">
                      Chọn Trưởng nhóm (Leader)
                    </label>
                    <div className="space-y-1.5 rounded-xl border border-slate-200 p-2.5">
                      {selectedRows.map((r) => (
                        <label
                          key={r.student.id}
                          className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="leaderId"
                              checked={groupForm.leaderId === r.student.id}
                              onChange={() => setGroupForm({ ...groupForm, leaderId: r.student.id })}
                            />
                            <span className="font-semibold text-slate-800">
                              {r.student.fullName}
                            </span>
                            <span className="text-slate-400">({r.student.studentCode})</span>
                          </div>
                          {groupForm.leaderId === r.student.id && (
                            <span className="rounded bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                              LEADER
                            </span>
                          )}
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {assignMode === 'ADD_TO_EXISTING_GROUP' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Chọn Đồ án Nhóm hiện có
                  </label>
                  <select
                    required
                    value={groupForm.existingProjectId}
                    onChange={(e) =>
                      setGroupForm({ ...groupForm, existingProjectId: e.target.value })
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    {availableExistingGroups.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{getCategoryMeta(p.category).label}] {p.title} ({p.memberCount} thành viên)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignMode(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={assigning}
                  className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {assigning ? 'Đang phân công...' : 'Xác nhận phân đồ án'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
