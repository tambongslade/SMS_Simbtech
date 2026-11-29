'use client';

// Mock exam mark sheet: pick the mock, the class and the subject, enter each student's
// mark out of 20. The GCE grade it gives is shown next to the box (O Level for Form 5,
// A Level for Upper Sixth). Teachers see only the open mocks and the classes / subjects
// they teach; a saved mark is locked for them (an administrator can still correct it).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { LockClosedIcon } from '@heroicons/react/24/outline';
import apiService from '@/lib/apiService';
import { useLanguage } from '@/components/context/LanguageContext';

export interface MockSummary {
  id: number;
  name: string;
  status: string;
  window?: { isOpen: boolean; closedReason: string | null };
}
interface ClassOption { id: number; name: string; className: string; subjects: { id: number; name: string }[] }
interface Band { grade: string; min: number; points: number; pass: boolean }
interface SheetStudent { studentId: number; name: string; matricule: string | null; score: number | null; grade: string | null; locked: boolean }
interface Sheet {
  mock: { id: number; name: string; isOpen: boolean; closedReason: string | null };
  subClass: { id: number; name: string; className: string };
  subject: { id: number; name: string };
  level: 'O' | 'A';
  grades: Band[];
  students: SheetStudent[];
}
interface Row { studentId: number; name: string; matricule: string | null; saved: number | null; input: string; locked: boolean }

const parse = (v: string): number | null => (v.trim() === '' ? null : Number(v.replace(',', '.')));
const invalid = (v: string) => {
  if (v.trim() === '') return false;
  const n = parse(v);
  return n === null || !Number.isFinite(n) || n < 0 || n > 20;
};
const gradeOf = (score: number | null, bands: Band[]) => {
  if (score === null || !Number.isFinite(score)) return null;
  return [...bands].sort((a, b) => b.min - a.min).find(b => score >= b.min) ?? null;
};

export function MockMarkSheet({ mocks, admin = false }: { mocks: MockSummary[]; admin?: boolean }) {
  const { t } = useLanguage();
  const usable = useMemo(() => (admin ? mocks : mocks.filter(m => m.status === 'OPEN')), [mocks, admin]);
  const [mockId, setMockId] = useState<number | ''>('');
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [subClassId, setSubClassId] = useState<number | ''>('');
  const [subjectId, setSubjectId] = useState<number | ''>('');
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (mockId === '' && usable.length) setMockId(usable[usable.length - 1].id);
  }, [usable, mockId]);

  useEffect(() => {
    setClasses([]);
    setSubClassId('');
    setSubjectId('');
    if (!mockId) return;
    apiService.get<{ data: ClassOption[] }>(`/mock-exams/${mockId}/classes`)
      .then(res => {
        setClasses(res.data || []);
        if ((res.data || []).length === 1) setSubClassId(res.data[0].id);
      })
      .catch(e => toast.error(e?.message || t('Could not load the classes.')));
  }, [mockId, t]);

  const subjects = classes.find(c => c.id === subClassId)?.subjects ?? [];
  useEffect(() => {
    if (subjectId === '' && subjects.length === 1) setSubjectId(subjects[0].id);
  }, [subjects, subjectId]);

  const load = useCallback(async () => {
    if (!mockId || !subClassId || !subjectId) { setSheet(null); setRows([]); return; }
    setLoading(true);
    try {
      const res = await apiService.get<{ data: Sheet }>(`/mock-exams/${mockId}/sheet?subClassId=${subClassId}&subjectId=${subjectId}`);
      setSheet(res.data);
      setRows(res.data.students.map(s => ({ studentId: s.studentId, name: s.name, matricule: s.matricule, saved: s.score, input: s.score === null ? '' : String(s.score), locked: s.locked })));
    } catch (e: any) {
      setSheet(null);
      setRows([]);
      toast.error(e?.message || t('Could not load the mark sheet.'));
    } finally {
      setLoading(false);
    }
  }, [mockId, subClassId, subjectId, t]);
  useEffect(() => { load(); }, [load]);

  const changed = rows.filter(r => !r.locked && !invalid(r.input) && parse(r.input) !== r.saved);
  const bad = rows.filter(r => !r.locked && invalid(r.input)).length;
  const isOpen = admin || !!sheet?.mock.isOpen;

  const save = async () => {
    if (bad) { toast.error(t('Fix the marks shown in red first. Marks must be between 0 and 20.')); return; }
    if (!changed.length) { toast(t('No changes to save')); return; }
    setSaving(true);
    try {
      const res = await apiService.post<{ data: { sheet: Sheet } }>(`/mock-exams/${mockId}/marks`, {
        subClassId, subjectId, marks: changed.map(r => ({ studentId: r.studentId, score: parse(r.input) })),
      });
      const s = res.data.sheet;
      setSheet(s);
      setRows(s.students.map(x => ({ studentId: x.studentId, name: x.name, matricule: x.matricule, saved: x.score, input: x.score === null ? '' : String(x.score), locked: x.locked })));
      toast.success(`${t('Saved marks for')} ${changed.length} ${t('students')}`);
    } catch (e: any) {
      toast.error(e?.message || t('Failed to save marks'));
    } finally {
      setSaving(false);
    }
  };

  const select = (label: string, value: number | '', onChange: (v: number | '') => void, list: { id: number; name: string }[], disabled = false) => (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-gray-700">{label}</span>
      <select value={value} disabled={disabled} onChange={e => onChange(e.target.value ? Number(e.target.value) : '')}
        className="rounded-md border border-gray-300 bg-white px-3 py-2 disabled:bg-gray-100">
        <option value="">{`${t('Select')} ${label}`}</option>
        {list.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </label>
  );

  if (usable.length === 0) {
    return <div className="rounded-lg bg-white p-6 text-center text-sm text-gray-500 shadow-sm">{admin ? t('No mock exam yet.') : t('No mock exam is open for marks right now.')}</div>;
  }

  const gradeBadge = (r: Row) => {
    const g = gradeOf(parse(r.input), sheet?.grades ?? []);
    if (!g || invalid(r.input)) return <span className="text-gray-300">—</span>;
    return <span className={`inline-block min-w-[2rem] rounded px-2 py-0.5 text-center text-sm font-bold ${g.pass ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700'}`}>{g.grade}</span>;
  };
  const box = (r: Row) => (
    <input
      type="text" inputMode="decimal" value={r.input}
      disabled={saving || !isOpen || r.locked}
      onChange={e => setRows(prev => prev.map(x => (x.studentId === r.studentId ? { ...x, input: e.target.value } : x)))}
      placeholder="0-20"
      aria-label={`${r.name} ${t('mark')}`}
      title={r.locked ? t('This mark has already been submitted and can no longer be changed.') : undefined}
      className={`w-20 rounded border p-1.5 text-sm disabled:bg-gray-100 ${invalid(r.input) ? 'border-red-500 bg-red-50' : parse(r.input) !== r.saved && !r.locked ? 'border-blue-500 bg-blue-50' : 'border-gray-300'}`}
    />
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 rounded-lg bg-white p-4 shadow-sm md:grid-cols-3">
        {select(t('Mock exam'), mockId, setMockId, usable)}
        {select(t('Class'), subClassId, v => { setSubClassId(v); setSubjectId(''); }, classes, !mockId)}
        {select(t('Subject'), subjectId, setSubjectId, subjects, !subClassId)}
      </div>

      {mockId && classes.length === 0 && !admin && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">{t('You do not teach any class sitting this mock exam.')}</p>
      )}

      {sheet && !isOpen && (
        <p className="flex items-center gap-2 rounded-md border-l-4 border-yellow-400 bg-yellow-50 p-3 text-sm text-yellow-800">
          <LockClosedIcon className="h-5 w-5" /> {sheet.mock.closedReason?.replace('exam sequence', 'mock exam') || t('Mark submission is closed for this mock exam.')}
        </p>
      )}

      {sheet && (
        <div className="rounded-lg bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
            <div className="text-sm text-gray-700">
              <strong>{sheet.subject.name}</strong> · {sheet.subClass.name} · {sheet.level === 'A' ? 'A Level' : 'O Level'} ·{' '}
              <span className="text-gray-500">{sheet.grades.map(g => `${g.grade} ${g.min}+`).join(', ')}</span>
            </div>
            <button onClick={save} disabled={saving || !isOpen || changed.length === 0}
              className="rounded-md bg-green-600 px-5 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50">
              {saving ? t('Saving...') : `${t('Save All Changes')}${changed.length ? ` (${changed.length})` : ''}`}
            </button>
          </div>
          {loading ? <p className="p-6 text-center text-sm text-gray-500">{t('Loading...')}</p> : (
            <>
              <table className="hidden min-w-full divide-y divide-gray-200 md:table">
                <thead className="bg-gray-50 text-xs uppercase tracking-wider text-gray-500">
                  <tr><th className="px-4 py-2 text-left">#</th><th className="px-4 py-2 text-left">{t('Student Name')}</th><th className="px-4 py-2 text-left">{t('Mark (out of 20)')}</th><th className="px-4 py-2 text-left">{t('Grade')}</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((r, i) => (
                    <tr key={r.studentId}>
                      <td className="px-4 py-2 text-sm text-gray-500">{i + 1}</td>
                      <td className="px-4 py-2 text-sm font-medium text-gray-900">{r.name}<span className="ml-2 text-xs text-gray-400">{r.matricule}</span></td>
                      <td className="px-4 py-2">{box(r)} {r.locked && <LockClosedIcon className="ml-1 inline h-4 w-4 text-gray-400" />}</td>
                      <td className="px-4 py-2">{gradeBadge(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <ul className="divide-y divide-gray-100 md:hidden">
                {rows.map((r, i) => (
                  <li key={r.studentId} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0 text-sm"><div className="font-medium text-gray-900">{i + 1}. {r.name}</div><div className="text-xs text-gray-400">{r.matricule}</div></div>
                    <div className="flex items-center gap-2">{box(r)}{gradeBadge(r)}</div>
                  </li>
                ))}
              </ul>
              {rows.length === 0 && <p className="p-6 text-center text-sm text-gray-500">{t('No students are enrolled in this class.')}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
