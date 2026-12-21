# Hệ thống Quản lý & Giám sát Tiến độ Đồ án, Bài tập cho Sinh viên (DATN)

Nền tảng Web Full-stack TypeScript hỗ trợ quản lý đồng thời **đồ án cá nhân (SVCN)** và **đồ án nhóm (Kanban Real-time)**, tích hợp lịch hẹn tư vấn tự động gửi email nhắc nhở, nộp báo cáo tuần đính kèm tài liệu, chat thời gian thực và thống kê `% mức độ đóng góp`.

---

## 1. Kiến trúc & Công nghệ

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v3, `@dnd-kit`, `Recharts`, `Socket.io-client`, `Sonner`, `Lucide Icons`
- **Backend:** NestJS 11, TypeScript, Prisma ORM 6, Socket.io, `@nestjs/schedule`, Swagger, `bcryptjs`, `Nodemailer`, `Multer`
- **Database:** PostgreSQL 16 (Docker, port `5433`)
- **Email Dev Server:** Mailpit (SMTP `1025`, Web UI `http://localhost:8025`)

Xem thêm tài liệu chi tiết tại [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 2. Chức năng đã hoàn thiện theo Use Case

- **Phân quyền 5 vai trò (Admin, GVHD, Trưởng nhóm, Thành viên, SV Cá nhân)** với JWT + RBAC Guard.
- **Tab View GVHD:** Phân loại lớp học phần và tách biệt danh sách **Đồ án Cá nhân** vs **Đồ án Nhóm**.
- **`UC-04` Quản lý Lịch hẹn:** Đặt lịch Online/Offline, xác nhận tham gia, đề xuất đổi lịch, GVHD duyệt/từ chối, tự động gửi email qua MailService & Cron Job nhắc lịch trước 24h.
- **`UC-07` Báo cáo Tuần (SVCN):** Ghi chú công việc đã làm/khó khăn/kế hoạch tuần tới, upload `.pdf/.docx/.zip` ≤ 50MB, GVHD duyệt, nhận xét và chấm điểm.
- **`UC-11` Tạo & Phân công Task:** Form tạo Task có validate deadline, độ ưu tiên, milestone, assignee, checklist và tệp đính kèm; broadcast Real-time.
- **`UC-12` Kéo - Thả Kanban Real-time:** `@dnd-kit` với Optimistic UI, Socket.io đồng bộ tức thì, phân quyền duyệt sang `Done` (chỉ Leader/GVHD), **Optimistic Locking (`version`)** tự rollback khi có xung đột `409 Conflict`, tự báo duyệt khi kéo sang `Review`.
- **Chat Real-time & Trung tâm Thông báo** tức thì qua WebSocket.
- **Dashboard Tiến độ & `Contribution %`** trực quan bằng biểu đồ Recharts.
- **Quản trị Hệ thống (Admin):** Quản lý người dùng, học phần, lớp đồ án và **Audit Log**.

---

## 3. Hướng dẫn Cài đặt & Chạy Local

### Bước 1: Khởi động PostgreSQL & Mailpit bằng Docker
```bash
docker compose up -d
```
- PostgreSQL chạy tại `localhost:5433` (`datn / datn_secret / datn_db`).
- Xem email gửi ra (UC-04) tại **Mailpit UI**: `http://localhost:8025`.

### Bước 2: Chạy Backend (port `4000`)
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
npm run prisma:seed
npm run start:dev
```
- API Base URL: `http://localhost:4000/api`
- Tài liệu **Swagger UI**: `http://localhost:4000/api/docs`

### Bước 3: Chạy Frontend (port `3000`)
```bash
cd frontend
npm install
npm run dev
```
- Mở trình duyệt tại `http://localhost:3000`.

---

## 4. Tài khoản Demo (Mật khẩu chung: `Password123!`)

| Vai trò | Email | Họ tên |
| :--- | :--- | :--- |
| **Quản trị viên (Admin)** | `admin@datn.edu.vn` | Quản trị viên Hệ thống |
| **Giảng viên hướng dẫn** | `gvhd@datn.edu.vn` | TS. Nguyễn Văn Minh |
| **Trưởng nhóm (Leader)** | `leader@datn.edu.vn` | Phạm Quang Huy |
| **Thành viên nhóm 1** | `member1@datn.edu.vn` | Nguyễn Thu Hà |
| **Thành viên nhóm 2** | `member2@datn.edu.vn` | Đỗ Tuấn Kiệt |
| **Sinh viên cá nhân 1** | `svcn1@datn.edu.vn` | Trần Minh Anh |
| **Sinh viên cá nhân 2** | `svcn2@datn.edu.vn` | Lê Hoàng Nam |

> Trên trang `/login` có sẵn các nút **đăng nhập nhanh 1-click** cho từng vai trò để kiểm thử đồng thời trên nhiều tab trình duyệt (ví dụ: mở Leader ở 1 tab và Member ở 1 tab để test kéo-thả Real-time & chống xung đột `UC-12`).
