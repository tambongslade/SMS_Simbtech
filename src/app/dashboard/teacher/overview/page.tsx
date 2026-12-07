'use client';

import { enumLabel } from '@/lib/enumLabels';
import { useEffect, useState } from 'react';
import { Card, CardBody, CardHeader, StatsCard } from '@/components/ui';
import {
  BookOpenIcon,
  AcademicCapIcon,
  ClockIcon,
  ChartBarIcon,
  UserGroupIcon,
  CalendarIcon,
  DocumentTextIcon,
  CheckCircleIcon
} from '@heroicons/react/24/outline';
import { useAuth } from '@/components/context/AuthContext';
import { useLanguage } from '@/components/context/LanguageContext';
import apiService from '@/lib/apiService';
import { toast } from 'react-hot-toast';
import TasksNotificationsSection from '@/components/dashboard/TasksNotificationsSection';

interface TeacherDashboardData {
  assignedSubjects: number;
  totalStudents: number;
  marksToEnter: number;
  totalClasses: number;
  upcomingPeriods: number;
  weeklyPeriods: number;
  /** Teacher's own attendance (DM per-period records); null when nothing recorded yet. */
  attendanceRate?: number | null;
  totalHoursPerWeek?: number;
  marksExpected?: number;
  marksEntered?: number;
}

// Shape of GET /teachers/me/subjects. Coefficients live per sub-class (the
// same subject can weigh differently in Form 1 and Upper Sixth), so there is
// no subject-level coefficient — reading one rendered an empty "Coeff:".
interface Subject {
  id: number;
  name: string;
  category: string;
  totalStudents?: number;
  totalPeriods?: number;
  subClasses: Array<{
    id: number;
    name: string;
    className: string;
    coefficient: number | null;
    periodsPerWeek: number;
    studentCount: number;
  }>;
}

const coefficientLabel = (subject: Subject): string => {
  const values = Array.from(new Set(
    (subject.subClasses || []).map(sc => sc.coefficient).filter((c): c is number => c != null)
  )).sort((a, b) => a - b);
  if (values.length === 0) return '—';
  return values.length === 1 ? String(values[0]) : `${values[0]}–${values[values.length - 1]}`;
};

interface CurrentAndNext {
  current: {
    period: {
      id: number;
      name: string;
      startTime: string;
      endTime: string;
      dayOfWeek: string;
    };
    subject: {
      id: number;
      name: string;
      category: string;
    };
    subClass: {
      id: number;
      name: string;
      className: string;
    };
    isActive: boolean;
    minutesRemaining: number;
  } | null;
  next: {
    period: {
      id: number;
      name: string;
      startTime: string;
      endTime: string;
      dayOfWeek: string;
    };
    subject: {
      id: number;
      name: string;
      category: string;
    };
    subClass: {
      id: number;
      name: string;
      className: string;
    };
    minutesToStart: number;
    isToday: boolean;
  } | null;
  requestTime: string;
  currentDay: string;
}

export default function TeacherDashboard() {
  const { selectedAcademicYear } = useAuth();
  const { t } = useLanguage();
  const [dashboardData, setDashboardData] = useState<TeacherDashboardData | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [currentAndNext, setCurrentAndNext] = useState<CurrentAndNext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingTimetable, setIsLoadingTimetable] = useState(true);

  useEffect(() => {
    fetchDashboardData();
    fetchSubjects();
    fetchCurrentAndNext();
  }, [selectedAcademicYear]);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const params = selectedAcademicYear ? `?academicYearId=${selectedAcademicYear.id}` : '';
      const response = await apiService.get(`/teachers/me/dashboard${params}`);
      setDashboardData(response.data);
    } catch (error) {
      console.error('Error fetching teacher dashboard:', error);
      toast.error(t('Failed to load dashboard data'));
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSubjects = async () => {
    try {
      const params = selectedAcademicYear ? `?academicYearId=${selectedAcademicYear.id}` : '';
      const response = await apiService.get(`/teachers/me/subjects${params}`);
      setSubjects(response.data || []);
    } catch (error) {
      console.error('Error fetching subjects:', error);
      toast.error(t('Failed to load subjects'));
    }
  };

  const fetchCurrentAndNext = async () => {
    try {
      setIsLoadingTimetable(true);
      const params = selectedAcademicYear ? `?academicYearId=${selectedAcademicYear.id}` : '';
      const response = await apiService.get(`/teachers/me/timetable/current-next${params}`);
      setCurrentAndNext(response.data);
    } catch (error) {
      console.error('Error fetching current and next periods:', error);
    } finally {
      setIsLoadingTimetable(false);
    }
  };

  if (isLoading) {
    return (
      <div className="px-0 py-2 sm:p-6">
        <div className="animate-pulse space-y-6">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="h-32 bg-gray-200 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const formatTime = (time: string) => {
    return new Date(`2000-01-01T${time}`).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  return (
    <div className="px-0 py-2 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('Teacher Dashboard')}</h1>
        <div className="text-sm text-gray-500">
          {t('Academic Year')}: {selectedAcademicYear?.name || t('Current')}
        </div>
      </div>

      {/* Teaching Overview Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <StatsCard
          title={t('Subjects Teaching')}
          value={dashboardData?.assignedSubjects?.toString() || '0'}
          icon={BookOpenIcon}
          color="primary"
          className="bg-blue-50 border-blue-200"
        />
        <StatsCard
          title={t('Total Students')}
          value={dashboardData?.totalStudents?.toString() || '0'}
          icon={AcademicCapIcon}
          color="success"
          className="bg-green-50 border-green-200"
        />
        <StatsCard
          title={t('Classes Taught')}
          value={dashboardData?.totalClasses?.toString() || '0'}
          icon={UserGroupIcon}
          color="primary"
          className="bg-purple-50 border-purple-200"
        />
        <StatsCard
          title={t('Weekly Periods')}
          value={(dashboardData?.weeklyPeriods ?? 0).toString()}
          icon={ClockIcon}
          color="primary"
          className="bg-orange-50 border-orange-200"
        />
      </div>

      {/* Performance Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <StatsCard
          title={t('Attendance Rate')}
          value={dashboardData?.attendanceRate != null ? `${dashboardData.attendanceRate}%` : '—'}
          icon={CheckCircleIcon}
          color={dashboardData?.attendanceRate == null ? "primary" : dashboardData.attendanceRate > 85 ? "success" : "danger"}
          className="bg-indigo-50 border-indigo-200"
        />
        <StatsCard
          title={t('Marks to Enter')}
          value={dashboardData?.marksToEnter?.toString() || '0'}
          icon={DocumentTextIcon}
          color={dashboardData?.marksToEnter && dashboardData.marksToEnter > 0 ? "danger" : "success"}
          className="bg-yellow-50 border-yellow-200"
        />
        <StatsCard
          title={t('Upcoming Periods')}
          value={dashboardData?.upcomingPeriods?.toString() || '0'}
          icon={CalendarIcon}
          color="primary"
          className="bg-teal-50 border-teal-200"
        />
        <StatsCard
          title={t('Total Hours/Week')}
          value={`${dashboardData?.totalHoursPerWeek || 0}h`}
          icon={ChartBarIcon}
          color="primary"
          className="bg-red-50 border-red-200"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6">
        {/* Current and Next Periods */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('Current Schedule')}</h3>
          </CardHeader>
          <CardBody>
            {isLoadingTimetable ? (
              <div className="animate-pulse space-y-4">
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Current Period */}
                {currentAndNext?.current ? (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <h4 className="font-medium text-green-900">{t('Current Period')}</h4>
                      {currentAndNext.current.isActive && (
                        <span className="px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">
                          {currentAndNext.current.minutesRemaining} {t('min left')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-green-800">{currentAndNext.current.subject.name}</p>
                    <p className="text-sm text-green-700">
                      {currentAndNext.current.subClass.className} - {currentAndNext.current.subClass.name}
                    </p>
                    <p className="text-xs text-green-600">
                      {formatTime(currentAndNext.current.period.startTime)} - {formatTime(currentAndNext.current.period.endTime)}
                    </p>
                  </div>
                ) : (
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                    <h4 className="font-medium text-gray-700">{t('No Current Period')}</h4>
                    <p className="text-sm text-gray-600">{t("You don't have a class right now")}</p>
                  </div>
                )}

                {/* Next Period */}
                {currentAndNext?.next ? (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <div className="flex items-center justify-between">
                      <h4 className="font-medium text-blue-900">{t('Next Period')}</h4>
                      <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded-full">
                        {currentAndNext.next.isToday ? `${t('in')} ${currentAndNext.next.minutesToStart} ${t('min')}` : currentAndNext.next.period.dayOfWeek}
                      </span>
                    </div>
                    <p className="text-sm text-blue-800">{currentAndNext.next.subject.name}</p>
                    <p className="text-sm text-blue-700">
                      {currentAndNext.next.subClass.className} - {currentAndNext.next.subClass.name}
                    </p>
                    <p className="text-xs text-blue-600">
                      {formatTime(currentAndNext.next.period.startTime)} - {formatTime(currentAndNext.next.period.endTime)}
                    </p>
                  </div>
                ) : (
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg">
                    <h4 className="font-medium text-gray-700">{t('No Next Period')}</h4>
                    <p className="text-sm text-gray-600">{t('No upcoming classes scheduled')}</p>
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>

        {/* My Subjects */}
        <Card>
          <CardHeader>
            <h3 className="text-lg font-medium text-gray-900">{t('My Subjects')}</h3>
          </CardHeader>
          <CardBody>
            {subjects.length > 0 ? (
              <div className="space-y-3">
                {subjects.slice(0, 5).map((subject) => (
                  <div key={subject.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">{subject.name}</p>
                      <p className="text-sm text-gray-600">{enumLabel(subject.category)}</p>
                      <div className="mt-2 text-sm text-gray-600">
                        {(subject.subClasses || []).map((sc, index) => (
                          <span key={sc.id}>
                            {sc.name} ({sc.studentCount} {t('students')})
                            {index < (subject.subClasses || []).length - 1 && ', '}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-sm font-medium text-blue-600 whitespace-nowrap">{t('Coeff')}: {coefficientLabel(subject)}</span>
                    </div>
                  </div>
                ))}
                {subjects.length > 5 && (
                  <p className="text-sm text-gray-500 text-center">
                    ... {t('and')} {subjects.length - 5} {t('more subjects')}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">{t('No subjects assigned')}</p>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <h3 className="text-lg font-medium text-gray-900">{t('Quick Actions')}</h3>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <button
              onClick={() => window.location.href = '/dashboard/teacher/subjects'}
              className="p-4 bg-blue-50 hover:bg-blue-100 rounded-lg text-left transition-colors"
            >
              <BookOpenIcon className="w-8 h-8 text-blue-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('My Subjects')}</h4>
              <p className="text-sm text-gray-600">{t('View subjects and classes')}</p>
            </button>
            <button
              onClick={() => window.location.href = '/dashboard/teacher/students'}
              className="p-4 bg-green-50 hover:bg-green-100 rounded-lg text-left transition-colors"
            >
              <AcademicCapIcon className="w-8 h-8 text-green-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('My Students')}</h4>
              <p className="text-sm text-gray-600">{t('View and manage students')}</p>
            </button>
            <button
              onClick={() => window.location.href = '/dashboard/teacher/submit-marks'}
              className="p-4 bg-purple-50 hover:bg-purple-100 rounded-lg text-left transition-colors"
            >
              <DocumentTextIcon className="w-8 h-8 text-purple-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('Submit Marks')}</h4>
              <p className="text-sm text-gray-600">{t('Enter student marks')}</p>
            </button>
            <button
              onClick={() => window.location.href = '/dashboard/teacher/timetable'}
              className="p-4 bg-orange-50 hover:bg-orange-100 rounded-lg text-left transition-colors"
            >
              <CalendarIcon className="w-8 h-8 text-orange-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('My Timetable')}</h4>
              <p className="text-sm text-gray-600">{t('View teaching schedule')}</p>
            </button>
          </div>
        </CardBody>
      </Card>
      <TasksNotificationsSection />
    </div>
  );
} 