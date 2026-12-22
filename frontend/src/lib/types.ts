export type SystemRole = 'ADMIN' | 'ADVISOR' | 'STUDENT';
export type ProjectType = 'INDIVIDUAL' | 'GROUP';
export type ProjectCategory = 'PROJECT_1' | 'PROJECT_2' | 'PROJECT_3' | 'DATN' | 'BAI_TAP_LON';
export type MemberRole = 'SOLO' | 'LEADER' | 'MEMBER';
export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type ReportStatus = 'SUBMITTED' | 'APPROVED' | 'REVISION_REQUESTED';
export type AppointmentMode = 'ONLINE' | 'OFFLINE';
export type AppointmentStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'RESCHEDULE_REQUESTED'
  | 'CANCELLED'
  | 'COMPLETED';
export type ClassPhase = 'EXERCISES' | 'TOPIC_REGISTRATION' | 'IN_PROGRESS';
export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type ClassNoticeType = 'SUBMISSION_REQ' | 'MATERIAL';

export interface ClassNoticeSubmission {
  id: string;
  noticeId: string;
  projectId?: string | null;
  studentId: string;
  content?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  submittedAt: string;
  student: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email'>;
  project?: { id: string; title: string; type: ProjectType } | null;
}

export interface ClassNotice {
  id: string;
  classId: string;
  projectId?: string | null;
  creatorId: string;
  type: ClassNoticeType;
  title: string;
  content?: string | null;
  dueDate?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  createdAt: string;
  creator?: Pick<User, 'id' | 'fullName'>;
  project?: { id: string; title: string; type: ProjectType } | null;
  submissions: ClassNoticeSubmission[];
  _count?: { submissions: number };
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  studentCode?: string | null;
  role: SystemRole;
  avatarUrl?: string | null;
  isActive?: boolean;
  mustChangePassword?: boolean;
  createdAt?: string;
  memberships?: { projectId: string; role: MemberRole }[];
}

export interface Course {
  id: string;
  code: string;
  name: string;
  semester: string;
  description?: string | null;
  _count?: { classes: number };
}

export interface ProjectClass {
  id: string;
  code?: string | null;
  name: string;
  semester?: string;
  courseId: string;
  advisorId: string;
  defaultCategory?: ProjectCategory;
  phase?: ClassPhase;
  topicsPublished?: boolean;
  course: Course;
  advisor?: Pick<User, 'id' | 'fullName' | 'email'>;
  _count?: {
    projects: number;
    enrollments?: number;
    assignments?: number;
    topicProposals?: number;
    registrations?: number;
  };
}

export interface AssignmentSubmission {
  id: string;
  assignmentId: string;
  studentId: string;
  content?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  score?: number | null;
  advisorComment?: string | null;
  submittedAt: string;
  gradedAt?: string | null;
  student: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email'>;
}

export interface ClassAssignment {
  id: string;
  classId: string;
  creatorId: string;
  title: string;
  description?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  dueDate?: string | null;
  maxScore: number;
  createdAt: string;
  creator?: Pick<User, 'id' | 'fullName'>;
  submissions: AssignmentSubmission[];
  _count?: { submissions: number };
}

export interface TopicProposal {
  id: string;
  classId: string;
  title: string;
  description?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  suggestedType?: ProjectType | null;
  maxSlots: number;
  isPublished: boolean;
  createdAt: string;
  approvedCount: number;
  pendingCount: number;
  remainingSlots: number;
}

export interface TopicRegistration {
  id: string;
  classId: string;
  submittedById: string;
  topicProposalId?: string | null;
  isCustomTopic: boolean;
  title: string;
  description?: string | null;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  projectType: ProjectType;
  memberIds: string[];
  leaderId?: string | null;
  status: RegistrationStatus;
  advisorComment?: string | null;
  projectId?: string | null;
  createdAt: string;
  reviewedAt?: string | null;
  submittedBy: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email'>;
  topicProposal?: { id: string; title: string } | null;
  project?: {
    id: string;
    title: string;
    type: ProjectType;
    category: ProjectCategory;
    progressPercent: number;
  } | null;
  members?: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email'>[];
}

export interface ClassWorkspaceResponse {
  projectClass: ProjectClass;
  isAdvisor: boolean;
  enrolledStudents: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email'>[];
  approvedProjects: Project[];
}

export interface ManagedStudentAssignment {
  projectId: string;
  title: string;
  type: ProjectType;
  category: ProjectCategory;
  memberRole: MemberRole;
  progressPercent: number;
  processScore?: number | null;
  finalScore?: number | null;
  totalScore?: number | null;
  gradeComment?: string | null;
}

export interface ManagedStudentRow {
  enrollmentId: string;
  classId: string;
  classCode: string;
  className: string;
  defaultCategory?: ProjectCategory;
  courseCode: string;
  courseName: string;
  student: Pick<User, 'id' | 'fullName' | 'studentCode' | 'email' | 'isActive'>;
  assignedProjects: ManagedStudentAssignment[];
  processScore?: number | null;
  finalScore?: number | null;
  totalScore?: number | null;
  createdAt: string;
}

export interface ManagedStudentsResponse {
  classes: ProjectClass[];
  students: ManagedStudentRow[];
  existingGroupProjects: {
    id: string;
    title: string;
    classId: string;
    category: ProjectCategory;
    memberCount: number;
  }[];
}

export interface ImportExcelResult {
  totalRows: number;
  processedRows: number;
  createdClasses: number;
  classesAffected: { id: string; code: string; name: string }[];
  createdStudents: number;
  existingStudents: number;
  enrolledCount: number;
  defaultPassword: string;
  errors: { row: number; message: string }[];
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
  user: Pick<User, 'id' | 'fullName' | 'email' | 'studentCode' | 'role'>;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  dueDate: string;
  _count?: { tasks: number };
}

export interface Project {
  id: string;
  title: string;
  description?: string | null;
  type: ProjectType;
  category: ProjectCategory;
  classId: string;
  advisorId: string;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
  projectClass: ProjectClass;
  advisor: Pick<User, 'id' | 'fullName' | 'email'>;
  members: ProjectMember[];
  milestones?: Milestone[];
  _count?: {
    tasks: number;
    weeklyReports: number;
    appointments: number;
  };
}

export interface TaskChecklist {
  id: string;
  taskId: string;
  title: string;
  isDone: boolean;
  position: number;
}

export interface Attachment {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  createdAt: string;
}

export interface Comment {
  id: string;
  content: string;
  createdAt: string;
  author: Pick<User, 'id' | 'fullName' | 'role'>;
}

export interface Task {
  id: string;
  projectId: string;
  milestoneId?: string | null;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  position: number;
  version: number;
  deadline?: string | null;
  completedAt?: string | null;
  assigneeId?: string | null;
  creatorId: string;
  labels: string[];
  createdAt: string;
  updatedAt: string;
  assignee?: Pick<User, 'id' | 'fullName' | 'email' | 'studentCode'> | null;
  creator?: Pick<User, 'id' | 'fullName' | 'email' | 'role'>;
  milestone?: Pick<Milestone, 'id' | 'title' | 'dueDate'> | null;
  checklists: TaskChecklist[];
  attachments: Attachment[];
  comments: Comment[];
}

export interface WeeklyReport {
  id: string;
  projectId: string;
  authorId: string;
  weekNumber: number;
  workDone: string;
  issues?: string | null;
  nextPlan?: string | null;
  status: ReportStatus;
  advisorFeedback?: string | null;
  score?: number | null;
  submittedAt: string;
  reviewedAt?: string | null;
  author: Pick<User, 'id' | 'fullName' | 'email' | 'studentCode'>;
  attachments: Attachment[];
  comments?: Comment[];
}

export interface Appointment {
  id: string;
  projectId?: string | null;
  classId?: string | null;
  creatorId: string;
  title: string;
  startTime: string;
  endTime?: string | null;
  mode: AppointmentMode;
  locationOrLink: string;
  notes?: string | null;
  status: AppointmentStatus;
  proposedTime?: string | null;
  rescheduleReason?: string | null;
  reminderSent: boolean;
  project?: {
    id: string;
    title: string;
    type: ProjectType;
    advisor?: Pick<User, 'id' | 'fullName' | 'email'>;
    members?: ProjectMember[];
  } | null;
  projectClass?: {
    id: string;
    code?: string | null;
    name: string;
    semester?: string;
  } | null;
  creator?: Pick<User, 'id' | 'fullName' | 'email'>;
}

export interface ChatMessage {
  id: string;
  projectId: string;
  senderId: string;
  content: string;
  fileName?: string | null;
  fileUrl?: string | null;
  fileSize?: number | null;
  readBy?: { id: string; fullName: string }[];
  createdAt: string;
  sender: Pick<User, 'id' | 'fullName' | 'email' | 'role'>;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  body: string;
  type: string;
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: any;
  createdAt: string;
  actor?: Pick<User, 'id' | 'fullName' | 'email' | 'role'> | null;
}

export interface ProjectAnalytics {
  projectId: string;
  progressPercent: number;
  totalTasks: number;
  statusBreakdown: Record<TaskStatus, number>;
  contributions: {
    userId: string;
    fullName: string;
    studentCode: string | null;
    role: string;
    tasksAssigned: number;
    tasksDone: number;
    tasksOnTime: number;
    score: number;
    contributionPercent: number;
  }[];
  totalScore: number;
  reportCount: number;
  approvedReports: number;
}
