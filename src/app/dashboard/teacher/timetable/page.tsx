'use client';

import { appDateLocale } from '@/lib/formatDate';
import React, { useState, useEffect, useMemo } from 'react';
import { CalendarDaysIcon, ClockIcon, AcademicCapIcon, BuildingLibraryIcon, ViewColumnsIcon, CalendarIcon, DocumentArrowDownIcon } from '@heroicons/react/24/outline';
import { Card, CardBody, CardHeader, CardTitle, Badge, Button } from "@/components/ui";
import apiService from '../../../../lib/apiService';
import { downloadMyTimetablePdf } from '@/lib/timetablePdf';
import { toast } from 'react-hot-toast';
import useSWR from 'swr';
import { useLanguage } from '@/components/context/LanguageContext';

const DAYS_ORDER = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const DAY_NAMES = {
    'MONDAY': 'Monday',
    'TUESDAY': 'Tuesday',
    'WEDNESDAY': 'Wednesday',
    'THURSDAY': 'Thursday',
    'FRIDAY': 'Friday'
};

interface TimeSlot {
    id: number;
    teacherId: number;
    subjectId: number;
    periodId: number;
    academicYearId: number;
    assignedById: number;
    subClassId: number;
    period: {
        id: number;
        dayOfWeek: string;
        startTime: string;
        endTime: string;
        isBreak: boolean;
        name: string;
    };
    subject: {
        id: number;
        name: string;
        category: string;
    };
    subClass: {
        id: number;
        name: string;
        currentStudents: number;
        classId: number;
        class: {
            id: number;
            name: string;
        };
    };
}

interface TimetableStats {
    totalClasses: number;
    totalSubjects: number;
    weeklyPeriods: number;
    todayClasses: number;
}

interface TeacherTimetableResponse {
    success: boolean;
    data: {
        summary: TimetableStats;
        schedule: TimeSlot[];
    }
}

type ViewMode = 'daily' | 'weekly';

export default function TeacherTimetablePage() {
    const { t } = useLanguage();
    const [isMounted, setIsMounted] = useState(false);
    const [viewMode, setViewMode] = useState<ViewMode>('weekly');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

    const handleDownloadPdf = async () => {
        setIsDownloadingPdf(true);
        try {
            await downloadMyTimetablePdf();
        } finally {
            setIsDownloadingPdf(false);
        }
    };

    useEffect(() => {
        setIsMounted(true);
        // On phones the weekly grid needs heavy sideways scrolling — default to
        // the daily view there; desktop keeps the weekly overview.
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setViewMode('daily');
        }
    }, []);

    // Get current day name
    const getCurrentDay = () => {
        const today = new Date();
        const dayName = today.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
        return dayName;
    };

    // Fetch teacher's timetable
    const {
        data: timetableResponse,
        error: timetableError,
        isLoading: isLoadingTimetable,
    } = useSWR<TeacherTimetableResponse>(
        '/teachers/me/timetable',
        (url: string) => apiService.get(url)
    );

    const schedule = timetableResponse?.data?.schedule || [];
    const summary = timetableResponse?.data?.summary;

    // Process errors
    useEffect(() => {
        if (timetableError) {
            console.error('Timetable Fetch Error:', timetableError);
            toast.error(t('Failed to load your timetable.'));
        }
    }, [timetableError]);

    // Rows come from the teacher's own periods, not from a school-wide period
    // list: a teacher can take classes on both bell schedules (first cycle and
    // second cycle break at different times), so there is no single column set
    // that fits everyone. Distinct time ranges become distinct rows.
    const uniqueTimeSlots = useMemo(() => {
        const timeGroups: { [timeRange: string]: any } = {};
        schedule.forEach(slot => {
            const timeRange = `${slot.period.startTime}-${slot.period.endTime}`;
            if (!timeGroups[timeRange]) {
                timeGroups[timeRange] = {
                    startTime: slot.period.startTime,
                    endTime: slot.period.endTime,
                    name: slot.period.name,
                    timeRange: timeRange,
                };
            }
        });
        return Object.values(timeGroups).sort((a, b) => a.startTime.localeCompare(b.startTime));
    }, [schedule]);

    // Get today's schedule for daily view - group by time slots
    const todaySchedule = useMemo(() => {
        const currentDay = getCurrentDay();
        const todayClasses = schedule.filter(slot => slot.period.dayOfWeek === currentDay);

        // Group classes by time slot
        const timeSlotGroups: { [timeRange: string]: TimeSlot[] } = {};
        todayClasses.forEach(classItem => {
            const timeRange = `${classItem.period.startTime}-${classItem.period.endTime}`;
            if (!timeSlotGroups[timeRange]) {
                timeSlotGroups[timeRange] = [];
            }
            timeSlotGroups[timeRange].push(classItem);
        });

        // Convert to array and sort by time
        return Object.entries(timeSlotGroups)
            .map(([timeRange, classes]) => ({
                timeRange,
                startTime: classes[0].period.startTime,
                endTime: classes[0].period.endTime,
                classes
            }))
            .sort((a, b) => a.startTime.localeCompare(b.startTime));
    }, [schedule]);

    const getSubjectColor = (subjectName: string): string => {
        const colors = [
            'bg-blue-100 text-blue-800 border-blue-500',
            'bg-green-100 text-green-800 border-green-500',
            'bg-purple-100 text-purple-800 border-purple-500',
            'bg-yellow-100 text-yellow-800 border-yellow-500',
            'bg-red-100 text-red-800 border-red-500',
            'bg-indigo-100 text-indigo-800 border-indigo-500',
            'bg-pink-100 text-pink-800 border-pink-500',
        ];
        const hash = subjectName.split('').reduce((a, b) => {
            a = ((a << 5) - a) + b.charCodeAt(0);
            return a & a;
        }, 0);
        return colors[Math.abs(hash) % colors.length];
    };

    const renderCellContent = (day: string, timeSlot: any) => {
        const assignedSlots = schedule.filter(slot =>
            slot.period.dayOfWeek === day &&
            slot.period.startTime === timeSlot.startTime &&
            slot.period.endTime === timeSlot.endTime
        );

        if (assignedSlots.length === 0) {
            return <td key={`${day}-${timeSlot.timeRange}`} className="border h-20 bg-white"></td>;
        }

        if (assignedSlots.length === 1) {
            const assignedSlot = assignedSlots[0];
            const subjectName = assignedSlot.subject.name;
            const subClassName = assignedSlot.subClass.class ? `${assignedSlot.subClass.class.name} - ${assignedSlot.subClass.name}` : assignedSlot.subClass.name;

            return (
                <td key={`${day}-${timeSlot.timeRange}`} className={`border h-20 p-1 align-top ${getSubjectColor(subjectName)}`}>
                    <div className="h-full flex flex-col justify-center text-center">
                        <div className="font-semibold text-xs truncate px-1">{subjectName}</div>
                        <div className="text-xs text-gray-600 truncate px-1">{subClassName}</div>
                    </div>
                </td>
            );
        }

        // Handle multiple classes in the same time slot
        const slot1 = assignedSlots[0];
        const slot2 = assignedSlots[1];

        const subject1Name = slot1.subject.name;
        const subject2Name = slot2.subject.name;

        const class1Name = slot1.subClass.class ? `${slot1.subClass.class.name} - ${slot1.subClass.name}` : slot1.subClass.name;
        const class2Name = slot2.subClass.class ? `${slot2.subClass.class.name} - ${slot2.subClass.name}` : slot2.subClass.name;

        const color1 = getSubjectColor(subject1Name);
        const color2 = getSubjectColor(subject2Name);

        return (
            <td key={`${day}-${timeSlot.timeRange}`} className="border h-20 p-0 relative overflow-hidden">
                {/* Split diagonal background */}
                <div className="absolute inset-0">
                    <div
                        className={`absolute inset-0 ${color1}`}
                        style={{
                            clipPath: 'polygon(0 0, 100% 0, 0 100%)'
                        }}
                    ></div>
                    <div
                        className={`absolute inset-0 ${color2}`}
                        style={{
                            clipPath: 'polygon(100% 0, 100% 100%, 0 100%)'
                        }}
                    ></div>
                </div>

                {/* Diagonal line */}
                <div
                    className="absolute border-t-2 border-gray-700 transform rotate-45 origin-center"
                    style={{
                        width: '141%', // sqrt(2) * 100% to cover diagonal
                        top: '50%',
                        left: '-20%',
                        transformOrigin: 'center'
                    }}
                ></div>

                {/* Content for first class (top-left) */}
                <div className="absolute top-0 left-0 w-full h-1/2 flex flex-col justify-center items-start p-1">
                    <div className="text-xs font-semibold truncate max-w-full">{subject1Name}</div>
                    <div className="text-xs text-gray-600 truncate max-w-full">{class1Name}</div>
                </div>

                {/* Content for second class (bottom-right) */}
                <div className="absolute bottom-0 right-0 w-full h-1/2 flex flex-col justify-center items-end p-1">
                    <div className="text-xs font-semibold truncate max-w-full text-right">{subject2Name}</div>
                    <div className="text-xs text-gray-600 truncate max-w-full text-right">{class2Name}</div>
                </div>

                {/* Show additional classes indicator if more than 2 */}
                {assignedSlots.length > 2 && (
                    <div className="absolute top-1 right-1 bg-red-500 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center font-bold">
                        +{assignedSlots.length - 2}
                    </div>
                )}
            </td>
        );
    };

    // Daily View Component
    const DailyView = () => {
        const currentDay = getCurrentDay();
        const dayName = DAY_NAMES[currentDay as keyof typeof DAY_NAMES] || currentDay;

        return (
            <div className="bg-white rounded-lg shadow">
                <div className="p-4 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4 sm:mb-6">
                        <h2 className="text-lg sm:text-xl font-semibold text-gray-900">
                            {t("Today's Schedule")} - {dayName}
                        </h2>
                        <div className="text-sm text-gray-500">
                            {new Date().toLocaleDateString(appDateLocale(), {
                                weekday: 'long',
                                year: 'numeric',
                                month: 'long',
                                day: 'numeric'
                            })}
                        </div>
                    </div>

                    {todaySchedule.length === 0 ? (
                        <div className="text-center py-12">
                            <CalendarIcon className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                            <h3 className="text-lg font-medium text-gray-900 mb-2">{t('No Classes Today')}</h3>
                            <p className="text-gray-500">{t('You have no scheduled classes for today.')}</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {todaySchedule.map((timeSlotGroup) => {
                                const timeRange = `${timeSlotGroup.startTime.substring(0, 5)} - ${timeSlotGroup.endTime.substring(0, 5)}`;

                                if (timeSlotGroup.classes.length === 1) {
                                    // Single class in this time slot
                                    const classItem = timeSlotGroup.classes[0];
                                    const subjectName = classItem.subject.name;
                                    const className = classItem.subClass.class ?
                                        `${classItem.subClass.class.name} - ${classItem.subClass.name}` :
                                        classItem.subClass.name;

                                    return (
                                        <div key={timeSlotGroup.timeRange} className={`border border-l-4 rounded-lg p-4 ${getSubjectColor(subjectName).replace('border-', 'border-l-')}`}>
                                            <div className="flex items-center justify-between">
                                                <div className="flex-1">
                                                    <div className="flex items-center space-x-3">
                                                        <ClockIcon className="h-5 w-5 text-gray-500" />
                                                        <span className="font-semibold text-gray-900">{timeRange}</span>
                                                    </div>
                                                    <div className="mt-2">
                                                        <h3 className="text-lg font-bold text-gray-900">{subjectName}</h3>
                                                        <p className="text-gray-600">{className}</p>
                                                        <p className="text-sm text-gray-500">{classItem.subClass.currentStudents} {t('students')}</p>
                                                    </div>
                                                </div>
                                                <div className="text-right">
                                                    <Badge variant="outline" className="text-xs">
                                                        {classItem.subject.category.replace(/_/g, ' ')}
                                                    </Badge>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                } else {
                                    // Multiple classes in the same time slot
                                    const class1 = timeSlotGroup.classes[0];
                                    const class2 = timeSlotGroup.classes[1];
                                    const subject1Name = class1.subject.name;
                                    const subject2Name = class2.subject.name;
                                    const class1Name = class1.subClass.class ? `${class1.subClass.class.name} - ${class1.subClass.name}` : class1.subClass.name;
                                    const class2Name = class2.subClass.class ? `${class2.subClass.class.name} - ${class2.subClass.name}` : class2.subClass.name;
                                    const color1 = getSubjectColor(subject1Name);
                                    const color2 = getSubjectColor(subject2Name);

                                    return (
                                        <div key={timeSlotGroup.timeRange} className="border rounded-lg overflow-hidden relative">
                                            {/* Time header */}
                                            <div className="bg-gray-50 p-3 border-b">
                                                <div className="flex items-center space-x-3">
                                                    <ClockIcon className="h-5 w-5 text-gray-500" />
                                                    <span className="font-semibold text-gray-900">{timeRange}</span>
                                                    {timeSlotGroup.classes.length > 2 && (
                                                        <Badge variant="outline" className="text-xs">
                                                            +{timeSlotGroup.classes.length - 2} {t('more')}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Split content area */}
                                            <div className="h-24 relative">
                                                {/* Split diagonal background */}
                                                <div className="absolute inset-0">
                                                    <div
                                                        className={`absolute inset-0 ${color1}`}
                                                        style={{
                                                            clipPath: 'polygon(0 0, 100% 0, 0 100%)'
                                                        }}
                                                    ></div>
                                                    <div
                                                        className={`absolute inset-0 ${color2}`}
                                                        style={{
                                                            clipPath: 'polygon(100% 0, 100% 100%, 0 100%)'
                                                        }}
                                                    ></div>
                                                </div>

                                                {/* Diagonal line */}
                                                <div
                                                    className="absolute border-t-2 border-gray-700 transform rotate-45 origin-center"
                                                    style={{
                                                        width: '141%',
                                                        top: '50%',
                                                        left: '-20%',
                                                        transformOrigin: 'center'
                                                    }}
                                                ></div>

                                                {/* Content for first class (top-left) */}
                                                <div className="absolute top-0 left-0 w-full h-full flex flex-col justify-center items-start p-3">
                                                    <div className="text-sm font-bold truncate max-w-[70%]">{subject1Name}</div>
                                                    <div className="text-xs text-gray-600 truncate max-w-[70%]">{class1Name}</div>
                                                    <div className="text-xs text-gray-500">{class1.subClass.currentStudents} {t('students')}</div>
                                                </div>

                                                {/* Content for second class (bottom-right) */}
                                                <div className="absolute bottom-0 right-0 w-full h-full flex flex-col justify-center items-end p-3">
                                                    <div className="text-sm font-bold truncate max-w-[70%] text-right">{subject2Name}</div>
                                                    <div className="text-xs text-gray-600 truncate max-w-[70%] text-right">{class2Name}</div>
                                                    <div className="text-xs text-gray-500 text-right">{class2.subClass.currentStudents} {t('students')}</div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                }
                            })}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    // Weekly View Component  
    const WeeklyView = () => (
        <div className="bg-white rounded-lg shadow w-full">
            <div className="p-4">
                <div className="w-full border rounded-lg">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200 text-xs">
                            <thead className="bg-gray-50 sticky top-0 z-10">
                                <tr>
                                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider border-r sticky left-0 bg-gray-50 z-20 min-w-[120px]">
                                        {t('Period / Time')}
                                    </th>
                                    {DAYS_ORDER.map(day => (
                                        <th key={day} className="px-3 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider border-r min-w-[140px]">
                                            {DAY_NAMES[day as keyof typeof DAY_NAMES]}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {uniqueTimeSlots.map((timeSlot) => {
                                    const timeRange = `${timeSlot.startTime?.substring(0, 5) || ''} - ${timeSlot.endTime?.substring(0, 5) || ''}`;

                                    return (
                                        <tr key={timeSlot.timeRange} className="border-b hover:bg-gray-50">
                                            <th className="px-2 py-2 border-r bg-gray-50 font-medium text-gray-800 sticky left-0 z-10 min-w-[120px]">
                                                <div className="text-center text-sm font-semibold">{timeRange}</div>
                                                <div className="text-xs text-gray-500 font-normal text-center mt-1">
                                                    {timeSlot.name}
                                                </div>
                                            </th>
                                            {DAYS_ORDER.map(day => renderCellContent(day, timeSlot))}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );

    // Prevent hydration mismatch by not rendering dynamic content until mounted
    if (!isMounted || isLoadingTimetable) {
        return (
            <div className="px-0 py-2 sm:p-6 space-y-6">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-3xl font-bold">{t('My Timetable')}</h1>
                        <p className="text-gray-600">{t('View your class schedule and teaching assignments')}</p>
                    </div>
                </div>
                <div className="text-center py-12">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                    <p className="mt-4 text-gray-500">{t('Loading timetable...')}</p>
                </div>
            </div>
        );
    }

    return (
        <div className="px-0 py-2 sm:p-6 space-y-4 sm:space-y-6">
            {/* Header with View Toggle */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold">{t('My Timetable')}</h1>
                    <p className="text-sm sm:text-base text-gray-600">{t('View your class schedule and teaching assignments')}</p>
                </div>
                <div className="flex items-center space-x-2">
                    <Button
                        variant={viewMode === 'daily' ? 'solid' : 'outline'}
                        size="sm"
                        onClick={() => setViewMode('daily')}
                        className="flex items-center space-x-2"
                    >
                        <CalendarIcon className="h-4 w-4" />
                        <span>{t('Daily')}</span>
                    </Button>
                    <Button
                        variant={viewMode === 'weekly' ? 'solid' : 'outline'}
                        size="sm"
                        onClick={() => setViewMode('weekly')}
                        className="flex items-center space-x-2"
                    >
                        <ViewColumnsIcon className="h-4 w-4" />
                        <span>{t('Weekly')}</span>
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDownloadPdf}
                        disabled={isDownloadingPdf || schedule.length === 0}
                        className="flex items-center space-x-2"
                        title={t('Download your timetable as a print-ready PDF')}
                    >
                        <DocumentArrowDownIcon className="h-4 w-4" />
                        <span>{isDownloadingPdf ? t('Preparing...') : t('PDF')}</span>
                    </Button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                <Card>
                    <CardBody className="flex items-center">
                        <CalendarDaysIcon className="h-8 w-8 text-blue-600 mr-3" />
                        <div>
                            <p className="text-sm text-gray-600">{t('Total Classes')}</p>
                            <p className="text-2xl font-bold">{summary?.totalClasses || 0}</p>
                        </div>
                    </CardBody>
                </Card>
                <Card>
                    <CardBody className="flex items-center">
                        <AcademicCapIcon className="h-8 w-8 text-green-600 mr-3" />
                        <div>
                            <p className="text-sm text-gray-600">{t('Subjects')}</p>
                            <p className="text-2xl font-bold">{summary?.totalSubjects || 0}</p>
                        </div>
                    </CardBody>
                </Card>
                <Card>
                    <CardBody className="flex items-center">
                        <ClockIcon className="h-8 w-8 text-purple-600 mr-3" />
                        <div>
                            <p className="text-sm text-gray-600">{t('Weekly Periods')}</p>
                            <p className="text-2xl font-bold">{summary?.weeklyPeriods ?? 0}</p>
                        </div>
                    </CardBody>
                </Card>
                <Card>
                    <CardBody className="flex items-center">
                        <BuildingLibraryIcon className="h-8 w-8 text-orange-600 mr-3" />
                        <div>
                            <p className="text-sm text-gray-600">{t("Today's Classes")}</p>
                            <p className="text-2xl font-bold">{summary?.todayClasses || 0}</p>
                        </div>
                    </CardBody>
                </Card>
            </div>

            {/* Timetable Content */}
            {schedule.length === 0 && !isLoadingTimetable ? (
                <Card>
                    <CardBody className="text-center py-12">
                        <CalendarDaysIcon className="h-16 w-16 text-gray-300 mx-auto mb-4" />
                        <h3 className="text-lg font-medium text-gray-900 mb-2">{t('No Timetable Available')}</h3>
                        <p className="text-gray-500">{t('Your timetable has not been assigned yet. Please contact the administration.')}</p>
                    </CardBody>
                </Card>
            ) : (
                <>
                    {viewMode === 'daily' ? <DailyView /> : <WeeklyView />}
                </>
            )}
        </div>
    );
} 