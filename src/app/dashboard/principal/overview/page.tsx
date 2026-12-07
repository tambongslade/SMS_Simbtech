'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody, CardHeader, StatsCard } from '@/components/ui';
import {
  AcademicCapIcon,
  UsersIcon,
  BuildingOffice2Icon,
  BookOpenIcon,
  ChartBarIcon,
  CurrencyDollarIcon,
  ExclamationTriangleIcon,
  UserGroupIcon,
  ClockIcon
} from '@heroicons/react/24/outline';
import { useAuth } from '@/components/context/AuthContext';
import { useLanguage } from '@/components/context/LanguageContext';
import apiService from '@/lib/apiService';
import { toast } from 'react-hot-toast';
import TasksNotificationsSection from '@/components/dashboard/TasksNotificationsSection';

interface PrincipalDashboardData {
  schoolAnalytics: {
    totalStudents: number;
    totalTeachers: number;
    totalClasses: number; // streams (sub-classes)
    totalClassLevels?: number;
    totalSubjects: number;
    activeExamSequences: number;
    averageAttendanceRate: number;
    overallAcademicPerformance: number | null; // /20
    financialCollectionRate: number;
    disciplineIssuesThisMonth: number;
    newEnrollmentsThisMonth: number;
    classCapacityUtilization: number;
  };
  performanceMetrics: {
    academicPerformance: {
      overallPassRate: number | null; // percent
      averageGrade: number | null; // /20
      subjectPerformance: Array<{
        subjectName: string;
        averageScore: number;
        passRate: number;
        totalStudents: number;
      }>;
      classPerformance: Array<{
        className: string;
        subClassName: string;
        averageScore: number;
        passRate: number;
        totalStudents: number;
        teacherName: string;
      }>;
    };
    attendanceMetrics: {
      overallAttendanceRate: number;
      classAttendanceRates: Array<any>;
      monthlyAttendanceTrends: Array<any>;
    };
    teacherPerformance: {
      totalTeachers: number;
      averageClassesPerTeacher: number;
      teacherEfficiency: Array<{
        teacherName: string;
        subjectsTeaching: number;
        averageStudentPerformance: number;
        classesManaged: number;
      }>;
    };
  };
  financialOverview: {
    totalExpectedRevenue: number;
    totalCollectedRevenue: number;
    collectionRate: number;
    pendingPayments: number;
    paymentMethodBreakdown: Array<{
      method: string;
      amount: number;
      percentage: number;
      transactionCount: number;
    }>;
    outstandingDebts: Array<{
      studentName: string;
      className: string;
      amountOwed: number;
      daysOverdue: number;
    }>;
  };
  disciplineOverview?: { // Made optional
    totalIssues: number;
    issuesThisMonth?: number;
    resolvedIssues: number;
    pendingIssues: number;
    issuesByType: Array<{
      issueType: string;
      count: number;
    }>;
  };
  staffOverview: {
    totalStaff: number;
    teacherCount: number;
    administrativeStaff: number;
    staffByRole: Array<{
      role: string;
      count: number;
    }>;
  };
  quickActions: Array<string>;
}

export default function PrincipalDashboard() {
  const { selectedAcademicYear } = useAuth();
  const { t } = useLanguage();
  const [dashboardData, setDashboardData] = useState<PrincipalDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, [selectedAcademicYear]);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const params = selectedAcademicYear ? `?academicYearId=${selectedAcademicYear.id}` : '';
      const response = await apiService.get(`/principal/dashboard${params}`);
      setDashboardData(response.data);
    } catch (error) {
      console.error('Error fetching principal dashboard:', error);
      toast.error(t('Failed to load dashboard data'));
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="px-0 py-2 sm:p-6">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {[...Array(12)].map((_, i) => (
              <div key={i} className="h-32 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'XAF',
      minimumFractionDigits: 0,
    }).format(amount).replace('XAF', 'FCFA');
  };

  // Marks are out of 20; show them as such (not as a percentage).
  const formatOn20 = (value: number | null | undefined) =>
    value == null ? '—' : `${Number(value).toFixed(2)}/20`;
  const formatLabel = (value: string) =>
    value.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

  return (
    <div className="px-0 py-2 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('Principal Dashboard')}</h1>
        <div className="text-sm text-gray-500">
          {t('Academic Year')}: {selectedAcademicYear?.name || t('Current')}
        </div>
      </div>

      {/* School Analytics Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <StatsCard
          title={t('Total Students')}
          value={dashboardData?.schoolAnalytics.totalStudents?.toString() || '0'}
          icon={AcademicCapIcon}
          color="primary"
          className="bg-blue-50 border-blue-200"
        />
        <StatsCard
          title={t('Total Teachers')}
          value={dashboardData?.schoolAnalytics.totalTeachers?.toString() || '0'}
          icon={UsersIcon}
          color="primary"
          className="bg-green-50 border-green-200"
        />
        <StatsCard
          title={t('Total Classes')}
          value={dashboardData?.schoolAnalytics.totalClasses?.toString() || '0'}
          icon={BuildingOffice2Icon}
          color="primary"
          className="bg-purple-50 border-purple-200"
        />
        <StatsCard
          title={t('Active Exams')}
          value={dashboardData?.schoolAnalytics.activeExamSequences?.toString() || '0'}
          icon={BookOpenIcon}
          color="primary"
          className="bg-orange-50 border-orange-200"
        />
      </div>

      {/* Performance Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <StatsCard
          title={t('Attendance Rate')}
          value={`${dashboardData?.schoolAnalytics.averageAttendanceRate || 0}%`}
          icon={ClockIcon}
          color={dashboardData?.schoolAnalytics.averageAttendanceRate && dashboardData.schoolAnalytics.averageAttendanceRate > 85 ? "primary" : "secondary"}
          className="bg-indigo-50 border-indigo-200"
        />
        <StatsCard
          title={t('Academic Performance')}
          value={formatOn20(dashboardData?.schoolAnalytics.overallAcademicPerformance)}
          icon={ChartBarIcon}
          color={(dashboardData?.schoolAnalytics.overallAcademicPerformance ?? 0) >= 10 ? "primary" : "secondary"}
          className="bg-teal-50 border-teal-200"
        />
        <StatsCard
          title={t('Fee Collection Rate')}
          value={`${dashboardData?.schoolAnalytics.financialCollectionRate || 0}%`}
          icon={CurrencyDollarIcon}
          color={dashboardData?.schoolAnalytics.financialCollectionRate && dashboardData.schoolAnalytics.financialCollectionRate > 80 ? "primary" : "secondary"}
          className="bg-yellow-50 border-yellow-200"
        />
        <StatsCard
          title={t('Discipline Issues (this month)')}
          value={dashboardData?.schoolAnalytics.disciplineIssuesThisMonth?.toString() || '0'}
          icon={ExclamationTriangleIcon}
          color={dashboardData?.schoolAnalytics.disciplineIssuesThisMonth && dashboardData.schoolAnalytics.disciplineIssuesThisMonth > 10 ? "secondary" : "primary"}
          trend={
            {
              value: dashboardData?.schoolAnalytics.disciplineIssuesThisMonth,
              isUpward: dashboardData?.schoolAnalytics.disciplineIssuesThisMonth && dashboardData.schoolAnalytics.disciplineIssuesThisMonth > 10 ? true : false
            }
          }
          className="bg-red-50 border-red-200"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6">
        {/* Academic Performance */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('Academic Performance')}</h3>
          </CardHeader>
          <CardBody>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span>{t('Overall Pass Rate')}:</span>
                <span className="font-semibold">{dashboardData?.performanceMetrics?.academicPerformance.overallPassRate == null ? '—' : `${dashboardData.performanceMetrics.academicPerformance.overallPassRate}%`}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Average Grade')}:</span>
                <span className="font-semibold">{formatOn20(dashboardData?.performanceMetrics?.academicPerformance.averageGrade)}</span>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-2">{t('Subject Performance')}:</h4>
                <ul className="space-y-1">
                  {(dashboardData?.performanceMetrics?.academicPerformance.subjectPerformance ?? []).length === 0 && (
                    <li className="text-xs text-gray-500 italic">{t('No marks recorded yet')}</li>
                  )}
                  {(dashboardData?.performanceMetrics?.academicPerformance.subjectPerformance ?? []).map((subject, index) => (
                    <li key={index} className="flex items-center justify-between gap-2 text-xs text-gray-600">
                      <span className="min-w-0 truncate">{subject.subjectName}</span>
                      <span className="font-semibold shrink-0">{formatOn20(subject.averageScore)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-2">{t('Class Performance')}:</h4>
                <ul className="space-y-1">
                  {(dashboardData?.performanceMetrics?.academicPerformance.classPerformance ?? []).map((cls, index) => (
                    <li key={index} className="flex items-center justify-between gap-2 text-xs text-gray-600">
                      <span className="min-w-0 truncate">{cls.subClassName}</span>
                      <span className="font-semibold shrink-0">{formatOn20(cls.averageScore)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Financial Overview */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('Financial Overview')}</h3>
          </CardHeader>
          <CardBody>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span>{t('Total Expected Revenue')}:</span>
                <span className="font-semibold">{formatCurrency(dashboardData?.financialOverview.totalExpectedRevenue || 0)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Total Collected Revenue')}:</span>
                <span className="font-semibold">{formatCurrency(dashboardData?.financialOverview.totalCollectedRevenue || 0)}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Collection Rate')}:</span>
                <span className="font-semibold">{dashboardData?.financialOverview.collectionRate || 0}%</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Pending Payments')}:</span>
                <span className="font-semibold">{formatCurrency(dashboardData?.financialOverview.pendingPayments || 0)}</span>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-2">{t('Outstanding Debts')}:</h4>
                <ul className="space-y-1">
                  {(dashboardData?.financialOverview.outstandingDebts || []).slice(0, 3).map((debt, index) => (
                    <li key={index} className="flex items-center justify-between text-xs text-gray-600">
                      <span className="min-w-0 truncate">{debt.studentName} ({debt.className})</span>
                      <span className="font-semibold">{formatCurrency(debt.amountOwed)}</span>
                    </li>
                  ))}
                  {dashboardData?.financialOverview.outstandingDebts && dashboardData.financialOverview.outstandingDebts.length > 3 && (
                    <li className="text-xs text-gray-500 italic">{t('and')} {dashboardData.financialOverview.outstandingDebts.length - 3} {t('more...')}</li>
                  )}
                </ul>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Discipline Overview */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('Discipline Overview')}</h3>
          </CardHeader>
          <CardBody>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span>{t('Total Issues')}:</span>
                <span className="font-semibold">{dashboardData?.disciplineOverview?.totalIssues || 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('This Month')}:</span>
                <span className="font-semibold">{dashboardData?.disciplineOverview?.issuesThisMonth ?? 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Resolved')}:</span>
                <span className="font-semibold">{dashboardData?.disciplineOverview?.resolvedIssues || 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Pending Resolution')}:</span>
                <span className="font-semibold">{dashboardData?.disciplineOverview?.pendingIssues || 0}</span>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-2">{t('Issues by Type')}:</h4>
                <ul className="space-y-1">
                  {(dashboardData?.disciplineOverview?.issuesByType || []).map((issue, index) => (
                    <li key={index} className="flex items-center justify-between text-xs text-gray-600">
                      <span>{formatLabel(issue.issueType)}</span>
                      <span className="font-semibold">{issue.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Staff Overview */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('Staff Overview')}</h3>
          </CardHeader>
          <CardBody>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span>{t('Total Staff')}:</span>
                <span className="font-semibold">{dashboardData?.staffOverview.totalStaff || 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Total Teachers')}:</span>
                <span className="font-semibold">{dashboardData?.staffOverview.teacherCount || 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span>{t('Administrative Staff')}:</span>
                <span className="font-semibold">{dashboardData?.staffOverview.administrativeStaff || 0}</span>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-2">{t('Staff by Role')}:</h4>
                <ul className="space-y-1">
                  {(dashboardData?.staffOverview?.staffByRole ?? []).map((staff, index) => (
                    <li key={index} className="flex items-center justify-between text-xs text-gray-600">
                      <span>{formatLabel(staff.role)}</span>
                      <span className="font-semibold">{staff.count}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Quick Actions (Optional) */}
      {dashboardData?.quickActions && dashboardData.quickActions.length > 0 && (
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('Quick Actions')}</h3>
          </CardHeader>
          <CardBody>
            <div className="flex flex-wrap gap-3">
              {dashboardData.quickActions.map((action, index) => (
                <button
                  key={index}
                  className="px-4 py-2 bg-blue-100 text-blue-800 text-sm font-medium rounded-md hover:bg-blue-200"
                >
                  {action}
                </button>
              ))}
            </div>
          </CardBody>
        </Card>
      )}
      <TasksNotificationsSection />
    </div>
  );
} 