'use client';

import { useParams } from 'next/navigation';
import TeacherProfileView from '@/components/teachers/TeacherProfileView';
import { useLanguage } from '@/components/context/LanguageContext';

export default function SuperManagerTeacherProfilePage() {
    const { t } = useLanguage();
    const params = useParams();
    const teacherId = Number(params?.teacherId);

    if (!teacherId || Number.isNaN(teacherId)) {
        return (
            <div className="max-w-4xl mx-auto px-0 py-2 sm:p-6 text-center text-gray-600">{t('Invalid teacher ID.')}</div>
        );
    }

    return (
        <TeacherProfileView
            teacherId={teacherId}
            backHref="/dashboard/super-manager/teacher-management"
            backLabel={t('Back to Teacher Management')}
        />
    );
}
