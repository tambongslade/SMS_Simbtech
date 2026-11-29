import {
  HomeIcon,
  SparklesIcon,
  UserGroupIcon,
  UserPlusIcon,
  BellIcon,
  BellAlertIcon,
  DocumentChartBarIcon,
  BookOpenIcon,
  CurrencyDollarIcon,
  ClipboardDocumentListIcon,
  AcademicCapIcon,
  CalendarIcon,
  Cog6ToothIcon,
  ClipboardDocumentCheckIcon,
  BuildingLibraryIcon,
  ArchiveBoxIcon,
  ChevronRightIcon,
  CalendarDaysIcon,
  UsersIcon,
  MegaphoneIcon,
  ClockIcon,
  BanknotesIcon,
  ReceiptRefundIcon,
  ChartBarIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  ShieldExclamationIcon,
  DocumentTextIcon,
  FolderOpenIcon,
  ChatBubbleLeftRightIcon,
  ScaleIcon,
  EnvelopeIcon,
  CameraIcon,
  VideoCameraIcon,
} from '@heroicons/react/24/outline';
import type { QuickAction, QuickActionColor } from '@/components/dashboard/QuickActionGrid';

export interface MenuItem {
  icon: React.ForwardRefExoticComponent<Omit<React.SVGProps<SVGSVGElement>, 'ref'> & { title?: string | undefined; titleId?: string | undefined } & React.RefAttributes<SVGSVGElement>>;
  label: string;
  href: string;
  subItems?: MenuItem[];
  navigates?: boolean;
}

// Teachers Attendance Overview: the Super Manager, every Dean of Discipline (the server
// only gives a dean their own sector) and these named accounts, who see every sector
// (matched by email, which is the same on the school and online servers).
// The backend enforces the same rule.
export const TEACHER_OVERVIEW_EMAILS = ['pewingh@gmail.com'];
export const isTeacherOverviewHref = (href: string) => /\/teachers-attendance-overview\/?$/.test(href);
export const canSeeTeacherOverview = (email?: string | null) =>
  !!email && TEACHER_OVERVIEW_EMAILS.includes(email.trim().toLowerCase());

/** Drops the Teachers Attendance Overview entry for everyone but the Super Manager, the deans and the named accounts. */
export function hideRestrictedMenuItems(items: MenuItem[], roleKey: string | null | undefined, email?: string | null): MenuItem[] {
  if (roleKey === 'super-manager' || roleKey === 'dean-of-discipline' || canSeeTeacherOverview(email)) return items;
  return items
    .filter(item => !isTeacherOverviewHref(item.href))
    .map(item => (item.subItems ? { ...item, subItems: item.subItems.filter(sub => !isTeacherOverviewHref(sub.href)) } : item));
}

export type RoleKey =
  | 'principal'
  | 'bursar'
  | 'discipline-master'
  | 'senior-discipline-master'
  | 'dean-of-discipline'
  | 'discipline-coordinator'
  | 'dean-of-studies'
  | 'fee-auditor'
  | 'secretary'
  | 'nurse'
  | 'hod'
  | 'parent-student'
  | 'super-manager'
  | 'guidancecounselor'
  | 'teacher'
  | 'vice-principal'
  | 'manager'
  | 'controller';

export type MenuItemsStructure = Record<RoleKey, MenuItem[]>;

export const menuItems: MenuItemsStructure = {
  principal: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/principal' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: UserGroupIcon, label: 'Students', href: '/dashboard/principal/students' },
    { icon: UsersIcon, label: 'Enrollment', href: '/dashboard/principal/enrollment' },
    { icon: UserGroupIcon, label: 'Personnel', href: '/dashboard/principal/personnel-management' },
    { icon: AcademicCapIcon, label: 'Teacher Management', href: '/dashboard/principal/teacher-management' },
    { icon: BanknotesIcon, label: 'Expense Requisition', href: '/dashboard/principal/finance-requests' },
    { icon: ReceiptRefundIcon, label: 'Expenditures', href: '/dashboard/principal/expenditures' },
    { icon: CurrencyDollarIcon, label: 'Fee Defaulters', href: '/dashboard/principal/defaulters' },
    { icon: ClipboardDocumentCheckIcon, label: 'Roll Call', href: '/dashboard/principal/dm-roll-call' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Roll Calls', href: '/dashboard/principal/teacher-roll-calls' },
    { icon: ClockIcon, label: 'Teacher Attendance', href: '/dashboard/principal/teacher-attendance' },
    { icon: ExclamationTriangleIcon, label: 'Warnings & Summons', href: '/dashboard/principal/warnings-summons' },
    { icon: ExclamationTriangleIcon, label: 'Class Absences', href: '/dashboard/principal/absences' },
    { icon: ShieldExclamationIcon, label: 'Disciplinary Actions', href: '/dashboard/principal/disciplinary-actions' },
    { icon: CalendarIcon, label: 'Saturday Punishments', href: '/dashboard/principal/punishments' },
    { icon: ArchiveBoxIcon, label: 'Broken Property', href: '/dashboard/principal/broken-property' },
    { icon: DocumentChartBarIcon, label: 'Report Requests', href: '/dashboard/principal/report-requests' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/principal/seized-items' },
    { icon: CalendarDaysIcon, label: 'Examination Structure', href: '/dashboard/principal/examination-structure' },
    { icon: CalendarIcon, label: 'Timetable Management', href: '/dashboard/principal/timetable' },
    { icon: DocumentChartBarIcon, label: 'Report Card Management', href: '/dashboard/principal/report-card-management' },
    { icon: ChartBarIcon, label: 'Results', href: '/dashboard/principal/results' },
    { icon: ClipboardDocumentListIcon, label: 'Mark Sheet', href: '/dashboard/principal/marksheet' },
    { icon: ArrowPathIcon, label: 'Promotion', href: '/dashboard/principal/promotion' },
    { icon: BookOpenIcon, label: 'Schemes of Work', href: '/dashboard/principal/schemes-of-work' },
    { icon: ClipboardDocumentCheckIcon, label: 'Logbook Review', href: '/dashboard/principal/teacher-logbook' },
    { icon: ClipboardDocumentCheckIcon, label: 'Fee Audit', href: '/dashboard/principal/fee-comparison' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/principal/overview' },
    { icon: ChartBarIcon, label: 'Statistics', href: '/dashboard/principal/statistics' },
  ],
  bursar: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/bursar' },
    { icon: CurrencyDollarIcon, label: 'Fee Management', href: '/dashboard/bursar/fee-management' },
    { icon: BanknotesIcon, label: 'Fee Items', href: '/dashboard/bursar/fee-items' },
    { icon: ClipboardDocumentCheckIcon, label: 'GCE Registration', href: '/dashboard/bursar/gce-registration' },
    { icon: ReceiptRefundIcon, label: 'Overpayments & Refunds', href: '/dashboard/bursar/overpayments' },
    { icon: BanknotesIcon, label: 'Expense Requisition', href: '/dashboard/bursar/finance-requests' },
    { icon: ReceiptRefundIcon, label: 'Expenditures', href: '/dashboard/bursar/expenditures' },
    { icon: ClipboardDocumentListIcon, label: 'Broken Property', href: '/dashboard/bursar/broken-property' },
    { icon: UserPlusIcon, label: 'Student Registration', href: '/dashboard/bursar/student-registration' },
    { icon: UsersIcon, label: 'Enrollment', href: '/dashboard/bursar/enrollment' },
    { icon: DocumentChartBarIcon, label: 'Report Card Readiness', href: '/dashboard/bursar/report-card-readiness' },
    { icon: ChartBarIcon, label: 'Fee Statistics', href: '/dashboard/bursar/fee-statistics' },
    { icon: CurrencyDollarIcon, label: 'Fee Defaulters', href: '/dashboard/bursar/defaulters' },
    { icon: EnvelopeIcon, label: 'Parent Mailing', href: '/dashboard/parent-mailing' },
    { icon: DocumentTextIcon, label: 'Forms', href: '/dashboard/bursar/forms' },
    { icon: DocumentChartBarIcon, label: 'Financial Reports', href: '/dashboard/bursar/reports' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/bursar/overview' },
  ],
  'discipline-master': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/discipline-master' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: ClockIcon, label: 'Roll Call', href: '/dashboard/discipline-master/dm-roll-call' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Attendance', href: '/dashboard/discipline-master/teacher-attendance' },
    { icon: BellIcon, label: 'Warnings & Summons', href: '/dashboard/discipline-master/warnings-summons' },
    { icon: ExclamationTriangleIcon, label: 'Class Absences', href: '/dashboard/discipline-master/absences' },
    { icon: ClipboardDocumentListIcon, label: 'Attendance & Lateness', href: '/dashboard/discipline-master/attendance' },
    { icon: CalendarDaysIcon, label: 'Saturday Punishments', href: '/dashboard/discipline-master/punishments' },
    { icon: BanknotesIcon, label: 'Broken Property', href: '/dashboard/discipline-master/broken-property' },
    { icon: ClipboardDocumentListIcon, label: 'Disciplinary Actions', href: '/dashboard/discipline-master/disciplinary-actions' },
    { icon: DocumentChartBarIcon, label: 'Report Requests', href: '/dashboard/discipline-master/report-requests' },
    { icon: UserGroupIcon, label: 'Student Profiles', href: '/dashboard/discipline-master/students' },
    { icon: CurrencyDollarIcon, label: 'Owing Fees', href: '/dashboard/discipline-master/owing-fees' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/discipline-master/seized-items' },
    { icon: DocumentChartBarIcon, label: 'Reports', href: '/dashboard/discipline-master/reports' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/discipline-master/overview' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/discipline-master/finance-requests' },
  ],
  hod: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/hod' },
    { icon: UserGroupIcon, label: 'Department Staff', href: '/dashboard/hod/staff' },
    { icon: CalendarIcon, label: 'Period Tracking', href: '/dashboard/hod/periods' },
    { icon: AcademicCapIcon, label: 'Curriculum', href: '/dashboard/hod/curriculum' },
    { icon: BookOpenIcon, label: 'Schemes of Work', href: '/dashboard/hod/schemes-of-work' },
    { icon: ClipboardDocumentCheckIcon, label: 'Logbook Review', href: '/dashboard/hod/teacher-logbook' },
    { icon: DocumentChartBarIcon, label: 'Performance', href: '/dashboard/hod/performance' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/hod/overview' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/hod/finance-requests' },
  ],
  'parent-student': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/parent-student' },
    { icon: UserGroupIcon, label: 'My Children', href: '/dashboard/parent-student/children' },
    { icon: DocumentChartBarIcon, label: 'Results & Report Cards', href: '/dashboard/parent-student/child-snapshot' },
    { icon: BanknotesIcon, label: 'My Payments', href: '/dashboard/parent-student/payments' },
    { icon: DocumentChartBarIcon, label: 'Analytics', href: '/dashboard/parent-student/analytics' },
    { icon: Cog6ToothIcon, label: 'Settings', href: '/dashboard/parent-student/settings' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/parent-student/overview' },
  ],
  'super-manager': [
    { label: 'Menu', href: '/dashboard/super-manager', icon: HomeIcon },
    { label: 'Ask (AI)', href: '/dashboard/super-manager/ask', icon: SparklesIcon },
    {
      label: 'Personnel Management', href: '/dashboard/super-manager/personnel-management', icon: UserGroupIcon, navigates: true, subItems: [
        { label: 'All Personnel', href: '/dashboard/super-manager/personnel-management', icon: ChevronRightIcon },
        { label: 'Vice Principals', href: '/dashboard/super-manager/vice-principal-management', icon: ChevronRightIcon },
        { label: 'Discipline Masters', href: '/dashboard/super-manager/discipline-master-management', icon: ChevronRightIcon },
        { label: 'Teachers', href: '/dashboard/super-manager/teacher-management', icon: ChevronRightIcon },
        { label: 'Parents', href: '/dashboard/super-manager/parents-management', icon: ChevronRightIcon },
        { label: 'Bursars', href: '/dashboard/super-manager/bursar-management', icon: ChevronRightIcon },
        { label: 'Guidance Counselors', href: '/dashboard/super-manager/guidance-counselor-management', icon: ChevronRightIcon },
      ]
    },
    { label: 'Classes & Subclasses', href: '/dashboard/super-manager/classes', icon: BuildingLibraryIcon },
    { label: 'Student Management', href: '/dashboard/super-manager/student-management', icon: UsersIcon },
    { label: 'Enrollment', href: '/dashboard/super-manager/enrollment', icon: UsersIcon },
    { label: 'Subject Management', href: '/dashboard/super-manager/subject-management', icon: BookOpenIcon },
    { label: 'Fees Management', href: '/dashboard/super-manager/fees-management', icon: CurrencyDollarIcon },
    { label: 'Fee Audit & Control', href: '/dashboard/super-manager/fee-comparison', icon: ClipboardDocumentCheckIcon },
    { label: 'Fee Defaulters', href: '/dashboard/super-manager/defaulters', icon: CurrencyDollarIcon },
    { label: 'Text Messages (SMS)', href: '/dashboard/super-manager/sms', icon: ChatBubbleLeftRightIcon },
    { label: 'Expense Requisition', href: '/dashboard/super-manager/finance-requests', icon: BanknotesIcon },
    { label: 'Salary Management', href: '/dashboard/super-manager/salaries', icon: BanknotesIcon },
    { label: 'Expenditures', href: '/dashboard/super-manager/expenditures', icon: ReceiptRefundIcon },
    { label: 'Discipline Overview', href: '/dashboard/super-manager/discipline-overview', icon: ClipboardDocumentListIcon },
    { label: 'Discipline Issues', href: '/dashboard/super-manager/discipline-issues', icon: ClipboardDocumentListIcon },
    { label: 'Class Absences', href: '/dashboard/super-manager/absences', icon: ExclamationTriangleIcon },
    { label: 'Roll Call', href: '/dashboard/super-manager/dm-roll-call', icon: ClockIcon },
    { label: 'Teachers Attendance Overview', href: '/dashboard/super-manager/teachers-attendance-overview', icon: CalendarDaysIcon },
    { label: 'Warnings & Summons', href: '/dashboard/super-manager/warnings-summons', icon: BellIcon },
    { label: 'Disciplinary Actions', href: '/dashboard/super-manager/disciplinary-actions', icon: ShieldExclamationIcon },
    { label: 'Saturday Punishments', href: '/dashboard/super-manager/punishments', icon: CalendarDaysIcon },
    { label: 'Seized Items', href: '/dashboard/super-manager/seized-items', icon: ArchiveBoxIcon },
    { label: 'Report Requests', href: '/dashboard/super-manager/report-requests', icon: DocumentChartBarIcon },
    { label: 'Examination Structure', href: '/dashboard/super-manager/examination-structure', icon: CalendarDaysIcon },
    { label: 'Marks Management', href: '/dashboard/super-manager/marks-management', icon: ClipboardDocumentCheckIcon },
    { label: 'Report Card Generation', href: '/dashboard/super-manager/report-card-generation', icon: DocumentChartBarIcon },
    { label: 'Results', href: '/dashboard/super-manager/results', icon: ChartBarIcon },
    { label: 'Promotion', href: '/dashboard/super-manager/promotion', icon: ArrowPathIcon },
    { label: 'Academic Year', href: '/dashboard/super-manager/academic-years', icon: CalendarIcon },
    { label: 'Timetable Management', href: '/dashboard/super-manager/timetable', icon: CalendarIcon },
    { label: 'School Bell', href: '/dashboard/super-manager/school-bell', icon: BellAlertIcon },
    { label: 'Cameras', href: '/dashboard/cameras', icon: VideoCameraIcon },
    { label: 'Communication', href: '/dashboard/super-manager/communication', icon: MegaphoneIcon },
    { label: 'Settings', href: '/dashboard/super-manager/settings', icon: Cog6ToothIcon },
    { label: 'Data Sync', href: '/dashboard/super-manager/data-sync', icon: ArrowPathIcon },
    { label: 'Sync Status', href: '/dashboard/super-manager/sync-status', icon: ArrowPathIcon },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/super-manager/overview' },
    { icon: ChartBarIcon, label: 'Statistics', href: '/dashboard/super-manager/statistics' },
  ],
  guidancecounselor: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/guidance-counselor' },
    { icon: UserGroupIcon, label: 'Students', href: '/dashboard/guidance-counselor/students' },
    { icon: ClipboardDocumentCheckIcon, label: 'Remarks', href: '/dashboard/guidance-counselor/remarks' },
    { icon: BuildingLibraryIcon, label: 'Behavior', href: '/dashboard/guidance-counselor/behavior' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/guidance-counselor/overview' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/guidance-counselor/finance-requests' },
  ],
  teacher: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/teacher' },
    { icon: BuildingLibraryIcon, label: 'Question Management', href: '/dashboard/teacher/question-management' },
    { icon: UserGroupIcon, label: 'Students', href: '/dashboard/teacher/students' },
    { icon: AcademicCapIcon, label: 'Subjects', href: '/dashboard/teacher/subjects' },
    { icon: ClipboardDocumentCheckIcon, label: 'Submit Marks', href: '/dashboard/teacher/submit-marks' },
    { icon: BuildingLibraryIcon, label: 'Exams', href: '/dashboard/teacher/exams' },
    { icon: CalendarIcon, label: 'Timetable', href: '/dashboard/teacher/timetable' },
    { icon: ClipboardDocumentCheckIcon, label: 'Roll Call', href: '/dashboard/teacher/roll-call' },
    { icon: ClockIcon, label: 'Period Roll Call', href: '/dashboard/teacher/period-roll-call' },
    { icon: BookOpenIcon, label: 'Logbook', href: '/dashboard/teacher/logbook' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/teacher/overview' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/teacher/finance-requests' },
  ],
  'vice-principal': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/vice-principal' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: UserGroupIcon, label: 'Students', href: '/dashboard/vice-principal/students' },
    { icon: AcademicCapIcon, label: 'Classes', href: '/dashboard/vice-principal/classes' },
    { icon: ClipboardDocumentCheckIcon, label: 'Subjects', href: '/dashboard/vice-principal/subjects' },
    { icon: UserGroupIcon, label: 'Teachers', href: '/dashboard/vice-principal/teachers' },
    { icon: UserGroupIcon, label: 'Interviews', href: '/dashboard/vice-principal/interviews' },
    { icon: UsersIcon, label: 'Enrollment', href: '/dashboard/vice-principal/enrollment' },
    { icon: CalendarIcon, label: 'Timetable', href: '/dashboard/vice-principal/timetable' },
    { icon: BookOpenIcon, label: 'Schemes of Work', href: '/dashboard/vice-principal/schemes-of-work' },
    { icon: ClipboardDocumentCheckIcon, label: 'Logbook Review', href: '/dashboard/vice-principal/teacher-logbook' },
    { icon: ClipboardDocumentListIcon, label: 'Marks Submission', href: '/dashboard/vice-principal/marks-submission' },
    { icon: DocumentChartBarIcon, label: 'Report Card Management', href: '/dashboard/vice-principal/report-card-management' },
    { icon: ChartBarIcon, label: 'Results', href: '/dashboard/vice-principal/results' },
    { icon: ClipboardDocumentListIcon, label: 'Mark Sheet', href: '/dashboard/vice-principal/marksheet' },
    { icon: BanknotesIcon, label: 'Expense Requisition', href: '/dashboard/vice-principal/finance-requests' },
    { icon: ReceiptRefundIcon, label: 'Expenditures', href: '/dashboard/vice-principal/expenditures' },
    { icon: ClipboardDocumentCheckIcon, label: 'Roll Call', href: '/dashboard/vice-principal/dm-roll-call' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Roll Calls', href: '/dashboard/vice-principal/teacher-roll-calls' },
    { icon: ClockIcon, label: 'Teacher Attendance', href: '/dashboard/vice-principal/teacher-attendance' },
    { icon: ExclamationTriangleIcon, label: 'Warnings & Summons', href: '/dashboard/vice-principal/warnings-summons' },
    { icon: ExclamationTriangleIcon, label: 'Class Absences', href: '/dashboard/vice-principal/absences' },
    { icon: ShieldExclamationIcon, label: 'Disciplinary Actions', href: '/dashboard/vice-principal/disciplinary-actions' },
    { icon: CalendarIcon, label: 'Saturday Punishments', href: '/dashboard/vice-principal/punishments' },
    { icon: ArchiveBoxIcon, label: 'Broken Property', href: '/dashboard/vice-principal/broken-property' },
    { icon: DocumentChartBarIcon, label: 'Report Requests', href: '/dashboard/vice-principal/report-requests' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/vice-principal/seized-items' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/vice-principal/overview' },
    { icon: ChartBarIcon, label: 'Statistics', href: '/dashboard/vice-principal/statistics' },
  ],
  manager: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/manager' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: UserGroupIcon, label: 'Personnel Management', href: '/dashboard/manager/personnel-management' },
    { icon: BuildingLibraryIcon, label: 'Classes & Subclasses', href: '/dashboard/super-manager/classes' },
    { icon: DocumentChartBarIcon, label: 'Financial Reports', href: '/dashboard/manager/financial-reports' },
    { icon: BanknotesIcon, label: 'Expense Requisition', href: '/dashboard/manager/finance-requests' },
    { icon: BanknotesIcon, label: 'Salary Management', href: '/dashboard/manager/salaries' },
    { icon: ReceiptRefundIcon, label: 'Expenditures', href: '/dashboard/manager/expenditures' },
    { icon: CurrencyDollarIcon, label: 'Fee Deduction', href: '/dashboard/manager/fee-deduction' },
    { icon: ShieldExclamationIcon, label: 'Disciplinary Actions', href: '/dashboard/manager/disciplinary-actions' },
    { icon: ArchiveBoxIcon, label: 'Broken Property', href: '/dashboard/manager/broken-property' },
    { icon: CurrencyDollarIcon, label: 'Fee Defaulters', href: '/dashboard/manager/defaulters' },
    { icon: ChatBubbleLeftRightIcon, label: 'Text Messages (SMS)', href: '/dashboard/manager/sms' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/manager/seized-items' },
    { icon: ClipboardDocumentCheckIcon, label: 'Marks Management', href: '/dashboard/marks-management' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/manager/overview' },
    { icon: ChartBarIcon, label: 'Statistics', href: '/dashboard/manager/statistics' },
  ],
  'dean-of-studies': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/dean-of-studies' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: CalendarDaysIcon, label: 'Timetable', href: '/dashboard/dean-of-studies/timetable' },
    { icon: CalendarDaysIcon, label: 'Examination Structure', href: '/dashboard/dean-of-studies/examination-structure' },
    { icon: ChartBarIcon, label: 'Results', href: '/dashboard/dean-of-studies/results' },
    { icon: ClipboardDocumentListIcon, label: 'Mark Sheet', href: '/dashboard/dean-of-studies/marksheet' },
    { icon: BookOpenIcon, label: 'Schemes of Work', href: '/dashboard/dean-of-studies/schemes-of-work' },
    { icon: ClipboardDocumentCheckIcon, label: 'Logbook Review', href: '/dashboard/dean-of-studies/teacher-logbook' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/dean-of-studies/finance-requests' },
  ],
  'dean-of-discipline': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/dean-of-discipline' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/dean-of-discipline/overview' },
    { icon: ChartBarIcon, label: 'Statistics', href: '/dashboard/dean-of-discipline/statistics' },
    { icon: ClockIcon, label: 'Roll Call', href: '/dashboard/dean-of-discipline/dm-roll-call' },
    { icon: BellIcon, label: 'Warnings & Summons', href: '/dashboard/dean-of-discipline/warnings-summons' },
    { icon: ExclamationTriangleIcon, label: 'Class Absences', href: '/dashboard/dean-of-discipline/absences' },
    { icon: UserPlusIcon, label: 'DM Assignments', href: '/dashboard/dean-of-discipline/dm-assignments' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Roll Calls', href: '/dashboard/dean-of-discipline/teacher-roll-calls' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Attendance', href: '/dashboard/dean-of-discipline/teacher-attendance' },
    { icon: CalendarDaysIcon, label: 'Teachers Attendance Overview', href: '/dashboard/dean-of-discipline/teachers-attendance-overview' },
    { icon: UserGroupIcon, label: 'Student Profiles', href: '/dashboard/dean-of-discipline/students' },
    { icon: CurrencyDollarIcon, label: 'Owing Fees', href: '/dashboard/dean-of-discipline/owing-fees' },
    { icon: ExclamationTriangleIcon, label: 'Student Absences', href: '/dashboard/dean-of-discipline/student-absences' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/dean-of-discipline/seized-items' },
    { icon: ClipboardDocumentListIcon, label: 'Disciplinary Actions', href: '/dashboard/dean-of-discipline/disciplinary-actions' },
    { icon: ScaleIcon, label: 'Disciplinary Council', href: '/dashboard/dean-of-discipline/disciplinary-council' },
    { icon: CalendarDaysIcon, label: 'Saturday Punishments', href: '/dashboard/dean-of-discipline/punishments' },
    { icon: BanknotesIcon, label: 'Broken Property', href: '/dashboard/dean-of-discipline/broken-property' },
    { icon: DocumentChartBarIcon, label: 'Report Requests', href: '/dashboard/dean-of-discipline/report-requests' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/dean-of-discipline/finance-requests' },
  ],
  // DISCIPLINE_COORDINATOR is a scaffold: only the landing page lives under its own URL prefix.
  // Every sub-tab points at the equivalent Dean-of-Discipline page — the backend authorize lists
  // already accept DISCIPLINE_COORDINATOR everywhere DoD is allowed, so those pages work as-is.
  // Personnel Management points at Principal's — the coordinator's personnel-scope guard on the
  // /users/* endpoints keeps the actor from touching anyone outside the DM/SDM/DoD chain.
  // Every Dean of Discipline item (same order), plus the coordinator's own:
  // Personnel Management, Administrators Attendance and Duty Roster.
  // (Teachers Attendance Overview is hidden here for anyone not on TEACHER_OVERVIEW_EMAILS;
  // a coordinator who is also a dean opens it from their Dean of Discipline menu.)
  'discipline-coordinator': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/discipline-coordinator' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: ChartBarIcon, label: 'Overview', href: '/dashboard/dean-of-discipline/overview' },
    { icon: ChartBarIcon, label: 'Statistics', href: '/dashboard/dean-of-discipline/statistics' },
    { icon: UserGroupIcon, label: 'Personnel Management', href: '/dashboard/principal/personnel-management' },
    { icon: ClockIcon, label: 'Roll Call', href: '/dashboard/dean-of-discipline/dm-roll-call' },
    { icon: BellIcon, label: 'Warnings & Summons', href: '/dashboard/dean-of-discipline/warnings-summons' },
    { icon: ExclamationTriangleIcon, label: 'Class Absences', href: '/dashboard/dean-of-discipline/absences' },
    { icon: UserPlusIcon, label: 'DM Assignments', href: '/dashboard/dean-of-discipline/dm-assignments' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Roll Calls', href: '/dashboard/dean-of-discipline/teacher-roll-calls' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Attendance', href: '/dashboard/dean-of-discipline/teacher-attendance' },
    { icon: CalendarDaysIcon, label: 'Teachers Attendance Overview', href: '/dashboard/dean-of-discipline/teachers-attendance-overview' },
    { icon: UserGroupIcon, label: 'Student Profiles', href: '/dashboard/dean-of-discipline/students' },
    { icon: CurrencyDollarIcon, label: 'Owing Fees', href: '/dashboard/dean-of-discipline/owing-fees' },
    { icon: ExclamationTriangleIcon, label: 'Student Absences', href: '/dashboard/dean-of-discipline/student-absences' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/dean-of-discipline/seized-items' },
    { icon: ClipboardDocumentListIcon, label: 'Disciplinary Actions', href: '/dashboard/dean-of-discipline/disciplinary-actions' },
    { icon: ScaleIcon, label: 'Disciplinary Council', href: '/dashboard/dean-of-discipline/disciplinary-council' },
    { icon: CalendarDaysIcon, label: 'Saturday Punishments', href: '/dashboard/dean-of-discipline/punishments' },
    { icon: BanknotesIcon, label: 'Broken Property', href: '/dashboard/dean-of-discipline/broken-property' },
    { icon: DocumentChartBarIcon, label: 'Report Requests', href: '/dashboard/dean-of-discipline/report-requests' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/dean-of-discipline/finance-requests' },
    { icon: ClipboardDocumentCheckIcon, label: 'Administrators Attendance', href: '/dashboard/discipline-coordinator/administrators-attendance' },
    { icon: CalendarDaysIcon, label: 'Duty Roster', href: '/dashboard/discipline-coordinator/duty-roster' },
  ],
  'senior-discipline-master': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/senior-discipline-master' },
    { icon: VideoCameraIcon, label: 'Cameras', href: '/dashboard/cameras' },
    { icon: BellIcon, label: 'Warnings & Summons', href: '/dashboard/senior-discipline-master/warnings-summons' },
    { icon: CalendarDaysIcon, label: 'Saturday Punishments', href: '/dashboard/senior-discipline-master/punishments' },
    { icon: BanknotesIcon, label: 'Broken Property', href: '/dashboard/senior-discipline-master/broken-property' },
    { icon: ClipboardDocumentListIcon, label: 'Disciplinary Actions', href: '/dashboard/senior-discipline-master/disciplinary-actions' },
    { icon: UserGroupIcon, label: 'Students', href: '/dashboard/senior-discipline-master/students' },
    { icon: UserPlusIcon, label: 'DM Assignments', href: '/dashboard/senior-discipline-master/dm-assignments' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Roll Calls', href: '/dashboard/senior-discipline-master/teacher-roll-calls' },
    { icon: ClipboardDocumentCheckIcon, label: 'Teacher Attendance', href: '/dashboard/senior-discipline-master/teacher-attendance' },
    { icon: ArchiveBoxIcon, label: 'Seized Items', href: '/dashboard/senior-discipline-master/seized-items' },
    { icon: DocumentChartBarIcon, label: 'Report Requests', href: '/dashboard/senior-discipline-master/report-requests' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/senior-discipline-master/finance-requests' },
  ],
  'fee-auditor': [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/fee-auditor' },
    { icon: BanknotesIcon, label: 'Expense Requisition', href: '/dashboard/fee-auditor/finance-requests' },
    { icon: ReceiptRefundIcon, label: 'Expenditures', href: '/dashboard/fee-auditor/expenditures' },
    { icon: ClipboardDocumentListIcon, label: 'Broken Property', href: '/dashboard/fee-auditor/broken-property' },
  ],
  secretary: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/secretary' },
    { icon: UserGroupIcon, label: 'Students', href: '/dashboard/secretary/students' },
    { icon: UsersIcon, label: 'Enrollment', href: '/dashboard/secretary/enrollment' },
    { icon: AcademicCapIcon, label: 'Teachers', href: '/dashboard/secretary/teachers' },
    { icon: DocumentChartBarIcon, label: 'Class Lists', href: '/dashboard/secretary/class-lists' },
    { icon: ClipboardDocumentListIcon, label: 'Mark Sheet', href: '/dashboard/secretary/marksheet' },
    { icon: DocumentChartBarIcon, label: 'Report Card Management', href: '/dashboard/secretary/report-card-management' },
    { icon: DocumentTextIcon, label: 'Forms', href: '/dashboard/secretary/forms' },
    { icon: CurrencyDollarIcon, label: 'Fee Defaulters', href: '/dashboard/secretary/defaulters' },
    { icon: EnvelopeIcon, label: 'Parent Mailing', href: '/dashboard/parent-mailing' },
    { icon: BanknotesIcon, label: 'Finance Requests', href: '/dashboard/secretary/finance-requests' },
    { icon: ReceiptRefundIcon, label: 'Expenditures', href: '/dashboard/secretary/expenditures' },
    { icon: DocumentChartBarIcon, label: 'Overview', href: '/dashboard/secretary/overview' },
  ],
  nurse: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/nurse' },
    { icon: ClipboardDocumentCheckIcon, label: 'Visits', href: '/dashboard/nurse/visits' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/nurse/finance-requests' },
  ],
  controller: [
    { icon: HomeIcon, label: 'Menu', href: '/dashboard/controller' },
    { icon: ClipboardDocumentCheckIcon, label: 'Control Fee Management', href: '/dashboard/controller/fee-management' },
    { icon: CameraIcon, label: 'Photos', href: '/dashboard/controller/photos' },
    { icon: BanknotesIcon, label: 'Request Money', href: '/dashboard/controller/finance-requests' },
  ],
};

// Every staff role gets the shared Inventory, Leave & Loans and File Management sections; parents can't hold
// inventory and get no access to the file app, so they're excluded.
(Object.entries(menuItems) as [RoleKey, MenuItem[]][]).forEach(([key, items]) => {
  if (key === 'parent-student') return;
  const slug = key === 'guidancecounselor' ? 'guidance-counselor' : key;
  items.push({ icon: ArchiveBoxIcon, label: 'Inventory', href: `/dashboard/${slug}/inventory` });
  items.push({ icon: CurrencyDollarIcon, label: 'Leave & Loans', href: '/dashboard/leave-and-loans' });
  items.push({ icon: FolderOpenIcon, label: 'File Management', href: '/dashboard/file-management' });
});

// Principal, Vice Principal and Dean of Studies follow marks submission through the shared page.
(['principal', 'vice-principal', 'dean-of-studies'] as RoleKey[]).forEach((key) => {
  menuItems[key].push({ icon: ClipboardDocumentCheckIcon, label: 'Marks Management', href: '/dashboard/marks-management' });
});

// Super Manager also gets the approval queue.
menuItems['super-manager'].push({
  icon: CurrencyDollarIcon,
  label: 'Leave & Loans (Approvals)',
  href: '/dashboard/super-manager/leave-and-loans',
});

const QUICK_ACTION_COLORS: QuickActionColor[] = [
  'blue',
  'purple',
  'amber',
  'cyan',
  'green',
  'indigo',
  'teal',
  'rose',
];

/**
 * Flatten a role's sidebar menu into launcher tiles for the landing page.
 * Skips the self-referential "Menu" entry and follows the sidebar order.
 * When include_sub_items = true, sub-items are appended right after their parent.
 */
export function getQuickActionsForRole(
  roleKey: RoleKey,
  t: (s: string) => string,
  options: { includeSubItems?: boolean } = {},
): QuickAction[] {
  const includeSubItems = options.includeSubItems ?? true;
  const items = menuItems[roleKey] ?? [];
  const landingHref = `/dashboard/${roleKey === 'guidancecounselor' ? 'guidance-counselor' : roleKey}`;

  const seen = new Set<string>();
  const flat: MenuItem[] = [];
  for (const item of items) {
    if (item.href === landingHref) continue; // self-referential "Menu" entry
    if (!seen.has(item.href)) {
      seen.add(item.href);
      flat.push(item);
    }
    if (includeSubItems && item.subItems) {
      for (const sub of item.subItems) {
        if (!seen.has(sub.href)) {
          seen.add(sub.href);
          flat.push(sub);
        }
      }
    }
  }

  return flat.map((item, index) => ({
    label: t(item.label),
    href: item.href,
    icon: item.icon,
    color: QUICK_ACTION_COLORS[index % QUICK_ACTION_COLORS.length],
  }));
}
