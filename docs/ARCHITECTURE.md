# Kiến trúc Kỹ thuật — Hệ thống Quản lý & Giám sát Tiến độ Đồ án (DATN)

Tài liệu này tổng hợp kiến trúc được thiết kế bằng cách kết hợp ưu điểm từ các mô hình mã nguồn mở:
- **`mini-kanban-full-stack`**: NestJS + Prisma + Socket.io Gateway + `@dnd-kit` đồng bộ thời gian thực.
- **`jira-clone`**: Next.js App Router + Tailwind CSS + quy trình quản lý Task/Kanban hiện đại.
- **`Thesis_Management_System`**: Phân luồng học thuật Giảng viên hướng dẫn (GVHD) – Sinh viên cá nhân (SVCN) – Nhóm sinh viên.
- **`cal.com`**: Vòng đời đặt lịch hẹn, xác nhận tham gia và đề xuất đổi lịch (Reschedule).

---

## 1. Kiến trúc Tổng quan

- **Frontend (`frontend/`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v3, `@dnd-kit`, `recharts`, `socket.io-client`, `axios`, `sonner`, `lucide-react`.
- **Backend (`backend/`)**: NestJS 11, TypeScript, Prisma ORM 6 (`6.6.0`), Socket.io (`@nestjs/websockets`), `@nestjs/schedule` (Cron nhắc lịch), `@nestjs/swagger`, `bcryptjs`, `nodemailer`, `multer`.
- **Cơ sở dữ liệu**: PostgreSQL 16 (chạy qua Docker tại cổng `5433` để tránh xung đột với cổng `5432` trên máy host).
- **Email thử nghiệm**: Mailpit (SMTP `localhost:1025`, Web UI `http://localhost:8025`). Có thể chuyển sang Gmail SMTP qua biến môi trường.
- **Lưu trữ file báo cáo (`UC-07`)**: Lưu cục bộ trong `backend/uploads/` qua `StorageService` (kiểm tra định dạng `.pdf`, `.docx`, `.zip` và giới hạn `50MB`).

---

## 2. Sơ đồ Cơ sở dữ liệu (ERD — Mermaid)

```mermaid
erDiagram
  User ||--o{ ProjectClass : advises
  User ||--o{ Project : advises
  User ||--o{ ProjectMember : joins
  User ||--o{ Task : assigned_to
  User ||--o{ Task : creates
  User ||--o{ WeeklyReport : submits
  User ||--o{ Appointment : creates
  User ||--o{ Message : sends
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : performs

  Course ||--o{ ProjectClass : contains
  ProjectClass ||--o{ Project : groups

  Project ||--o{ ProjectMember : has
  Project ||--o{ Milestone : tracks
  Project ||--o{ Task : manages
  Project ||--o{ WeeklyReport : records
  Project ||--o{ Appointment : schedules
  Project ||--o{ Message : hosts

  Milestone ||--o{ Task : categorizes
  Task ||--o{ TaskChecklist : has
  Task ||--o{ Attachment : attaches
  Task ||--o{ Comment : discusses
  WeeklyReport ||--o{ Attachment : attaches
  WeeklyReport ||--o{ Comment : discusses
```

---

## 3. Ma trận Phân quyền (RBAC — 5 vai trò)

| Chức năng | Admin | GVHD | Trưởng nhóm (Leader) | Thành viên (Member) | SV Cá nhân (SVCN) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Quản lý tài khoản, học phần, lớp, Audit Log | ✓ | — | — | — | — |
| Xem Tab View Cá nhân / Nhóm theo lớp | ✓ | ✓ | — | — | — |
| Tạo đồ án & phân bổ thành viên | ✓ | ✓ | — | — | — |
| Quản lý thành viên Workspace nhóm | ✓ | ✓ | ✓ | — | — |
| Tạo & phân công Task (`UC-11`) | ✓ | ✓ | ✓ | ✓ | ✓ (xem/cập nhật) |
| Kéo Task `To Do ↔ In Progress → Review` (`UC-12`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Duyệt Task sang `Done` (`UC-12`) | ✓ | ✓ | ✓ | **✗ (403)** | — |
| Xóa Task | ✓ | ✓ | ✓ | — | — |
| Nộp báo cáo tuần (`UC-07`) | — | — | ✓ | — | ✓ |
| Duyệt / Chấm điểm báo cáo tuần | — | ✓ | — | — | — |
| Tạo lịch hẹn & Duyệt đề xuất đổi lịch (`UC-04`) | — | ✓ | — | — | — |
| Xác nhận / Đề xuất đổi lịch hẹn (`UC-04`) | — | — | ✓ | — | ✓ |
| Chat & Bình luận Real-time | ✓ | ✓ | ✓ | ✓ | ✓ |
| Xem Dashboard tiến độ & `% đóng góp` | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## 4. Cơ chế Chống xung đột Kéo-Thả Kanban (`UC-12` — Optimistic Locking)

Bảng `Task` có cột `version` (mặc định `1`).
1. Khi người dùng kéo thả thẻ Task, client cập nhật UI tạm thời (**Optimistic UI**) và gọi `PATCH /api/tasks/:id/move` kèm `{ status, position, expectedVersion }`.
2. Backend thực hiện cập nhật nguyên tử:
   ```ts
   prisma.task.updateMany({
     where: { id, version: expectedVersion },
     data: { status, position, version: { increment: 1 }, completedAt }
   });
   ```
3. Nếu `count === 0`, nghĩa là thẻ đã bị người dùng khác cập nhật/di chuyển cùng thời điểm → Backend trả về **`409 Conflict`** kèm `latestTask`. Frontend **rollback** thẻ về vị trí thực tế và hiển thị cảnh báo `"Dữ liệu vừa được cập nhật bởi người dùng khác"`.
4. Nếu thành công → Backend tính lại `progressPercent` của đồ án và phát sự kiện Socket.io `TASK_MOVED` tới toàn bộ client trong phòng `project:<projectId>`.
5. Nếu trạng thái đích là `REVIEW` → Backend tạo thông báo & phát `NOTIFICATION_NEW` đến **GVHD** và **Trưởng nhóm**.

---

## 5. Công thức Tính % Mức độ Đóng góp (`Contribution %`)

Mỗi công việc có trọng số theo mức độ ưu tiên:
- `LOW = 1`, `MEDIUM = 2`, `HIGH = 3`

Hệ số điểm theo trạng thái hoàn thành của từng Task gán cho thành viên:
- `DONE` đúng hạn (hoặc không có deadline): `1.0 × weight`
- `DONE` trễ hạn (`completedAt > deadline`): `0.7 × weight`
- `REVIEW`: `0.5 × weight`
- `IN_PROGRESS`: `0.2 × weight`
- `TODO`: `0.0`

$$\text{Contribution \%}_i = \frac{\text{score}_i}{\sum_j \text{score}_j} \times 100\%$$

---

## 6. Danh sách API & Sự kiện WebSocket Chính

### REST API (`/api`)
- **Auth**: `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- **Admin**: `GET/POST/PATCH /users`, `GET/POST /courses`, `GET/POST/PATCH /classes`, `GET /audit-logs`
- **Projects**: `GET/POST /projects`, `GET /projects/:id`, `POST/PATCH/DELETE /projects/:id/members`, `GET/POST /projects/:id/milestones`
- **Tasks (`UC-11`, `UC-12`)**: `GET/POST /projects/:projectId/tasks`, `PATCH/DELETE /tasks/:id`, `PATCH /tasks/:id/move`, `POST /tasks/:id/checklists`, `PATCH/DELETE /checklists/:id`, `POST /tasks/:id/comments`, `POST /tasks/:id/attachments`
- **Reports (`UC-07`)**: `GET/POST /projects/:projectId/reports`, `PATCH /reports/:id/review`
- **Appointments (`UC-04`)**: `GET/POST /appointments`, `PATCH /appointments/:id/confirm`, `PATCH /appointments/:id/reschedule`, `PATCH /appointments/:id/respond-reschedule`
- **Chat & Notifications**: `GET/POST /projects/:projectId/messages`, `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- **Analytics**: `GET /projects/:projectId/analytics`, `GET /analytics/overview`

### Socket.io Events
- Client → Server: `JOIN_PROJECT`, `LEAVE_PROJECT`
- Server → Client: `TASK_CREATED`, `TASK_MOVED`, `TASK_UPDATED`, `TASK_DELETED`, `MESSAGE_SENT`, `NOTIFICATION_NEW`
