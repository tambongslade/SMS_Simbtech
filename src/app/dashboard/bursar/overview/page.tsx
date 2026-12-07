'use client';

import { appDateLocale } from '@/lib/formatDate';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardBody, CardHeader, StatsCard } from '@/components/ui';
import {
  CurrencyDollarIcon,
  UsersIcon,
  ChartBarIcon,
  ClockIcon,
  UserPlusIcon,
  ReceiptRefundIcon,
  ChevronLeftIcon
} from '@heroicons/react/24/outline';
import { useAuth } from '@/components/context/AuthContext';
import { useLanguage } from '@/components/context/LanguageContext';
import apiService from '@/lib/apiService';
import TasksNotificationsSection from '@/components/dashboard/TasksNotificationsSection';
import { listOverpaid } from '@/lib/refundsApi';
import { toast } from 'react-hot-toast';
import { paymentMethodLabel } from '@/lib/paymentMethods';

interface BursarDashboardData {
  studentsOwingCount: number;
  totalAmountOwed: number;
  recentTransactions: number;
  newStudentsThisMonth: number;
  studentsWithParents: number;
  studentsWithoutParents: number;
  paymentMethods: Array<{
    method: string;
    label?: string;
    count: number;
    totalAmount: number;
  }>;
  totalExpected?: number;
  totalCollected?: number;
  totalOverpayments?: number;
  reconciliation?: { expected: number; collected: number; overpayments: number; outstanding: number; formula: string };
  recentRegistrations: Array<{
    studentName: string;
    parentName: string;
    registrationDate: string;
    className: string;
  }>;
}

export default function BursarOverviewPage() {
  const { selectedAcademicYear } = useAuth();
  const { t } = useLanguage();
  const [dashboardData, setDashboardData] = useState<BursarDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [overpaidCount, setOverpaidCount] = useState<number | null>(null);

  useEffect(() => {
    fetchDashboardData();
  }, [selectedAcademicYear]);

  useEffect(() => {
    listOverpaid({ academicYearId: selectedAcademicYear?.id, limit: 1 })
      .then((res) => setOverpaidCount(res.meta?.total ?? res.data.length))
      .catch(() => setOverpaidCount(null));
  }, [selectedAcademicYear]);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      const params = selectedAcademicYear ? `?academicYearId=${selectedAcademicYear.id}` : '';
      const response = await apiService.get(`/bursar/dashboard${params}`);
      setDashboardData(response.data);
    } catch (error) {
      console.error('Error fetching bursar dashboard:', error);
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
            {[...Array(8)].map((_, i) => (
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

  return (
    <div className="px-0 py-2 sm:p-6 space-y-6">
      <div>
        <Link
          href="/dashboard/bursar"
          className="inline-flex items-center text-sm text-gray-500 hover:text-gray-700 mb-2"
        >
          <ChevronLeftIcon className="h-4 w-4 mr-1" />
          {t('Back to menu')}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{t('Bursar Overview')}</h1>
          <div className="text-sm text-gray-500">
            {t('Academic Year')}: {selectedAcademicYear?.name || t('Current')}
          </div>
        </div>
      </div>

      {/* Financial Overview Stats — cards navigate to the relevant page */}
      <div className="grid grid-cols-2 gap-3 sm:gap-6">
        <Link href="/dashboard/bursar/fee-management" className="block min-w-0 rounded-lg transition-all duration-150 hover:shadow-md hover:-translate-y-0.5">
          <StatsCard
            title={t('Students Owing')}
            value={dashboardData?.studentsOwingCount?.toString() || '0'}
            icon={ClockIcon}
            color="warning"
          />
        </Link>
        <Link href="/dashboard/bursar/fee-management" className="block min-w-0 rounded-lg transition-all duration-150 hover:shadow-md hover:-translate-y-0.5">
          <StatsCard
            title={t('Total Amount Owed')}
            value={formatCurrency(dashboardData?.totalAmountOwed || 0)}
            icon={CurrencyDollarIcon}
            color="danger"
          />
        </Link>
      </div>
      {dashboardData?.reconciliation && (
        <p className="text-xs text-gray-500 -mt-2 sm:-mt-4">
          {formatCurrency(dashboardData.reconciliation.expected)} {t('expected')} − {formatCurrency(dashboardData.reconciliation.collected)} {t('collected')} + {formatCurrency(dashboardData.reconciliation.overpayments)} {t('overpayments')} = {formatCurrency(dashboardData.reconciliation.outstanding)} {t('outstanding')}
        </p>
      )}

      {/* Student Management Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        <Link href="/dashboard/bursar/student-registration" className="block min-w-0 rounded-lg transition-all duration-150 hover:shadow-md hover:-translate-y-0.5">
          <StatsCard
            title={t('New Students This Month')}
            value={dashboardData?.newStudentsThisMonth?.toString() || '0'}
            icon={UserPlusIcon}
            color="success"
          />
        </Link>
        <Link href="/dashboard/bursar/student-registration" className="block min-w-0 rounded-lg transition-all duration-150 hover:shadow-md hover:-translate-y-0.5">
          <StatsCard
            title={t('Students with Parents')}
            value={dashboardData?.studentsWithParents?.toString() || '0'}
            icon={UsersIcon}
            color="success"
          />
        </Link>
        <Link href="/dashboard/bursar/student-registration" className="block min-w-0 rounded-lg transition-all duration-150 hover:shadow-md hover:-translate-y-0.5">
          <StatsCard
            title={t('Students without Parents')}
            value={dashboardData?.studentsWithoutParents?.toString() || '0'}
            icon={UsersIcon}
            color="danger"
          />
        </Link>
        <Link href="/dashboard/bursar/reports" className="block min-w-0 rounded-lg transition-all duration-150 hover:shadow-md hover:-translate-y-0.5">
          <StatsCard
            title={t('Transactions This Month')}
            value={dashboardData?.recentTransactions?.toString() || '0'}
            icon={ChartBarIcon}
            color="primary"
          />
        </Link>
      </div>

      <TasksNotificationsSection />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 sm:gap-6">
        {/* Payment Methods Breakdown */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900">{t('Payment Methods')}</h3>
            <Link href="/dashboard/bursar/reports" className="text-xs font-medium text-blue-600 hover:text-blue-800">{t('View reports')} →</Link>
          </CardHeader>
          <CardBody>
            {dashboardData?.paymentMethods && dashboardData.paymentMethods.length > 0 ? (
              <div className="space-y-4">
                {dashboardData.paymentMethods.map((method, index) => (
                  <div key={index} className="flex items-center justify-between gap-2 p-3 bg-gray-50 rounded-lg">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate">{method.label || paymentMethodLabel(method.method)}</p>
                      <p className="text-sm text-gray-600">{method.count} {t('transactions')}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">{formatCurrency(method.totalAmount)}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">{t('No payment data available')}</p>
            )}
          </CardBody>
        </Card>

        {/* Recent Registrations */}
        <Card>
          <CardHeader className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900">{t('Recent Registrations')}</h3>
            <Link href="/dashboard/bursar/student-registration" className="text-xs font-medium text-blue-600 hover:text-blue-800">{t('Register')} →</Link>
          </CardHeader>
          <CardBody>
            {dashboardData?.recentRegistrations && dashboardData.recentRegistrations.length > 0 ? (
              <div className="space-y-3">
                {dashboardData.recentRegistrations.slice(0, 5).map((registration, index) => (
                  <div key={index} className="flex items-center justify-between gap-2 p-3 bg-gray-50 rounded-lg">
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900 truncate">{registration.studentName}</p>
                      <p className="text-sm text-gray-600 truncate">{t('Parent')}: {registration.parentName}</p>
                      <p className="text-xs text-gray-500">{registration.className}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-gray-600">
                        {new Date(registration.registrationDate).toLocaleDateString(appDateLocale())}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-center py-4">{t('No recent registrations')}</p>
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              onClick={() => window.location.href = '/dashboard/bursar/fee-management'}
              className="p-4 bg-blue-50 hover:bg-blue-100 rounded-lg text-left transition-colors"
            >
              <CurrencyDollarIcon className="w-8 h-8 text-blue-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('Manage Fees')}</h4>
              <p className="text-sm text-gray-600">{t('Record payments and manage student fees')}</p>
            </button>
            <button
              onClick={() => window.location.href = '/dashboard/bursar/student-registration'}
              className="p-4 bg-green-50 hover:bg-green-100 rounded-lg text-left transition-colors"
            >
              <UserPlusIcon className="w-8 h-8 text-green-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('Register Student')}</h4>
              <p className="text-sm text-gray-600">{t('Add new students with parent accounts')}</p>
            </button>
            <button
              onClick={() => window.location.href = '/dashboard/bursar/reports'}
              className="p-4 bg-purple-50 hover:bg-purple-100 rounded-lg text-left transition-colors"
            >
              <ChartBarIcon className="w-8 h-8 text-purple-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('Financial Reports')}</h4>
              <p className="text-sm text-gray-600">{t('View detailed financial reports')}</p>
            </button>
            <button
              onClick={() => window.location.href = '/dashboard/bursar/overpayments'}
              className="p-4 bg-emerald-50 hover:bg-emerald-100 rounded-lg text-left transition-colors"
            >
              <ReceiptRefundIcon className="w-8 h-8 text-emerald-600 mb-2" />
              <h4 className="font-medium text-gray-900">{t('Overpayments & Refunds')}</h4>
              <p className="text-sm text-gray-600">
                {overpaidCount != null
                  ? `${overpaidCount} ${overpaidCount === 1 ? t('student with overpayments') : t('students with overpayments')}`
                  : t('Review and refund overpayments')}
              </p>
            </button>
          </div>
        </CardBody>
      </Card>
    </div>
  );
} 