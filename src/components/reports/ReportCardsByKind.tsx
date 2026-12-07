'use client';

// Report card pages: choose what to print.
//   Sequence - one evaluation (the existing page, unchanged)
//   Term     - the term's sequences side by side and the term mark (their average)
//   Annual   - the year's terms and the annual mark, with the promotion decision
// Term and annual cards are built on demand on the server from the same numbers as
// the Results screen (GET /report-cards/{term|annual}/{subclass|student}/:id).

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { DocumentArrowDownIcon } from '@heroicons/react/24/outline';
import apiService from '@/lib/apiService';
import { saveFile } from '@/lib/download';
import { useAuth } from '@/components/context/AuthContext';
import { useLanguage } from '@/components/context/LanguageContext';
import { sortSubClassesByLevel } from '@/lib/classOrdering';

type Kind = 'sequence' | 'term' | 'annual';

interface Option { id: number; name: string }

export function ReportCardsByKind({ sequenceView }: { sequenceView: React.ReactNode }) {
  const { t } = useLanguage();
  const [kind, setKind] = useState<Kind>('sequence');

  const options: { key: Kind; label: string; hint: string }[] = [
    { key: 'sequence', label: t('Sequence report cards'), hint: t('One evaluation (Sequence 1 to 6)') },
    { key: 'term', label: t('Term report cards'), hint: t('The term’s sequences and their average') },
    { key: 'annual', label: t('Annual report cards'), hint: t('The three terms, the annual average and the decision') },
  ];

  return (
    <div>
      <div className="px-6 pt-6">
        <div role="radiogroup" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {options.map(o => {
            const active = kind === o.key;
            return (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setKind(o.key)}
                className={`rounded-lg border p-3 text-left transition-colors ${active ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600' : 'border-gray-300 bg-white hover:bg-gray-50'}`}
              >
                <span className="block text-sm font-medium text-gray-900">{o.label}</span>
                <span className="block text-xs text-gray-500">{o.hint}</span>
              </button>
            );
          })}
        </div>
      </div>
      {kind === 'sequence' ? sequenceView : <OnDemandReportCards kind={kind} />}
    </div>
  );
}

function OnDemandReportCards({ kind }: { kind: 'term' | 'annual' }) {
  const { t } = useLanguage();
  const { selectedAcademicYear: authYear } = useAuth();
  // The app-wide year when a page set one, else the current year.
  const [fallbackYear, setFallbackYear] = useState<{ id: number; name: string } | null>(null);
  useEffect(() => {
    if (authYear?.id) return;
    apiService.get<{ data: { id: number; name: string } }>('/academic-years/current')
      .then(res => setFallbackYear(res.data ?? null))
      .catch(() => setFallbackYear(null));
  }, [authYear?.id]);
  const selectedAcademicYear = authYear?.id ? authYear : fallbackYear;
  const yearId: number | undefined = selectedAcademicYear?.id;
  const [terms, setTerms] = useState<Option[]>([]);
  const [termId, setTermId] = useState<number | ''>('');
  const [subClasses, setSubClasses] = useState<Option[]>([]);
  const [subClassId, setSubClassId] = useState<number | ''>('');
  const [students, setStudents] = useState<Option[]>([]);
  const [studentId, setStudentId] = useState<number | ''>('');
  const [busy, setBusy] = useState<'class' | 'student' | null>(null);

  useEffect(() => {
    if (!yearId) return;
    apiService.get<{ data: any[] }>(`/academic-years/${yearId}/terms`)
      .then(res => {
        const list = (res.data || []).filter((tm: any) => !tm.isHoliday).map((tm: any) => ({ id: tm.id, name: tm.name, start: tm.startDate }));
        setTerms(list);
        // Default: the term containing today, else the first.
        const now = Date.now();
        const current = (res.data || []).find((tm: any) => !tm.isHoliday && tm.startDate && tm.endDate && new Date(tm.startDate).getTime() <= now && now <= new Date(tm.endDate).getTime());
        setTermId(current?.id ?? list[0]?.id ?? '');
      })
      .catch(() => setTerms([]));
    apiService.get<{ data: any[] }>('/classes/sub-classes?limit=200')
      .then(res => setSubClasses(sortSubClassesByLevel((res.data || []).map((s: any) => ({
        id: s.id,
        name: s.name,
        class: s.class,
      }))) as Option[]))
      .catch(() => setSubClasses([]));
  }, [yearId]);

  useEffect(() => {
    setStudentId('');
    if (!subClassId || !yearId) { setStudents([]); return; }
    apiService.get<{ data: any[] }>(`/students?subClassId=${subClassId}&limit=200&sortBy=name&academicYearId=${yearId}&status=ENROLLED`)
      .then(res => setStudents((res.data || []).map((s: any) => ({ id: s.id, name: `${s.name}${s.matricule ? ` (${s.matricule})` : ''}` }))))
      .catch(() => setStudents([]));
  }, [subClassId, yearId]);

  const termName = useMemo(() => terms.find(tm => tm.id === termId)?.name ?? '', [terms, termId]);
  const ready = !!subClassId && !!yearId && (kind === 'annual' || !!termId);

  const download = async (who: 'class' | 'student') => {
    if (!ready || (who === 'student' && !studentId)) return;
    const q = kind === 'term' ? `termId=${termId}` : `academicYearId=${yearId}`;
    const url = who === 'class'
      ? `/report-cards/${kind}/subclass/${subClassId}?${q}`
      : `/report-cards/${kind}/student/${studentId}?${q}`;
    const className = subClasses.find(s => s.id === subClassId)?.name ?? 'class';
    const label = kind === 'term' ? termName : t('Annual');
    setBusy(who);
    const toastId = toast.loading(t('Preparing the report cards… this can take a minute for a whole class.'));
    try {
      const blob = await apiService.get<Blob>(url, undefined, 'blob');
      const studentName = students.find(s => s.id === studentId)?.name ?? 'student';
      const file = `${kind === 'term' ? 'term' : 'annual'}-report-card_${label}_${who === 'class' ? className : studentName}`.replace(/[^\w-]+/g, '_') + '.pdf';
      await saveFile(blob, file, 'application/pdf');
      toast.success(t('Report cards downloaded.'), { id: toastId });
    } catch (e: any) {
      toast.error(e?.message || t('Could not generate the report cards.'), { id: toastId });
    } finally {
      setBusy(null);
    }
  };

  const select = (label: string, value: number | '', onChange: (v: number | '') => void, list: Option[], placeholder: string, disabled = false) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-gray-700">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value ? Number(e.target.value) : '')}
        className="rounded-md border border-gray-300 bg-white px-3 py-2 disabled:bg-gray-100"
      >
        <option value="">{placeholder}</option>
        {list.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="px-0 py-2 sm:p-6">
      <div className="space-y-5 rounded-lg bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{kind === 'term' ? t('Term report cards') : t('Annual report cards')}</h2>
          <p className="text-sm text-gray-500">
            {kind === 'term'
              ? t('Each subject shows the mark of every sequence of the term and the term mark (their average). Ranks and class statistics are on the term marks.')
              : t('Each subject shows the term marks and the annual mark, with the promotion decision.')}
            {' '}{selectedAcademicYear?.name ? `${t('Academic year')}: ${selectedAcademicYear.name}.` : ''}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {kind === 'term' && select(t('Term'), termId, setTermId, terms, t('Select a term'))}
          {select(t('Class'), subClassId, setSubClassId, subClasses, t('Select a class'))}
          {select(t('Student (optional)'), studentId, setStudentId, students, t('Whole class'), !subClassId)}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => download('class')}
            disabled={!ready || busy !== null}
            className="inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <DocumentArrowDownIcon className="h-5 w-5" />
            {busy === 'class' ? t('Generating…') : t('Download the whole class (PDF)')}
          </button>
          <button
            type="button"
            onClick={() => download('student')}
            disabled={!ready || !studentId || busy !== null}
            className="inline-flex items-center gap-2 rounded-md border border-blue-600 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          >
            <DocumentArrowDownIcon className="h-5 w-5" />
            {busy === 'student' ? t('Generating…') : t('Download this student (PDF)')}
          </button>
        </div>
        <p className="text-xs text-gray-500">
          {t('A student’s own card follows the fee rule of sequence report cards (fees must be up to date unless you have the right to bypass it).')}
        </p>
      </div>
    </div>
  );
}
