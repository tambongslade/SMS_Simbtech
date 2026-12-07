'use client';

// Printable-forms hub, shared by bursar and secretary. The form-type picker
// is a plain radio list rather than a hardcoded page specifically so a new
// form type is a small addition later, not a redesign.
//
// Six form types:
// - Attendance Form: pick one or more classes -> one register PDF per class
//   (each class gets its own download, not one combined PDF, so a class
//   teacher only ever has to print their own sheet), Monday-Saturday across
//   the top, an empty box per student per day for a manual present/absent
//   mark, and a blank "Week: ____" line at the top filled in by hand.
// - Student Form: same class/subclass picker as Attendance, but one plain
//   blank column instead of a Mon-Sat grid -- for whatever the class teacher
//   needs to note by hand against each student.
// - Teacher Form: same idea as Student Form but for the whole teaching
//   staff -- no class picker (teachers aren't grouped by class), one PDF,
//   one blank column.
// - Teacher Weekly Periods: not a blank form -- a printed report of every
//   teacher's actual period count this week (GET /users/teachers/roster),
//   the same period-count logic used on the Teacher Timetable/Overview
//   pages (a count, not summed hours -- see that fix's commit message).
// - Mark Sheet: pick classes plus one subject -> one sheet per subclass with
//   Name of Student | Sex | 1st..6th Seq columns left empty for the teacher.
//   Unlike the others this PDF is rendered server-side
//   (GET /exams/marksheet/pdf) so it carries the school letterhead.
//
// - Class List: pick classes -> one combined PDF (landscape or portrait) on the school
//   letterhead (GET /exams/classlist/pdf, one request with all subClassIds), each
//   class starting on its own page: only the student names are filled in,
//   every other column is empty.
//
// All of these are paper forms/reports, not digital records -- nothing here
// is saved back to the server.

import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { saveFile } from '@/lib/download';
import jsPDF from 'jspdf';
import {
    ClipboardDocumentCheckIcon,
    PrinterIcon,
    DocumentTextIcon,
} from '@heroicons/react/24/outline';
import { Card, CardHeader, CardTitle, CardBody, Button } from '@/components/ui';
import { useAuth } from '@/components/context/AuthContext';
import apiService from '@/lib/apiService';
import { sortClassesByLevel } from '@/lib/classOrdering';

// Not pdf.save(): that builds a blob: anchor, which the mobile app's web view
// refuses to download. saveFile routes it natively there.
const savePdf = (pdf: jsPDF, filename: string) => {
    saveFile(pdf.output('blob'), filename).catch((err: unknown) => {
        toast.error(err instanceof Error ? err.message : 'Failed to download PDF');
    });
};


interface SubClassBrief {
    id: number;
    name: string;
}
interface ClassBrief {
    id: number;
    name: string;
    subClasses: SubClassBrief[];
}

interface EnrolledStudent {
    student: {
        id: number;
        name: string;
        matricule: string;
    };
}

interface TeacherRosterEntry {
    id: number;
    name: string;
    matricule: string | null;
    weeklyPeriods: number;
}

const CLASS_LIST_MAX_COLUMNS = 20;

// What an extra Class List column can show; 'empty' leaves it blank to fill in by hand.
const CLASS_LIST_FIELD_OPTIONS = [
    { value: 'empty', label: 'Empty (fill in by hand)' },
    { value: 'matricule', label: 'Matricule' },
    { value: 'sex', label: 'Sex' },
    { value: 'date_of_birth', label: 'Date of birth' },
    { value: 'place_of_birth', label: 'Place of birth' },
    { value: 'residence', label: 'Residence' },
    { value: 'repeater', label: 'Repeater' },
    { value: 'student_type', label: 'New / Old student' },
    { value: 'parent_name', label: 'Parent / guardian name' },
    { value: 'parent_phone', label: 'Parent phone' },
];

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const FORM_TYPES = [
    {
        key: 'attendance',
        label: 'Attendance Form',
        description: 'Monday–Saturday register, one empty box per student per day for a manual present/absent mark.',
    },
    {
        key: 'student-blank',
        label: 'Student Form',
        description: 'List of students with one blank column for whatever needs to be noted by hand.',
    },
    {
        key: 'teacher-blank',
        label: 'Teacher Form',
        description: 'List of the whole teaching staff with one blank column for whatever needs to be noted by hand.',
    },
    {
        key: 'teacher-periods',
        label: 'Teacher Weekly Periods',
        description: 'Every teacher with the number of periods they actually have this week.',
    },
    {
        key: 'marksheet',
        label: 'Mark Sheet',
        description: 'One subject per class: student name, sex and empty columns for the 1st–6th sequence marks.',
    },
    {
        key: 'classlist',
        label: 'Class List',
        description: 'Class list on the school letterhead, landscape or portrait: student names, with a chosen number of empty columns or none.',
    },
    // Future form types go here.
] as const;
type FormTypeKey = typeof FORM_TYPES[number]['key'];

// Attendance and Student Form both need a class/subclass picked; the two
// teacher-based forms cover the whole staff at once, so there's nothing to pick.
const NEEDS_CLASS_SELECTION: Record<FormTypeKey, boolean> = {
    'attendance': true,
    'student-blank': true,
    'teacher-blank': false,
    'teacher-periods': false,
    'marksheet': true,
    'classlist': true,
};

const slug = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

function generateAttendancePdf(opts: {
    className: string;
    subClassName: string;
    academicYearName?: string;
    students: EnrolledStudent[];
}) {
    const { className, subClassName, academicYearName, students } = opts;

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = 210;
    const pageHeight = 297;
    const marginX = 12;
    const usableWidth = pageWidth - marginX * 2;
    const bottomMargin = 16;
    let y = 16;

    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('ATTENDANCE FORM', marginX, y);
    y += 7;
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.text(
        `${className} · ${subClassName}${academicYearName ? ` · ${academicYearName}` : ''}`,
        marginX, y,
    );
    y += 9;

    // Blank line for the class teacher to fill in by hand.
    pdf.setFontSize(11);
    pdf.text('Week:', marginX, y);
    pdf.setDrawColor(120);
    pdf.line(marginX + 14, y + 1, marginX + 90, y + 1);
    y += 10;

    // Columns: # | Matricule | Student Name | Mon..Sat (one box each)
    const numW = 8;
    const matW = 26;
    const nameW = 56;
    const dayW = (usableWidth - numW - matW - nameW) / DAYS.length;
    const cols = [
        { label: '#', width: numW },
        { label: 'Matricule', width: matW },
        { label: 'Student Name', width: nameW },
        ...DAYS.map(d => ({ label: d, width: dayW })),
    ];
    const colX: number[] = [];
    let cursorX = marginX;
    for (const c of cols) { colX.push(cursorX); cursorX += c.width; }

    const rowHeight = 8;
    const boxSize = 4.5;

    const drawHeader = () => {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        cols.forEach((c, i) => {
            if (i < 3) {
                pdf.text(c.label, colX[i], y);
            } else {
                // Center the day label over its box column.
                const textWidth = pdf.getTextWidth(c.label);
                pdf.text(c.label, colX[i] + (c.width - textWidth) / 2, y);
            }
        });
        y += 2;
        pdf.setDrawColor(160);
        pdf.line(marginX, y, marginX + usableWidth, y);
        y += 6;
        pdf.setFont('helvetica', 'normal');
    };

    drawHeader();

    if (students.length === 0) {
        pdf.setFontSize(9);
        pdf.setTextColor(120);
        pdf.text('No enrolled students found for this class.', marginX, y);
        pdf.setTextColor(0);
    }

    students.forEach((s, i) => {
        if (y > pageHeight - bottomMargin) {
            pdf.addPage();
            y = 16;
            drawHeader();
        }
        pdf.setFontSize(8);
        const name = s.student.name.length > 34 ? `${s.student.name.slice(0, 32)}…` : s.student.name;
        pdf.text(String(i + 1), colX[0], y);
        pdf.text(s.student.matricule || '—', colX[1], y);
        pdf.text(name, colX[2], y);

        pdf.setDrawColor(150);
        DAYS.forEach((_, di) => {
            const colIndex = 3 + di;
            const boxX = colX[colIndex] + (cols[colIndex].width - boxSize) / 2;
            const boxY = y - boxSize + 1.5;
            pdf.rect(boxX, boxY, boxSize, boxSize);
        });

        y += rowHeight;
    });

    savePdf(pdf, `attendance-form-${slug(className)}-${slug(subClassName)}.pdf`);
}

// Shared by the Student Form and Teacher Form: # | Matricule | Name | one
// wide blank box per row for whatever needs to be noted by hand.
function generateBlankColumnPdf(opts: {
    title: string;
    subtitle: string;
    blankColumnLabel: string;
    people: { name: string; matricule: string | null }[];
    emptyMessage: string;
    filename: string;
}) {
    const { title, subtitle, blankColumnLabel, people, emptyMessage, filename } = opts;

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = 210;
    const pageHeight = 297;
    const marginX = 12;
    const usableWidth = pageWidth - marginX * 2;
    const bottomMargin = 16;
    let y = 16;

    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text(title, marginX, y);
    y += 7;
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.text(subtitle, marginX, y);
    y += 9;

    // Columns: # | Matricule | Name | blank box column
    const numW = 8;
    const matW = 28;
    const nameW = 72;
    const blankW = usableWidth - numW - matW - nameW;
    const cols = [
        { label: '#', width: numW },
        { label: 'Matricule', width: matW },
        { label: 'Name', width: nameW },
        { label: blankColumnLabel, width: blankW },
    ];
    const colX: number[] = [];
    let cursorX = marginX;
    for (const c of cols) { colX.push(cursorX); cursorX += c.width; }

    const rowHeight = 10;

    const drawHeader = () => {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        cols.forEach((c, i) => pdf.text(c.label, colX[i], y));
        y += 2;
        pdf.setDrawColor(160);
        pdf.line(marginX, y, marginX + usableWidth, y);
        y += 6;
        pdf.setFont('helvetica', 'normal');
    };

    drawHeader();

    if (people.length === 0) {
        pdf.setFontSize(9);
        pdf.setTextColor(120);
        pdf.text(emptyMessage, marginX, y);
        pdf.setTextColor(0);
    }

    people.forEach((p, i) => {
        if (y > pageHeight - bottomMargin) {
            pdf.addPage();
            y = 16;
            drawHeader();
        }
        pdf.setFontSize(9);
        const name = p.name.length > 44 ? `${p.name.slice(0, 42)}…` : p.name;
        pdf.text(String(i + 1), colX[0], y);
        pdf.text(p.matricule || '—', colX[1], y);
        pdf.text(name, colX[2], y);

        pdf.setDrawColor(150);
        pdf.rect(colX[3], y - rowHeight + 3.5, blankW - 4, rowHeight - 4);

        y += rowHeight;
    });

    savePdf(pdf, filename);
}

// Weekly Periods report: same layout as generateBlankColumnPdf, but the last
// column is real data (each teacher's actual period count), not a blank box.
function generateTeacherPeriodsPdf(opts: {
    subtitle: string;
    teachers: TeacherRosterEntry[];
}) {
    const { subtitle, teachers } = opts;

    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = 210;
    const pageHeight = 297;
    const marginX = 12;
    const usableWidth = pageWidth - marginX * 2;
    const bottomMargin = 16;
    let y = 16;

    pdf.setFontSize(14);
    pdf.setFont('helvetica', 'bold');
    pdf.text('TEACHER WEEKLY PERIODS', marginX, y);
    y += 7;
    pdf.setFontSize(10);
    pdf.setFont('helvetica', 'normal');
    pdf.text(subtitle, marginX, y);
    y += 9;

    const numW = 8;
    const matW = 28;
    const nameW = 92;
    const periodsW = usableWidth - numW - matW - nameW;
    const cols = [
        { label: '#', width: numW },
        { label: 'Matricule', width: matW },
        { label: 'Teacher Name', width: nameW },
        { label: 'Weekly Periods', width: periodsW },
    ];
    const colX: number[] = [];
    let cursorX = marginX;
    for (const c of cols) { colX.push(cursorX); cursorX += c.width; }

    const rowHeight = 8;

    const drawHeader = () => {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        cols.forEach((c, i) => pdf.text(c.label, colX[i], y));
        y += 2;
        pdf.setDrawColor(160);
        pdf.line(marginX, y, marginX + usableWidth, y);
        y += 6;
        pdf.setFont('helvetica', 'normal');
    };

    drawHeader();

    if (teachers.length === 0) {
        pdf.setFontSize(9);
        pdf.setTextColor(120);
        pdf.text('No teachers found.', marginX, y);
        pdf.setTextColor(0);
    }

    teachers.forEach((t, i) => {
        if (y > pageHeight - bottomMargin) {
            pdf.addPage();
            y = 16;
            drawHeader();
        }
        pdf.setFontSize(9);
        const name = t.name.length > 56 ? `${t.name.slice(0, 54)}…` : t.name;
        pdf.text(String(i + 1), colX[0], y);
        pdf.text(t.matricule || '—', colX[1], y);
        pdf.text(name, colX[2], y);
        pdf.text(String(t.weeklyPeriods), colX[3], y);
        y += rowHeight;
    });

    savePdf(pdf, 'teacher-weekly-periods.pdf');
}

export default function PrintableFormsHub() {
    const { selectedAcademicYear } = useAuth();

    const [formType, setFormType] = useState<FormTypeKey>('attendance');
    const [classes, setClasses] = useState<ClassBrief[]>([]);
    const [isLoadingClasses, setIsLoadingClasses] = useState(true);
    const [selectedSubclassIds, setSelectedSubclassIds] = useState<number[]>([]);
    const [isGenerating, setIsGenerating] = useState(false);
    const [subjects, setSubjects] = useState<{ id: number; name: string }[]>([]);
    const [selectedSubjectId, setSelectedSubjectId] = useState<number | ''>('');
    const [classListColumns, setClassListColumns] = useState<string>('5');
    const [classListOrientation, setClassListOrientation] = useState<'landscape' | 'portrait'>('landscape');
    const [classListNamesOnly, setClassListNamesOnly] = useState(false);
    const [classListFields, setClassListFields] = useState<string[]>([]);
    const [classListDocumentTitle, setClassListDocumentTitle] = useState('');
    const [classListColumnLabels, setClassListColumnLabels] = useState<string[]>([]);

    useEffect(() => {
        let cancelled = false;
        setIsLoadingClasses(true);
        apiService
            .get<{ success: boolean; data: (ClassBrief & { sub_classes?: SubClassBrief[] })[] }>(
                '/classes?includeSubClasses=true'
            )
            .then((res) => {
                if (cancelled) return;
                const raw = res?.data ?? [];
                // Some endpoints in this codebase still answer snake_case on
                // older builds -- tolerate sub_classes as a fallback.
                const normalised = raw.map((c) => ({
                    id: c.id,
                    name: c.name,
                    subClasses: c.subClasses ?? c.sub_classes ?? [],
                }));
                setClasses(sortClassesByLevel(normalised));
            })
            .catch((err: unknown) => {
                if (!cancelled) toast.error(err instanceof Error ? err.message : 'Failed to load classes.');
            })
            .finally(() => {
                if (!cancelled) setIsLoadingClasses(false);
            });
        return () => { cancelled = true; };
    }, []);

    // Only needed for the Mark Sheet, so fetched lazily the first time it's picked.
    useEffect(() => {
        if (formType !== 'marksheet' || subjects.length > 0) return;
        apiService
            .get<{ success: boolean; data: { id: number; name: string }[] }>('/subjects?limit=200')
            .then((res) => setSubjects((res?.data ?? []).slice().sort((a, b) => a.name.localeCompare(b.name))))
            .catch((err: unknown) => toast.error(err instanceof Error ? err.message : 'Failed to load subjects.'));
    }, [formType, subjects.length]);

    const handleClassCheckboxChange = (cls: ClassBrief, isChecked: boolean) => {
        const subIds = cls.subClasses.map(s => s.id);
        setSelectedSubclassIds(prev => {
            const withoutClass = prev.filter(id => !subIds.includes(id));
            return isChecked ? [...withoutClass, ...subIds] : withoutClass;
        });
    };

    const handleSubclassCheckboxChange = (subClassId: number, isChecked: boolean) => {
        setSelectedSubclassIds(prev => {
            if (isChecked) return prev.includes(subClassId) ? prev : [...prev, subClassId];
            return prev.filter(id => id !== subClassId);
        });
    };

    const needsClassSelection = NEEDS_CLASS_SELECTION[formType];

    const handleGenerateClassBased = async () => {
        if (selectedSubclassIds.length === 0) {
            toast.error('Select at least one class first.');
            return;
        }
        if (formType === 'marksheet' && !selectedSubjectId) {
            toast.error('Select a subject first.');
            return;
        }

        // Selection order follows academic class order, not click order, so
        // multiple downloads come out Form 1 -> Form 5 regardless of how they
        // were ticked.
        const targets: { subClassId: number; className: string; subClassName: string }[] = [];
        for (const cls of classes) {
            for (const sub of cls.subClasses) {
                if (selectedSubclassIds.includes(sub.id)) {
                    targets.push({ subClassId: sub.id, className: cls.name, subClassName: sub.name });
                }
            }
        }

        setIsGenerating(true);

        // Class List: every selected class goes into one combined PDF (one
        // request, comma-separated subClassIds), each class starting on its
        // own page server-side -- not a separate download per class.
        if (formType === 'classlist') {
            const toastId = toast.loading(`Preparing class list${targets.length === 1 ? '' : ` (${targets.length} classes)`}...`);
            try {
                const qs = new URLSearchParams({
                    subClassId: targets.map(t => t.subClassId).join(','),
                    columns: String(classListColumnCount),
                    orientation: classListOrientation,
                    namesOnly: String(classListNamesOnly),
                    fields: classListFieldChoices.join(','),
                });
                if (selectedAcademicYear?.id) qs.set('academicYearId', String(selectedAcademicYear.id));
                if (classListDocumentTitle.trim()) qs.set('documentTitle', classListDocumentTitle.trim());
                if (classListColumnLabelChoices.some(l => l.trim())) qs.set('columnLabels', JSON.stringify(classListColumnLabelChoices));
                const blob = await apiService.get<Blob>(`/exams/classlist/pdf?${qs.toString()}`, undefined, 'blob');
                const filename = targets.length === 1
                    ? `class-list-${slug(targets[0].className)}-${slug(targets[0].subClassName)}.pdf`
                    : `class-list-combined-${targets.length}-classes.pdf`;
                await saveFile(blob, filename, 'application/pdf');
                toast.success('Downloaded 1 PDF.', { id: toastId });
            } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Failed to generate class list.', { id: toastId });
            } finally {
                setIsGenerating(false);
            }
            return;
        }

        const toastId = toast.loading(`Preparing ${targets.length} PDF${targets.length === 1 ? '' : 's'}...`);
        let succeeded = 0;
        const failed: string[] = [];

        for (const target of targets) {
            try {
                if (formType === 'marksheet') {
                    const qs = new URLSearchParams({
                        subClassId: String(target.subClassId),
                        subjectId: String(selectedSubjectId),
                        blank: 'true',
                    });
                    if (selectedAcademicYear?.id) qs.set('academicYearId', String(selectedAcademicYear.id));
                    const blob = await apiService.get<Blob>(`/exams/marksheet/pdf?${qs.toString()}`, undefined, 'blob');
                    const subjectName = subjects.find(s => s.id === selectedSubjectId)?.name ?? 'subject';
                    await saveFile(blob, `mark-sheet-${slug(subjectName)}-${slug(target.subClassName)}.pdf`, 'application/pdf');
                    succeeded++;
                    continue;
                }
                const params = selectedAcademicYear?.id
                    ? `?academic_year_id=${selectedAcademicYear.id}`
                    : '';
                const res = await apiService.get<{ success: boolean; data: EnrolledStudent[] }>(
                    `/students/subclass/${target.subClassId}${params}`
                );
                const students = (res?.data ?? []).slice().sort((a, b) =>
                    (a.student?.name || '').localeCompare(b.student?.name || '', undefined, { sensitivity: 'base' })
                );
                if (formType === 'attendance') {
                    generateAttendancePdf({
                        className: target.className,
                        subClassName: target.subClassName,
                        academicYearName: selectedAcademicYear?.name,
                        students,
                    });
                } else {
                    generateBlankColumnPdf({
                        title: 'STUDENT FORM',
                        subtitle: `${target.className} · ${target.subClassName}${selectedAcademicYear?.name ? ` · ${selectedAcademicYear.name}` : ''}`,
                        blankColumnLabel: '',
                        people: students.map(s => ({ name: s.student.name, matricule: s.student.matricule })),
                        emptyMessage: 'No enrolled students found for this class.',
                        filename: `student-form-${slug(target.className)}-${slug(target.subClassName)}.pdf`,
                    });
                }
                succeeded++;
            } catch {
                failed.push(`${target.className} ${target.subClassName}`);
            }
        }

        setIsGenerating(false);
        if (failed.length === 0) {
            toast.success(`Downloaded ${succeeded} PDF${succeeded === 1 ? '' : 's'}.`, { id: toastId });
        } else if (succeeded > 0) {
            toast.error(`Downloaded ${succeeded}, failed: ${failed.join(', ')}`, { id: toastId });
        } else {
            toast.error('Failed to generate PDFs.', { id: toastId });
        }
    };

    // Teacher Form / Teacher Weekly Periods: one PDF covering the whole
    // staff, sourced from the same roster endpoint (it already carries the
    // period count, used or ignored depending on which form was picked).
    const handleGenerateTeacherBased = async () => {
        setIsGenerating(true);
        const toastId = toast.loading('Preparing PDF...');
        try {
            const params = selectedAcademicYear?.id ? `?academic_year_id=${selectedAcademicYear.id}` : '';
            const res = await apiService.get<{ success: boolean; data: TeacherRosterEntry[] }>(
                `/users/teachers/roster${params}`
            );
            const teachers = (res?.data ?? []).slice();

            if (formType === 'teacher-periods') {
                generateTeacherPeriodsPdf({
                    subtitle: selectedAcademicYear?.name || '',
                    teachers,
                });
            } else {
                generateBlankColumnPdf({
                    title: 'TEACHER FORM',
                    subtitle: selectedAcademicYear?.name || '',
                    blankColumnLabel: '',
                    people: teachers.map(t => ({ name: t.name, matricule: t.matricule })),
                    emptyMessage: 'No teachers found.',
                    filename: 'teacher-form.pdf',
                });
            }
            toast.success('PDF downloaded.', { id: toastId });
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to generate PDF.', { id: toastId });
        } finally {
            setIsGenerating(false);
        }
    };

    const classListColumnCount = Math.min(Math.max(parseInt(classListColumns, 10) || 0, 0), CLASS_LIST_MAX_COLUMNS);

    // One choice per extra column; columns the user has not touched stay empty.
    const classListFieldChoices = Array.from({ length: classListColumnCount }, (_, i) => classListFields[i] || 'empty');
    // One custom header override per extra column; '' means "use the field's default label".
    const classListColumnLabelChoices = Array.from({ length: classListColumnCount }, (_, i) => classListColumnLabels[i] || '');

    const handleGenerate = () => (needsClassSelection ? handleGenerateClassBased() : handleGenerateTeacherBased());

    return (
        <div className="px-0 py-2 sm:p-4 md:p-6 space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <DocumentTextIcon className="w-7 h-7 text-indigo-600" />
                    Forms
                </h1>
                <p className="text-sm text-gray-500 mt-1">Generate printable forms for class teachers to fill in by hand.</p>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>Form Type</CardTitle>
                </CardHeader>
                <CardBody className="space-y-2">
                    {FORM_TYPES.map(ft => (
                        <label
                            key={ft.key}
                            className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${formType === ft.key ? 'border-indigo-500 bg-indigo-50' : 'border-gray-200 hover:bg-gray-50'
                                }`}
                        >
                            <input
                                type="radio"
                                name="formType"
                                checked={formType === ft.key}
                                onChange={() => setFormType(ft.key)}
                                className="mt-1 h-4 w-4 text-indigo-600 border-gray-300 focus:ring-indigo-500"
                            />
                            <span>
                                <span className="flex items-center gap-1.5 font-medium text-gray-800">
                                    <ClipboardDocumentCheckIcon className="w-4 h-4 text-gray-500" />
                                    {ft.label}
                                </span>
                                <span className="block text-xs text-gray-500 mt-0.5">{ft.description}</span>
                            </span>
                        </label>
                    ))}
                    <p className="text-xs text-gray-400 pt-1">More form types will appear here later.</p>
                </CardBody>
            </Card>

            {formType === 'marksheet' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Subject</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <select
                            value={selectedSubjectId}
                            onChange={(e) => setSelectedSubjectId(e.target.value ? Number(e.target.value) : '')}
                            disabled={isGenerating}
                            className="w-full md:w-96 border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                        >
                            <option value="">Select a subject…</option>
                            {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                        <p className="text-xs text-gray-500 mt-2">
                            Classes that don&apos;t take this subject are skipped and listed as failed.
                        </p>
                    </CardBody>
                </Card>
            )}

            {formType === 'classlist' && (
                <Card>
                    <CardHeader>
                        <CardTitle>Class list options</CardTitle>
                    </CardHeader>
                    <CardBody className="space-y-4">
                        <div>
                            <label className="block text-sm text-gray-700 mb-1" htmlFor="classlist-title">
                                Document title
                            </label>
                            <input
                                id="classlist-title"
                                type="text"
                                maxLength={80}
                                value={classListDocumentTitle}
                                onChange={(e) => setClassListDocumentTitle(e.target.value)}
                                disabled={isGenerating}
                                placeholder="Class List"
                                className="w-full sm:w-96 border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                            <p className="text-xs text-gray-500 mt-1">Printed at the top of the page. Leave blank to use &quot;Class List&quot;.</p>
                        </div>
                        <div>
                            <p className="text-sm text-gray-700 mb-1">Page orientation</p>
                            <div className="flex gap-4">
                                {(['landscape', 'portrait'] as const).map(o => (
                                    <label key={o} className="flex items-center gap-2 text-sm text-gray-800 cursor-pointer">
                                        <input
                                            type="radio"
                                            name="classlist-orientation"
                                            checked={classListOrientation === o}
                                            onChange={() => setClassListOrientation(o)}
                                            disabled={isGenerating}
                                            className="h-4 w-4 text-indigo-600 border-gray-300 focus:ring-indigo-500"
                                        />
                                        {o === 'landscape' ? 'Landscape' : 'Portrait'}
                                    </label>
                                ))}
                            </div>
                        </div>
                        <label className="flex items-center gap-2 text-sm text-gray-800 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={classListNamesOnly}
                                onChange={(e) => setClassListNamesOnly(e.target.checked)}
                                disabled={isGenerating}
                                className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
                            />
                            Student names only (no empty columns)
                        </label>
                        <div className={classListNamesOnly ? 'opacity-50' : ''}>
                            <label className="block text-sm text-gray-700 mb-1" htmlFor="classlist-columns">
                                How many empty columns do you want next to the student names?
                            </label>
                            <input
                                id="classlist-columns"
                                type="number"
                                min={0}
                                max={CLASS_LIST_MAX_COLUMNS}
                                value={classListColumns}
                                onChange={(e) => setClassListColumns(e.target.value)}
                                disabled={isGenerating || classListNamesOnly}
                                className="w-28 border border-gray-300 rounded-md px-3 py-2 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                            />
                            <p className="text-xs text-gray-500 mt-2">From 0 to {CLASS_LIST_MAX_COLUMNS}. The columns share the page width equally.</p>
                        </div>
                        {!classListNamesOnly && classListColumnCount > 0 && (
                            <div>
                                <p className="text-sm text-gray-700 mb-1">What goes in each column? Leave it empty to fill in by hand, or pick the information to print. Optionally give the column a custom header — otherwise it uses the field&apos;s default name (blank for an empty column).</p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {classListFieldChoices.map((choice, i) => (
                                        <div key={i} className="flex items-center gap-2 text-sm text-gray-700">
                                            <span className="w-20 shrink-0">Column {i + 1}</span>
                                            <select
                                                value={choice}
                                                onChange={(e) => {
                                                    const next = classListFieldChoices.slice();
                                                    next[i] = e.target.value;
                                                    setClassListFields(next);
                                                }}
                                                disabled={isGenerating}
                                                className="flex-1 border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                            >
                                                {CLASS_LIST_FIELD_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                                            </select>
                                            <input
                                                type="text"
                                                maxLength={40}
                                                value={classListColumnLabelChoices[i]}
                                                onChange={(e) => {
                                                    const next = classListColumnLabelChoices.slice();
                                                    next[i] = e.target.value;
                                                    setClassListColumnLabels(next);
                                                }}
                                                disabled={isGenerating}
                                                placeholder="Custom header"
                                                className="w-28 shrink-0 border border-gray-300 rounded-md px-2 py-1.5 text-sm focus:ring-indigo-500 focus:border-indigo-500"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </CardBody>
                </Card>
            )}

            {needsClassSelection ? (
            <Card>
                <CardHeader>
                    <CardTitle>Select Class(es)</CardTitle>
                </CardHeader>
                <CardBody>
                    <p className="text-xs text-gray-500 mb-2">
                        Ticking a class selects <span className="font-medium">all its subclasses</span> — untick individual ones below if you only need some. Each class gets its own PDF.
                    </p>
                    {isLoadingClasses ? (
                        <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-md">Loading classes...</p>
                    ) : classes.length === 0 ? (
                        <p className="text-sm text-gray-500 bg-gray-50 p-3 rounded-md">No classes found.</p>
                    ) : (
                        <div className="max-h-80 overflow-y-auto border border-gray-300 rounded-md p-3 space-y-3 bg-white">
                            {classes.map(cls => {
                                const subIds = cls.subClasses.map(s => s.id);
                                const selectedCount = subIds.filter(id => selectedSubclassIds.includes(id)).length;
                                const allSelected = subIds.length > 0 && selectedCount === subIds.length;
                                const partiallySelected = selectedCount > 0 && !allSelected;
                                return (
                                    <div key={cls.id}>
                                        <div className="flex items-center">
                                            <input
                                                type="checkbox"
                                                id={`forms-class-${cls.id}`}
                                                checked={allSelected}
                                                ref={(el) => { if (el) el.indeterminate = partiallySelected; }}
                                                onChange={(e) => handleClassCheckboxChange(cls, e.target.checked)}
                                                disabled={isGenerating || subIds.length === 0}
                                                className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                            />
                                            <label htmlFor={`forms-class-${cls.id}`} className="ml-2 block text-sm font-medium text-gray-800 cursor-pointer">
                                                {cls.name}
                                                <span className="ml-1.5 text-xs font-normal text-gray-500">
                                                    {subIds.length === 0 ? '(no subclasses)' : `(${selectedCount}/${subIds.length})`}
                                                </span>
                                            </label>
                                        </div>
                                        {subIds.length > 0 && (
                                            <div className="ml-6 mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">
                                                {cls.subClasses.map(sub => (
                                                    <div key={sub.id} className="flex items-center">
                                                        <input
                                                            type="checkbox"
                                                            id={`forms-subclass-${sub.id}`}
                                                            checked={selectedSubclassIds.includes(sub.id)}
                                                            onChange={(e) => handleSubclassCheckboxChange(sub.id, e.target.checked)}
                                                            disabled={isGenerating}
                                                            className="h-3.5 w-3.5 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                                        />
                                                        <label htmlFor={`forms-subclass-${sub.id}`} className="ml-1.5 block text-xs text-gray-600 cursor-pointer">
                                                            {sub.name}
                                                        </label>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardBody>
            </Card>
            ) : (
                <Card>
                    <CardBody>
                        <p className="text-sm text-gray-600">
                            Covers the whole teaching staff — no class selection needed for this form.
                        </p>
                    </CardBody>
                </Card>
            )}

            <div className="flex justify-end">
                <Button
                    color="primary"
                    leftIcon={PrinterIcon}
                    isLoading={isGenerating}
                    disabled={
                        isGenerating
                        || (needsClassSelection && selectedSubclassIds.length === 0)
                        || (formType === 'marksheet' && !selectedSubjectId)
                    }
                    onClick={handleGenerate}
                >
                    {isGenerating
                        ? 'Generating…'
                        : needsClassSelection
                            ? `Generate PDF${selectedSubclassIds.length === 1 ? '' : 's'} (${selectedSubclassIds.length})`
                            : 'Generate PDF'}
                </Button>
            </div>
        </div>
    );
}
