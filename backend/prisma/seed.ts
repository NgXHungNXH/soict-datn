import {
  PrismaClient,
  SystemRole,
  ProjectType,
  ProjectCategory,
  MemberRole,
  TaskStatus,
  TaskPriority,
  ReportStatus,
  AppointmentMode,
  AppointmentStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding DATN database...');
  const passwordHash = await bcrypt.hash('Password123!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@datn.edu.vn' },
    update: {},
    create: {
      email: 'admin@datn.edu.vn',
      passwordHash,
      fullName: 'Quản trị viên Hệ thống',
      role: SystemRole.ADMIN,
    },
  });

  const advisor = await prisma.user.upsert({
    where: { email: 'gvhd@datn.edu.vn' },
    update: {},
    create: {
      email: 'gvhd@datn.edu.vn',
      passwordHash,
      fullName: 'TS. Nguyễn Văn Minh',
      role: SystemRole.ADVISOR,
    },
  });

  const svcn1 = await prisma.user.upsert({
    where: { email: 'svcn1@datn.edu.vn' },
    update: {},
    create: {
      email: 'svcn1@datn.edu.vn',
      passwordHash,
      fullName: 'Trần Minh Anh',
      studentCode: '21010001',
      role: SystemRole.STUDENT,
    },
  });

  const svcn2 = await prisma.user.upsert({
    where: { email: 'svcn2@datn.edu.vn' },
    update: {},
    create: {
      email: 'svcn2@datn.edu.vn',
      passwordHash,
      fullName: 'Lê Hoàng Nam',
      studentCode: '21010002',
      role: SystemRole.STUDENT,
    },
  });

  const leader = await prisma.user.upsert({
    where: { email: 'leader@datn.edu.vn' },
    update: {},
    create: {
      email: 'leader@datn.edu.vn',
      passwordHash,
      fullName: 'Phạm Quang Huy',
      studentCode: '21010010',
      role: SystemRole.STUDENT,
    },
  });

  const member1 = await prisma.user.upsert({
    where: { email: 'member1@datn.edu.vn' },
    update: {},
    create: {
      email: 'member1@datn.edu.vn',
      passwordHash,
      fullName: 'Nguyễn Thu Hà',
      studentCode: '21010011',
      role: SystemRole.STUDENT,
    },
  });

  const member2 = await prisma.user.upsert({
    where: { email: 'member2@datn.edu.vn' },
    update: {},
    create: {
      email: 'member2@datn.edu.vn',
      passwordHash,
      fullName: 'Đỗ Tuấn Kiệt',
      studentCode: '21010012',
      role: SystemRole.STUDENT,
    },
  });

  const course1 = await prisma.course.upsert({
    where: { code: 'IT4995' },
    update: {},
    create: {
      code: 'IT4995',
      name: 'Đồ án Tốt nghiệp (ĐATN)',
      semester: '20261',
      description: 'Học phần đồ án tốt nghiệp chuyên ngành Công nghệ Thông tin',
    },
  });

  const course2 = await prisma.course.upsert({
    where: { code: 'IT3180' },
    update: {},
    create: {
      code: 'IT3180',
      name: 'Nhập môn Công nghệ Phần mềm',
      semester: '20261',
      description: 'Học phần thực hành phát triển phần mềm theo nhóm Agile/Kanban',
    },
  });

  await prisma.course.upsert({
    where: { code: 'IT3150' },
    update: {},
    create: {
      code: 'IT3150',
      name: 'Project I',
      semester: '20261',
      description: 'Học phần Đồ án I (Project I)',
    },
  });

  await prisma.course.upsert({
    where: { code: 'IT3930' },
    update: {},
    create: {
      code: 'IT3930',
      name: 'Project II',
      semester: '20261',
      description: 'Học phần Đồ án II (Project II)',
    },
  });

  await prisma.course.upsert({
    where: { code: 'IT3940' },
    update: {},
    create: {
      code: 'IT3940',
      name: 'Project III',
      semester: '20261',
      description: 'Học phần Đồ án III (Project III)',
    },
  });

  let class1 = await prisma.projectClass.findFirst({
    where: { name: 'IT4995 - Nhóm HD TS. Minh (Kỳ 20261)', courseId: course1.id },
  });
  if (!class1) {
    class1 = await prisma.projectClass.create({
      data: {
        code: 'IT4995-01',
        name: 'IT4995 - Nhóm HD TS. Minh (Kỳ 20261)',
        courseId: course1.id,
        advisorId: advisor.id,
        defaultCategory: ProjectCategory.DATN,
      },
    });
  } else {
    class1 = await prisma.projectClass.update({
      where: { id: class1.id },
      data: { code: class1.code || 'IT4995-01', defaultCategory: ProjectCategory.DATN },
    });
  }

  let class2 = await prisma.projectClass.findFirst({
    where: { name: 'IT3180 - Lớp CNPM 01', courseId: course2.id },
  });
  if (!class2) {
    class2 = await prisma.projectClass.create({
      data: {
        code: 'IT3180-01',
        name: 'IT3180 - Lớp CNPM 01',
        courseId: course2.id,
        advisorId: advisor.id,
        defaultCategory: ProjectCategory.PROJECT_2,
      },
    });
  } else {
    class2 = await prisma.projectClass.update({
      where: { id: class2.id },
      data: { code: class2.code || 'IT3180-01', defaultCategory: ProjectCategory.PROJECT_2 },
    });
  }

  // Update existing sample group project to PROJECT_2 for category showcase
  await prisma.project.updateMany({
    where: { classId: class2.id, type: ProjectType.GROUP },
    data: { category: ProjectCategory.PROJECT_2 },
  });

  // Ensure idempotent ClassEnrollment records for seeded students
  const enrollmentPairs = [
    { classId: class1.id, studentId: svcn1.id },
    { classId: class1.id, studentId: svcn2.id },
    { classId: class2.id, studentId: leader.id },
    { classId: class2.id, studentId: member1.id },
    { classId: class2.id, studentId: member2.id },
  ];
  for (const pair of enrollmentPairs) {
    await prisma.classEnrollment.upsert({
      where: { classId_studentId: pair },
      update: {},
      create: pair,
    });
  }

  const now = new Date();
  const daysFromNow = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

  // Skip duplicating projects if already seeded
  const existingProjects = await prisma.project.count();
  if (existingProjects > 0) {
    console.log('Projects already exist, skipping sample content creation.');
    return;
  }

  // Individual Project 1
  const soloProject1 = await prisma.project.create({
    data: {
      title: 'Ứng dụng AI nhận diện bệnh lá cây qua ảnh chụp di động',
      description:
        'Xây dựng mô hình CNN/MobileNetV3 triển khai trên ứng dụng Web/PWA hỗ trợ chẩn đoán sớm bệnh lý cây trồng.',
      type: ProjectType.INDIVIDUAL,
      classId: class1.id,
      advisorId: advisor.id,
      progressPercent: 50,
      members: {
        create: [{ userId: svcn1.id, role: MemberRole.SOLO }],
      },
    },
  });

  // Individual Project 2
  const soloProject2 = await prisma.project.create({
    data: {
      title: 'Hệ thống gợi ý khóa học cá nhân hóa dựa trên LLM',
      description:
        'Phân tích lịch sử học tập và sở thích sinh viên để đề xuất lộ trình học tập tối ưu bằng kỹ thuật RAG.',
      type: ProjectType.INDIVIDUAL,
      classId: class1.id,
      advisorId: advisor.id,
      progressPercent: 33,
      members: {
        create: [{ userId: svcn2.id, role: MemberRole.SOLO }],
      },
    },
  });

  // Group Project
  const groupProject = await prisma.project.create({
    data: {
      title: 'Hệ thống Quản lý và Giám sát Tiến độ Đồ án Sinh viên',
      description:
        'Nền tảng Web hỗ trợ cả đồ án cá nhân và nhóm với bảng Kanban Real-time, đặt lịch hẹn tự động, nộp báo cáo tuần và thống kê mức đóng góp.',
      type: ProjectType.GROUP,
      classId: class2.id,
      advisorId: advisor.id,
      progressPercent: 37.5,
      members: {
        create: [
          { userId: leader.id, role: MemberRole.LEADER },
          { userId: member1.id, role: MemberRole.MEMBER },
          { userId: member2.id, role: MemberRole.MEMBER },
        ],
      },
    },
  });

  // Milestones for Group Project
  const ms1 = await prisma.milestone.create({
    data: {
      projectId: groupProject.id,
      title: 'Tuần 1-2: Phân tích & Thiết kế Hệ thống',
      dueDate: daysAgo(2),
    },
  });
  const ms2 = await prisma.milestone.create({
    data: {
      projectId: groupProject.id,
      title: 'Tuần 3-6: Xây dựng Backend & Kanban Real-time',
      dueDate: daysFromNow(14),
    },
  });
  const ms3 = await prisma.milestone.create({
    data: {
      projectId: groupProject.id,
      title: 'Tuần 7-10: Kiểm thử, Dashboard & Bảo vệ',
      dueDate: daysFromNow(35),
    },
  });

  // Group Project Kanban Tasks (8 tasks across 4 columns)
  const t1 = await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms1.id,
      title: 'Hoàn thiện sơ đồ Use Case & đặc tả UC-04, UC-07, UC-11, UC-12',
      description: 'Bổ sung đường nối cho tác nhân Sinh viên cá nhân và bảng dữ liệu Input/Output.',
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      position: 0,
      version: 2,
      deadline: daysAgo(3),
      completedAt: daysAgo(4),
      assigneeId: leader.id,
      creatorId: advisor.id,
      labels: ['docs', 'uml'],
    },
  });

  await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms1.id,
      title: 'Thiết kế ERD và khởi tạo Prisma Schema PostgreSQL',
      description: 'Đảm bảo các bảng hỗ trợ Optimistic Locking (`version`) và quan hệ chặt chẽ.',
      status: TaskStatus.DONE,
      priority: TaskPriority.HIGH,
      position: 1,
      version: 2,
      deadline: daysAgo(2),
      completedAt: daysAgo(2),
      assigneeId: member1.id,
      creatorId: leader.id,
      labels: ['database', 'backend'],
    },
  });

  await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms1.id,
      title: 'Xây dựng Wireframe màn hình Tab View GVHD & Kanban Board',
      description: 'Thiết kế giao diện sáng, rõ ràng theo phong cách SaaS hiện đại.',
      status: TaskStatus.DONE,
      priority: TaskPriority.MEDIUM,
      position: 2,
      version: 2,
      deadline: daysAgo(4),
      completedAt: daysAgo(1), // Done late to illustrate weighted score formula
      assigneeId: member2.id,
      creatorId: leader.id,
      labels: ['ui/ux'],
    },
  });

  const t4 = await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms2.id,
      title: 'Tích hợp Socket.io cho kéo - thả Kanban & chống xung đột UC-12',
      description: 'Triển khai Optimistic UI phía Frontend và xử lý 409 Conflict rollback.',
      status: TaskStatus.REVIEW,
      priority: TaskPriority.HIGH,
      position: 0,
      version: 3,
      deadline: daysFromNow(3),
      assigneeId: leader.id,
      creatorId: leader.id,
      labels: ['realtime', 'kanban'],
      checklists: {
        create: [
          { title: 'Cấu hình Socket.io Gateway xác thực JWT', isDone: true, position: 0 },
          { title: 'Broadcast sự kiện TASK_MOVED theo projectId', isDone: true, position: 1 },
          { title: 'Kiểm thử rollback khi 2 tab kéo cùng thẻ', isDone: false, position: 2 },
        ],
      },
      comments: {
        create: [
          {
            content: 'Em đã đẩy bản cập nhật xử lý version conflict lên Review, nhờ thầy xem giúp ạ!',
            authorId: leader.id,
          },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms2.id,
      title: 'Xây dựng API Quản lý Lịch hẹn & Email nhắc nhở (UC-04)',
      description: 'Tích hợp Nodemailer + Cron Job gửi mail nhắc trước 24h.',
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.HIGH,
      position: 0,
      version: 1,
      deadline: daysFromNow(5),
      assigneeId: member1.id,
      creatorId: leader.id,
      labels: ['backend', 'email'],
      checklists: {
        create: [
          { title: 'Luồng tạo lịch & gửi lời mời', isDone: true, position: 0 },
          { title: 'Luồng đề xuất đổi lịch & GVHD duyệt', isDone: false, position: 1 },
        ],
      },
    },
  });

  await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms2.id,
      title: 'Xây dựng màn hình Trao đổi Chat Real-time & Thông báo',
      description: 'Hiển thị chuông thông báo real-time và lịch sử tin nhắn trong Workspace.',
      status: TaskStatus.IN_PROGRESS,
      priority: TaskPriority.MEDIUM,
      position: 1,
      version: 1,
      deadline: daysFromNow(7),
      assigneeId: member2.id,
      creatorId: leader.id,
      labels: ['frontend', 'realtime'],
    },
  });

  await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms3.id,
      title: 'Hoàn thiện Dashboard Tiến độ & Biểu đồ % Đóng góp',
      description: 'Sử dụng Recharts hiển thị phân bố Task và xếp hạng đóng góp theo trọng số.',
      status: TaskStatus.TODO,
      priority: TaskPriority.MEDIUM,
      position: 0,
      version: 1,
      deadline: daysFromNow(18),
      assigneeId: member2.id,
      creatorId: leader.id,
      labels: ['analytics', 'frontend'],
    },
  });

  await prisma.task.create({
    data: {
      projectId: groupProject.id,
      milestoneId: ms3.id,
      title: 'Viết kịch bản kiểm thử End-to-End & chuẩn bị Slide bảo vệ',
      description: 'Demo kịch bản 3 tài khoản song song: GVHD, Leader, Member.',
      status: TaskStatus.TODO,
      priority: TaskPriority.LOW,
      position: 1,
      version: 1,
      deadline: daysFromNow(30),
      assigneeId: member1.id,
      creatorId: advisor.id,
      labels: ['testing', 'docs'],
    },
  });

  // Tasks for Solo Project 1
  await prisma.task.createMany({
    data: [
      {
        projectId: soloProject1.id,
        title: 'Thu thập và tiền xử lý bộ dữ liệu ảnh lá cây PlantVillage',
        description: 'Chọn 10 lớp bệnh phổ biến và cân bằng dữ liệu train/val/test.',
        status: TaskStatus.DONE,
        priority: TaskPriority.HIGH,
        position: 0,
        deadline: daysAgo(5),
        completedAt: daysAgo(6),
        assigneeId: svcn1.id,
        creatorId: advisor.id,
        labels: ['dataset'],
      },
      {
        projectId: soloProject1.id,
        title: 'Huấn luyện mô hình MobileNetV3 baseline',
        description: 'Mục tiêu độ chính xác validation >= 90%.',
        status: TaskStatus.IN_PROGRESS,
        priority: TaskPriority.HIGH,
        position: 0,
        deadline: daysFromNow(6),
        assigneeId: svcn1.id,
        creatorId: advisor.id,
        labels: ['ai', 'training'],
      },
    ],
  });

  // Tasks for Solo Project 2
  await prisma.task.createMany({
    data: [
      {
        projectId: soloProject2.id,
        title: 'Khảo sát tài liệu kiến trúc RAG & Vector DB',
        status: TaskStatus.DONE,
        priority: TaskPriority.MEDIUM,
        position: 0,
        deadline: daysAgo(4),
        completedAt: daysAgo(4),
        assigneeId: svcn2.id,
        creatorId: advisor.id,
        labels: ['research'],
      },
      {
        projectId: soloProject2.id,
        title: 'Xây dựng pipeline trích xuất metadata đề cương môn học',
        status: TaskStatus.TODO,
        priority: TaskPriority.HIGH,
        position: 0,
        deadline: daysFromNow(9),
        assigneeId: svcn2.id,
        creatorId: advisor.id,
        labels: ['backend', 'llm'],
      },
      {
        projectId: soloProject2.id,
        title: 'Đánh giá độ chính xác gợi ý bằng Precision@5',
        status: TaskStatus.TODO,
        priority: TaskPriority.MEDIUM,
        position: 1,
        deadline: daysFromNow(20),
        assigneeId: svcn2.id,
        creatorId: advisor.id,
        labels: ['evaluation'],
      },
    ],
  });

  // Weekly Reports for Solo Projects
  await prisma.weeklyReport.create({
    data: {
      projectId: soloProject1.id,
      authorId: svcn1.id,
      weekNumber: 1,
      workDone: 'Đã thu thập 12.000 ảnh từ PlantVillage và chuẩn hóa kích thước 224x224.',
      issues: 'Một số lớp bệnh hiếm có số lượng ảnh hơi ít.',
      nextPlan: 'Áp dụng Data Augmentation và huấn luyện baseline MobileNetV3.',
      status: ReportStatus.APPROVED,
      advisorFeedback: 'Tiến độ tốt. Nên ghi rõ tỷ lệ chia tập train/val/test ở báo cáo tuần 2.',
      score: 9.0,
      submittedAt: daysAgo(7),
      reviewedAt: daysAgo(6),
    },
  });

  await prisma.weeklyReport.create({
    data: {
      projectId: soloProject1.id,
      authorId: svcn1.id,
      weekNumber: 2,
      workDone: 'Đã chạy xong 15 epochs đầu tiên trên Colab, val accuracy đạt 88.4%.',
      issues: 'Overfitting nhẹ sau epoch 10, đang thử thêm Dropout.',
      nextPlan: 'Tinh chỉnh hyperparameter và xuất mô hình ONNX để thử nghiệm trên web.',
      status: ReportStatus.SUBMITTED,
      submittedAt: daysAgo(1),
    },
  });

  await prisma.weeklyReport.create({
    data: {
      projectId: soloProject2.id,
      authorId: svcn2.id,
      weekNumber: 1,
      workDone: 'Tổng hợp 5 bài báo về RAG cho hệ thống gợi ý giáo dục và chọn ChromaDB.',
      issues: 'Chưa chốt format chuẩn để embedding đề cương môn học.',
      nextPlan: 'Hoàn thiện script tiền xử lý đề cương và dựng prototype API.',
      status: ReportStatus.SUBMITTED,
      submittedAt: daysAgo(1),
    },
  });

  // Appointments
  await prisma.appointment.create({
    data: {
      projectId: groupProject.id,
      creatorId: advisor.id,
      title: 'Họp duyệt Kanban Real-time & rà soát tiến độ Tuần 3',
      startTime: daysFromNow(2),
      endTime: new Date(daysFromNow(2).getTime() + 60 * 60 * 1000),
      mode: AppointmentMode.ONLINE,
      locationOrLink: 'https://meet.google.com/datn-group-01',
      notes: 'Nhóm chuẩn bị demo kéo-thả trên 2 trình duyệt song song.',
      status: AppointmentStatus.CONFIRMED,
    },
  });

  await prisma.appointment.create({
    data: {
      projectId: soloProject1.id,
      creatorId: advisor.id,
      title: 'Tư vấn 1-1: Đánh giá kết quả huấn luyện MobileNetV3',
      startTime: daysFromNow(1),
      endTime: new Date(daysFromNow(1).getTime() + 45 * 60 * 1000),
      mode: AppointmentMode.OFFLINE,
      locationOrLink: 'Phòng B1-405, Tòa nhà Công nghệ',
      notes: 'Mang theo notebook kết quả confusion matrix.',
      status: AppointmentStatus.PENDING,
    },
  });

  await prisma.appointment.create({
    data: {
      projectId: soloProject2.id,
      creatorId: advisor.id,
      title: 'Tư vấn 1-1: Chốt schema Vector DB',
      startTime: daysFromNow(3),
      mode: AppointmentMode.ONLINE,
      locationOrLink: 'https://meet.google.com/datn-solo-02',
      status: AppointmentStatus.RESCHEDULE_REQUESTED,
      proposedTime: daysFromNow(4),
      rescheduleReason: 'Em có lịch thi giữa kỳ môn An toàn thông tin vào khung giờ cũ ạ.',
    },
  });

  // Chat Messages
  await prisma.message.createMany({
    data: [
      {
        projectId: groupProject.id,
        senderId: advisor.id,
        content: 'Chào cả nhóm, tuần này tập trung hoàn thiện luồng đồng bộ Kanban UC-12 nhé.',
        createdAt: daysAgo(2),
      },
      {
        projectId: groupProject.id,
        senderId: leader.id,
        content: 'Dạ vâng ạ, em đã triển khai Optimistic Locking bằng trường version trong Prisma rồi ạ.',
        createdAt: daysAgo(1),
      },
      {
        projectId: groupProject.id,
        senderId: member1.id,
        content: 'Em đang tích hợp MailService với Mailpit để test email nhắc lịch UC-04!',
        createdAt: new Date(now.getTime() - 4 * 60 * 60 * 1000),
      },
    ],
  });

  // Notifications
  await prisma.notification.createMany({
    data: [
      {
        userId: advisor.id,
        title: 'Báo cáo tuần mới cần duyệt',
        body: 'Trần Minh Anh đã nộp Báo cáo Tuần 2 cho đề tài nhận diện bệnh lá cây.',
        type: 'REPORT_SUBMITTED',
        link: `/projects/${soloProject1.id}`,
      },
      {
        userId: advisor.id,
        title: 'Task chờ kiểm duyệt (Review)',
        body: 'Phạm Quang Huy đã chuyển task "Tích hợp Socket.io cho kéo - thả Kanban" sang Review.',
        type: 'TASK_REVIEW',
        link: `/projects/${groupProject.id}`,
      },
      {
        userId: advisor.id,
        title: 'Yêu cầu đổi lịch hẹn',
        body: 'Lê Hoàng Nam đề xuất đổi lịch "Tư vấn 1-1: Chốt schema Vector DB".',
        type: 'APPOINTMENT_RESCHEDULE',
        link: '/appointments',
      },
      {
        userId: leader.id,
        title: 'Lịch hẹn đã được xác nhận',
        body: 'Cuộc họp "Họp duyệt Kanban Real-time & rà soát tiến độ Tuần 3" đã được đồng bộ lên Lịch.',
        type: 'APPOINTMENT_CONFIRMED',
        link: `/projects/${groupProject.id}`,
      },
      {
        userId: svcn1.id,
        title: 'Lời mời lịch hẹn mới',
        body: 'TS. Nguyễn Văn Minh đã tạo lịch hẹn tư vấn 1-1 tại Phòng B1-405.',
        type: 'APPOINTMENT_CREATED',
        link: `/projects/${soloProject1.id}`,
      },
    ],
  });

  // Audit Logs
  await prisma.auditLog.createMany({
    data: [
      {
        actorId: admin.id,
        action: 'SEED_SYSTEM',
        entityType: 'System',
        metadata: { note: 'Khởi tạo dữ liệu mẫu học kỳ 20261' },
      },
      {
        actorId: advisor.id,
        action: 'CREATE_PROJECT',
        entityType: 'Project',
        entityId: groupProject.id,
        metadata: { title: groupProject.title, type: 'GROUP' },
      },
      {
        actorId: leader.id,
        action: 'MOVE_TASK_TO_REVIEW',
        entityType: 'Task',
        entityId: t4.id,
        metadata: { title: t4.title, from: 'IN_PROGRESS', to: 'REVIEW' },
      },
      {
        actorId: advisor.id,
        action: 'APPROVE_TASK',
        entityType: 'Task',
        entityId: t1.id,
        metadata: { title: t1.title, status: 'DONE' },
      },
    ],
  });

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
