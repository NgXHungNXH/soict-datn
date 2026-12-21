import axios from 'axios';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
export const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';
export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('datn_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export function getApiErrorMessage(err: any, fallback = 'Đã xảy ra lỗi, vui lòng thử lại'): string {
  const data = err?.response?.data;
  if (!data) return err?.message || fallback;
  if (Array.isArray(data.message)) return data.message.join(', ');
  if (typeof data.message === 'string') return data.message;
  if (typeof data.error === 'string') return data.error;
  return fallback;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const PROJECT_CATEGORY_OPTIONS = [
  { value: 'PROJECT_1', label: 'Project I', cls: 'bg-sky-100 text-sky-700' },
  { value: 'PROJECT_2', label: 'Project II', cls: 'bg-teal-100 text-teal-700' },
  { value: 'PROJECT_3', label: 'Project III', cls: 'bg-purple-100 text-purple-700' },
  { value: 'DATN', label: 'ĐATN', cls: 'bg-rose-100 text-rose-700' },
  { value: 'BAI_TAP_LON', label: 'Bài Tập Lớn', cls: 'bg-orange-100 text-orange-700' },
] as const;

export function getCategoryMeta(category?: string | null) {
  return (
    PROJECT_CATEGORY_OPTIONS.find((opt) => opt.value === category) || {
      value: 'DATN',
      label: 'ĐATN',
      cls: 'bg-rose-100 text-rose-700',
    }
  );
}

export const CLASS_WORKFLOW_META: Record<
  string,
  {
    shortTitle: string;
    description: string;
    hasExercises: boolean;
    hasTopicList: boolean;
  }
> = {
  PROJECT_1: {
    shortTitle: 'Nửa kỳ đầu: Bài tập → Nửa kỳ sau: Đề xuất & Đăng ký đề tài',
    description:
      'Nửa kỳ đầu GVHD giao bài tập, sinh viên nộp bài và GVHD chấm điểm, bình luận. Nửa kỳ sau GVHD gửi danh sách đề xuất đề tài, sinh viên chọn hoặc tự đề xuất (Cá nhân/Nhóm) qua Phiếu đăng ký để duyệt thành Đồ án.',
    hasExercises: true,
    hasTopicList: true,
  },
  PROJECT_2: {
    shortTitle: 'GVHD gửi danh sách đề xuất → SV đăng ký / tự đề xuất đề tài',
    description:
      'GVHD gửi danh sách đề xuất đề tài cho lớp. Sinh viên chọn từ danh sách hoặc tự đề xuất đề tài riêng (Cá nhân/Nhóm) qua Phiếu đăng ký để GVHD duyệt thành Đồ án.',
    hasExercises: false,
    hasTopicList: true,
  },
  PROJECT_3: {
    shortTitle: 'GVHD gửi danh sách đề xuất → SV đăng ký / tự đề xuất đề tài',
    description:
      'GVHD gửi danh sách đề xuất đề tài cho lớp. Sinh viên chọn từ danh sách hoặc tự đề xuất đề tài riêng (Cá nhân/Nhóm) qua Phiếu đăng ký để GVHD duyệt thành Đồ án.',
    hasExercises: false,
    hasTopicList: true,
  },
  BAI_TAP_LON: {
    shortTitle: 'GVHD gửi danh sách đề xuất → SV đăng ký / tự đề xuất đề tài',
    description:
      'GVHD gửi danh sách đề xuất đề tài Bài Tập Lớn. Sinh viên chọn đề tài hoặc tự đề xuất đề tài riêng (Cá nhân/Nhóm) qua Phiếu đăng ký để GVHD duyệt thành Đồ án.',
    hasExercises: false,
    hasTopicList: true,
  },
  DATN: {
    shortTitle: 'Sinh viên tự chọn đề tài riêng → Gửi Phiếu đăng ký cho GVHD duyệt',
    description:
      'Sinh viên tự đề xuất tên đề tài, mô tả và hình thức (Cá nhân/Nhóm) qua Phiếu đăng ký đề tài ĐATN để GVHD xét duyệt thành Đồ án chính thức.',
    hasExercises: false,
    hasTopicList: false,
  },
};

export function getClassPhaseLabel(phase?: string | null) {
  if (phase === 'EXERCISES') return { label: 'Giai đoạn 1: Bài tập nửa kỳ đầu', cls: 'bg-sky-100 text-sky-700' };
  if (phase === 'IN_PROGRESS') return { label: 'Đang thực hiện Đồ án', cls: 'bg-emerald-100 text-emerald-700' };
  return { label: 'Đăng ký Đề tài', cls: 'bg-amber-100 text-amber-700' };
}
