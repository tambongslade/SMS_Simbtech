'use client';

// Mock Exams > Class lists: a COMBINED class list for an examination class (Form 5 or
// Upper Sixth) — every student of the chosen sub-classes merged into one list in
// alphabetical order, printed as a PDF on the school letterhead.
// Choices: each exam class, plus one per level that has several classes
// ("UPPER SIXTH ARTS & SCIENCE" = both Upper Sixth classes on one list).
//   GET /mock-exams/class-lists                       the choices + sub-classes (counts)
//   GET /mock-exams/class-lists/students?classIds=&subClassIds=   on-screen list
//   GET /mock-exams/class-lists/pdf?...               the printable PDF

import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { PrinterIcon } from '@heroicons/react/24/outline';
import apiService from '@/lib/apiService';
import { saveFile } from '@/lib/download';
import { useLanguage } from '@/components/context/LanguageContext';

interface SubClass { id: number; name: string; students: number }
interface ExamClass { key: string; name: string; classIds: number[]; subClasses: SubClass[] }
interface Student { id: number; name: string; matricule: string; gender: string; subClassName: string }

const FIELDS: { key: string; label: string }[] = [
  { key: 'matricule', label: 'Matricule' },
  { key: 'sex', label: 'Sex' },
  { key: 'sub_class', label: 'Class' },
  { key: 'date_of_birth', label: 'Date of birth' },
  { key: 'place_of_birth', label: 'Place of birth' },
];

const isGirl = (g: string) => String(g || '').toLowerCase().startsWith('f');

export function MockClassLists() {
  const { t } = useLanguage();
  const [classes, setClasses] = useState<ExamClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [classId, setClassId] = useState<string | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [fields, setFields] = useState<string[]>(['matricule', 'sex', 'sub_class']);
  const [blanks, setBlanks] = useState(0);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [title, setTitle] = useState('');
  const [students, setStudents] = useState<Student[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiService.get<{ data: ExamClass[] }>('/mock-exams/class-lists')
      .then(res => {
        const list = res.data || [];
        setClasses(list);
        if (list.length) { setClassId(list[0].key); setPicked(list[0].subClasses.map(s => s.id)); }
      })
      .catch((e: any) => toast.error(e?.message || t('Could not load the classes.')))
      .finally(() => setLoading(false));
  }, [t]);

  const cls = useMemo(() => classes.find(c => c.key === classId) || null, [classes, classId]);

  // On-screen list follows the choice of class and sub-classes.
  useEffect(() => {
    if (!cls || picked.length === 0) { setStudents(null); return; }
    let live = true;
    const qs = new URLSearchParams({ classIds: cls.classIds.join(','), subClassIds: picked.join(',') });
    apiService.get<{ data: { students: Student[] } }>(`/mock-exams/class-lists/students?${qs}`)
      .then(res => { if (live) setStudents(res.data?.students || []); })
      .catch((e: any) => { if (live) { setStudents([]); toast.error(e?.message || t('Could not load the students.')); } });
    return () => { live = false; };
  }, [cls, picked, t]);

  const chooseClass = (c: ExamClass) => { setClassId(c.key); setPicked(c.subClasses.map(s => s.id)); };
  const toggleSub = (id: number) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]));
  const toggleField = (k: string) => setFields(f => (f.includes(k) ? f.filter(x => x !== k) : FIELDS.map(x => x.key).filter(x => x === k || f.includes(x))));

  const download = async () => {
    if (!cls) return;
    if (picked.length === 0) { toast.error(t('Choose at least one sub-class.')); return; }
    setBusy(true);
    const id = toast.loading(t('Preparing the combined class list...'));
    try {
      const columns = [...fields, ...Array(blanks).fill('empty')];
      const qs = new URLSearchParams({
        classIds: cls.classIds.join(','),
        subClassIds: picked.join(','),
        columns: columns.join(','),
        orientation,
      });
      if (title.trim()) qs.set('title', title.trim());
      const blob = await apiService.get<Blob>(`/mock-exams/class-lists/pdf?${qs}`, undefined, 'blob');
      await saveFile(blob, `combined-class-list-${cls.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.pdf`, 'application/pdf');
      toast.success(t('Combined class list ready.'), { id });
    } catch (e: any) {
      toast.error(e?.message || t('Could not make the class list.'), { id });
    } finally { setBusy(false); }
  };

  if (loading) return <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500 shadow-sm">{t('Loading...')}</p>;
  if (!classes.length) return <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500 shadow-sm">{t('No Form 5 or Upper Sixth class found.')}</p>;

  const girls = (students || []).filter(s => isGirl(s.gender)).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <div className="space-y-4 rounded-lg bg-white p-4 shadow-sm">
        <div>
          <div className="mb-1 text-sm font-medium text-gray-700">{t('Class')}</div>
          <div className="flex flex-wrap gap-2">
            {classes.map(c => (
              <button key={c.key} onClick={() => chooseClass(c)}
                className={`rounded-md border px-3 py-1.5 text-sm font-medium ${c.key === classId ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        {cls && (
          <div>
            <div className="mb-1 flex items-center justify-between text-sm font-medium text-gray-700">
              <span>{t('Sub-classes to combine')}</span>
              <button className="text-xs text-blue-700 hover:underline"
                onClick={() => setPicked(picked.length === cls.subClasses.length ? [] : cls.subClasses.map(s => s.id))}>
                {picked.length === cls.subClasses.length ? t('None') : t('All')}
              </button>
            </div>
            <div className="space-y-1">
              {cls.subClasses.map(s => (
                <label key={s.id} className="flex items-center justify-between gap-2 rounded px-2 py-1 text-sm hover:bg-gray-50">
                  <span className="flex items-center gap-2">
                    <input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggleSub(s.id)} />
                    {s.name}
                  </span>
                  <span className="text-xs text-gray-500">{s.students} {t('students')}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="mb-1 text-sm font-medium text-gray-700">{t('Columns after the name')}</div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {FIELDS.map(f => (
              <label key={f.key} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" checked={fields.includes(f.key)} onChange={() => toggleField(f.key)} /> {t(f.label)}
              </label>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm">
            {t('Empty columns (to fill by hand)')}
            <input type="number" min={0} max={10} value={blanks}
              onChange={e => setBlanks(Math.max(0, Math.min(10, parseInt(e.target.value || '0', 10) || 0)))}
              className="w-16 rounded border border-gray-300 px-2 py-1 text-sm" />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-medium text-gray-700">{t('Page')}</span>
          {(['portrait', 'landscape'] as const).map(o => (
            <label key={o} className="flex items-center gap-1.5">
              <input type="radio" name="mock-cl-orientation" checked={orientation === o} onChange={() => setOrientation(o)} />
              {o === 'portrait' ? t('Portrait') : t('Landscape')}
            </label>
          ))}
        </div>

        <label className="block text-sm">
          <span className="font-medium text-gray-700">{t('Title')}</span>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder={t('Combined Class List')} maxLength={80}
            className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm" />
        </label>

        <button onClick={download} disabled={busy || picked.length === 0}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          <PrinterIcon className="h-5 w-5" /> {busy ? t('Preparing...') : t('Print combined class list (PDF)')}
        </button>
      </div>

      <div className="rounded-lg bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
          <div className="text-sm font-semibold text-gray-900">{cls?.name} — {t('combined, A to Z')}</div>
          {students && (
            <div className="text-xs text-gray-600">
              {students.length} {t('students')} · {students.length - girls} {t('boys')} · {girls} {t('girls')}
            </div>
          )}
        </div>
        {!students ? (
          <p className="p-6 text-center text-sm text-gray-500">{picked.length ? t('Loading...') : t('Choose at least one sub-class.')}</p>
        ) : students.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">{t('No student enrolled.')}</p>
        ) : (
          <div className="max-h-[70vh] overflow-auto">
            <table className="min-w-full text-sm">
              <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr><th className="px-3 py-2">No.</th><th className="px-3 py-2">{t('Name')}</th><th className="px-3 py-2">{t('Matricule')}</th><th className="px-3 py-2">{t('Sex')}</th><th className="px-3 py-2">{t('Class')}</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {students.map((s, i) => (
                  <tr key={s.id}>
                    <td className="px-3 py-1.5 text-gray-500">{i + 1}</td>
                    <td className="px-3 py-1.5 font-medium text-gray-900">{s.name}</td>
                    <td className="px-3 py-1.5 text-gray-600">{s.matricule}</td>
                    <td className="px-3 py-1.5 text-gray-600">{isGirl(s.gender) ? 'F' : 'M'}</td>
                    <td className="px-3 py-1.5 text-gray-600">{s.subClassName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
