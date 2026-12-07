'use client';

import { enumLabel } from '@/lib/enumLabels';
import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/Card';
import { StatsCard } from '@/components/ui/StatsCard';
import { useAuth } from '@/components/context/AuthContext';
import { useLanguage } from '@/components/context/LanguageContext';
import { apiService } from '@/lib/apiService';
import toast from 'react-hot-toast';
import TasksNotificationsSection from '@/components/dashboard/TasksNotificationsSection';
import {
  AcademicCapIcon,
  UserGroupIcon,
  BookOpenIcon,
  ChartBarIcon,
  ClockIcon,
  StarIcon,
  ArrowTrendingUpIcon,
  UsersIcon
} from '@heroicons/react/24/outline';

interface DashboardData {
  totalSubjects: number;
  totalTeachers: number;
  totalStudents: number;
  totalClasses: number;
  departmentAverage: number;
  overallPassRate: number;
  subjectsManaged: Array<{
    id: number;
    name: string;
    category: string;
  }>;
}

interface DepartmentOverview {
  subjectId: number;
  subjectName: string;
  subjectCategory: string;
  totalTeachers: number;
  totalStudents: number;
  totalClasses: number;
  averagePerformance: number;
  teachersAssigned: Array<{
    id: number;
    name: string;
    email: string;
    matricule: string;
    classesTeaching: number;
    studentsTeaching: number;
    averageMarks: number;
  }>;
}

interface TeacherInDepartment {
  id: number;
  name: string;
  email: string;
  matricule: string;
  phone: string;
  totalHoursPerWeek: number;
  subjectsTeaching: Array<{
    id: number;
    name: string;
    classCount: number;
    studentCount: number;
    averageMarks: number;
  }>;
  classesTeaching: Array<{
    id: number;
    name: string;
    className: string;
    studentCount: number;
    averageMarks: number;
  }>;
  performanceMetrics: {
    totalStudents: number;
    averageMarks: number;
    passRate: number;
    excellentRate: number;
  };
}

export default function HODDashboard() {
  // AuthContext has no `academicYear` field (it is selectedAcademicYear /
  // currentAcademicYear), so the old `if (academicYear?.id)` guard never let
  // the fetch run and the page stayed on its skeleton forever.
  const { user, selectedAcademicYear, currentAcademicYear } = useAuth();
  const academicYear = selectedAcademicYear ?? currentAcademicYear;
  const { t } = useLanguage();
  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [departmentOverview, setDepartmentOverview] = useState<DepartmentOverview[]>([]);
  const [teachers, setTeachers] = useState<TeacherInDepartment[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'teachers' | 'subjects'>('overview');

  useEffect(() => {
    // The backend falls back to the current academic year when none is sent.
    fetchDashboardData();
  }, [academicYear?.id]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const [dashboardResult, overviewResult, teachersResult] = await Promise.allSettled([
        apiService.get('/hod/dashboard', {
          params: { academicYearId: academicYear?.id }
        }),
        apiService.get('/hod/department-overview', {
          params: { academicYearId: academicYear?.id }
        }),
        apiService.get('/hod/teachers-in-department', {
          params: {
            academicYearId: academicYear?.id,
            limit: 10
          }
        })
      ]);

      // allSettled: one slow/failed block must not blank the whole page.
      setDashboardData(dashboardResult.status === 'fulfilled' ? (dashboardResult.value as any)?.data ?? null : null);
      setDepartmentOverview(
        overviewResult.status === 'fulfilled' && Array.isArray((overviewResult.value as any)?.data) ? (overviewResult.value as any).data : []
      );
      setTeachers(
        teachersResult.status === 'fulfilled' && Array.isArray((teachersResult.value as any)?.data) ? (teachersResult.value as any).data : []
      );
      if ([dashboardResult, overviewResult, teachersResult].some((r) => r.status === 'rejected')) {
        toast.error(t('Some dashboard data could not be loaded'));
      }
    } catch (error) {
      console.error('Error fetching HOD dashboard data:', error);
      toast.error(t('Failed to load dashboard data'));
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="px-0 py-2 sm:p-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 mb-8">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-32 bg-gray-200 rounded-lg"></div>
            ))}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6">
            <div className="h-96 bg-gray-200 rounded-lg"></div>
            <div className="h-96 bg-gray-200 rounded-lg"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="px-0 py-2 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('HOD Dashboard')}</h1>
          <p className="text-gray-600 mt-1">
            {t('Department management and oversight for')} {academicYear?.name}
          </p>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <StatsCard
          title={t('Subjects Managed')}
          value={String(dashboardData?.totalSubjects || 0)}
          icon={BookOpenIcon}
          color="primary"
        />
        <StatsCard
          title={t('Department Teachers')}
          value={String(dashboardData?.totalTeachers || 0)}
          icon={UserGroupIcon}
          color="success"
        />
        <StatsCard
          title={t('Students Taught')}
          value={String(dashboardData?.totalStudents || 0)}
          icon={UsersIcon}
          color="secondary"
        />
        <StatsCard
          title={t('Classes Covered')}
          value={String(dashboardData?.totalClasses || 0)}
          icon={AcademicCapIcon}
          color="warning"
        />
      </div>

      {/* Performance Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6">
        <Card>
          <div className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{t('Department Average')}</h3>
                <p className="text-3xl font-bold text-blue-600 mt-2">
                  {dashboardData?.departmentAverage?.toFixed(1) || '0.0'}
                </p>
              </div>
              <ChartBarIcon className="h-12 w-12 text-blue-500" />
            </div>
          </div>
        </Card>

        <Card>
          <div className="p-4 sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">{t('Overall Pass Rate')}</h3>
                <p className="text-3xl font-bold text-green-600 mt-2">
                  {dashboardData?.overallPassRate?.toFixed(1) || '0.0'}%
                </p>
              </div>
              <ArrowTrendingUpIcon className="h-12 w-12 text-green-500" />
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-4 sm:space-x-8 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'overview'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            {t('Department Overview')}
          </button>
          <button
            onClick={() => setActiveTab('teachers')}
            className={`whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'teachers'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            {t('Teachers Performance')}
          </button>
          <button
            onClick={() => setActiveTab('subjects')}
            className={`whitespace-nowrap py-2 px-1 border-b-2 font-medium text-sm ${activeTab === 'subjects'
              ? 'border-blue-500 text-blue-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            {t('Subject Analytics')}
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <Card>
            <div className="p-4 sm:p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {t('Subjects Managed')}
              </h3>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                {dashboardData?.subjectsManaged?.map((subject) => (
                  <div
                    key={subject.id}
                    className="p-4 border border-gray-200 rounded-lg hover:border-blue-300 transition-colors"
                  >
                    <h4 className="font-medium text-gray-900">{subject.name}</h4>
                    <p className="text-sm text-gray-600 mt-1">{enumLabel(subject.category)}</p>
                  </div>
                )) || (
                    <p className="text-gray-500 col-span-full">{t('No subjects assigned yet')}</p>
                  )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'teachers' && (
        <div className="space-y-6">
          <Card>
            <div className="p-4 sm:p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                {t('Teacher Performance Overview')}
              </h3>
              <div className="hidden md:block overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        {t('Teacher')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        {t('Subjects')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        {t('Students')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        {t('Avg. Marks')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        {t('Pass Rate')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {teachers.map((teacher) => (
                      <tr key={teacher.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {teacher.name}
                            </div>
                            <div className="text-sm text-gray-500">{teacher.matricule}</div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {teacher.subjectsTeaching.length}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {teacher.performanceMetrics.totalStudents}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {teacher.performanceMetrics.averageMarks.toFixed(1)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {teacher.performanceMetrics.passRate.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="md:hidden divide-y divide-gray-100">
                {teachers.map((teacher) => (
                  <div key={teacher.id} className="p-4 space-y-1.5">
                    <div className="text-sm font-semibold text-gray-900 break-words">
                      {teacher.name}
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs text-gray-500">{t('Matricule')}</span>
                      <span className="text-sm text-gray-900 text-right break-words">{teacher.matricule}</span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs text-gray-500">{t('Subjects')}</span>
                      <span className="text-sm text-gray-900 text-right break-words">
                        {teacher.subjectsTeaching.length}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs text-gray-500">{t('Students')}</span>
                      <span className="text-sm text-gray-900 text-right break-words">
                        {teacher.performanceMetrics.totalStudents}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs text-gray-500">{t('Avg. Marks')}</span>
                      <span className="text-sm text-gray-900 text-right break-words">
                        {teacher.performanceMetrics.averageMarks.toFixed(1)}
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-xs text-gray-500">{t('Pass Rate')}</span>
                      <span className="text-sm text-gray-900 text-right break-words">
                        {teacher.performanceMetrics.passRate.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'subjects' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6">
            {departmentOverview.map((subject) => (
              <Card key={subject.subjectId}>
                <div className="p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">
                      {subject.subjectName}
                    </h3>
                    <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded-full">
                      {subject.subjectCategory}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <p className="text-sm text-gray-600">{t('Teachers')}</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {subject.totalTeachers}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">{t('Students')}</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {subject.totalStudents}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">{t('Classes')}</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {subject.totalClasses}
                      </p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600">{t('Avg. Performance')}</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {subject.averagePerformance.toFixed(1)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h4 className="text-sm font-medium text-gray-900 mb-2">
                      {t('Top Teachers')}
                    </h4>
                    <div className="space-y-2">
                      {subject.teachersAssigned
                        .slice(0, 3)
                        .map((teacher) => (
                          <div
                            key={teacher.id}
                            className="flex justify-between items-center p-2 bg-gray-50 rounded"
                          >
                            <span className="text-sm text-gray-900 min-w-0 truncate">{teacher.name}</span>
                            <span className="text-sm font-medium text-blue-600">
                              {teacher.averageMarks.toFixed(1)}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
      <TasksNotificationsSection />
    </div>
  );
} 