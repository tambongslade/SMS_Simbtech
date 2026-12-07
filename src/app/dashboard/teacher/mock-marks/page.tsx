'use client';

// Teachers: enter the marks of a mock exam (Form 5 / Upper Sixth) for the subjects they teach.

import { useEffect, useState } from 'react';
import apiService from '@/lib/apiService';
import { useLanguage } from '@/components/context/LanguageContext';
import { MockMarkSheet, type MockSummary } from '@/components/mock/MockMarkSheet';

export default function TeacherMockMarksPage() {
  const { t } = useLanguage();
  const [mocks, setMocks] = useState<MockSummary[] | null>(null);
  useEffect(() => {
    apiService.get<{ data: MockSummary[] }>('/mock-exams')
      .then(res => setMocks(res.data || []))
      .catch(() => setMocks([]));
  }, []);
  return (
    <div className="space-y-4 px-0 py-2 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{t('Mock Exam Marks')}</h1>
        <p className="text-sm text-gray-500">{t('Enter each student’s mark out of 20; the GCE grade is shown beside it.')}</p>
      </div>
      {mocks === null ? <p className="text-sm text-gray-500">{t('Loading...')}</p> : <MockMarkSheet mocks={mocks} />}
    </div>
  );
}
