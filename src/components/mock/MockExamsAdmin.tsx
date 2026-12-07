'use client';

// Mock exams (Form 5 / Upper Sixth), for the administration:
//  - Mock exams: create (Mock 1, Mock 2...), classes, when marks can be entered, open / close,
//    GCE grade boundaries (out of 20; O Level for Form 5, A Level for Upper Sixth)
//  - Enter marks: the same mark sheet as the teachers (administrators can correct any mark)
//  - Results: grades per subject and rank in class; result slips as PDF
//  - Class lists: combined class list (all sub-classes of Form 5 / Upper Sixth, A to Z)

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { PlusIcon, PencilSquareIcon, TrashIcon, DocumentArrowDownIcon, XMarkIcon } from '@heroicons/react/24/outline';
import apiService from '@/lib/apiService';
import { saveFile } from '@/lib/download';
import { useLanguage } from '@/components/context/LanguageContext';
import { sortClassesByLevel } from '@/lib/classOrdering';
import { MockMarkSheet } from './MockMarkSheet';
import { MockClassLists } from './MockClassLists';

interface Band { grade: string; min: number; points: number; pass: boolean }
type Scale = { O: Band[]; A: Band[] };
interface Mock {
  id: number;
  name: string;
  status: 'OPEN' | 'CLOSED';
  submissionOpensAt: string | null;
  submissionDeadline: string | null;
  classIds: number[];
  classes: { id: number; name: string }[];
  gradeScale: Scale;
  usesDefaultScale: boolean;
  window: { isOpen: boolean; closedReason: string | null };
}

const toLocalInput = (iso?: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Grade scale keys come back as O / A but may have been rewritten; read either spelling. */
const readScale = (s: any): Scale => ({ O: s?.O ?? s?.o ?? [], A: s?.A ?? s?.a ?? [] });

type Tab = 'mocks' | 'marks' | 'results' | 'classlists';

export default function MockExamsAdmin() {
  const { t } = useLanguage();
  const [tab, setTab] = useState<Tab>('mocks');
  const [mocks, setMocks] = useState<Mock[]>([]);
  const [defaults, setDefaults] = useState<{ classIds: number[]; scale: Scale }>({ classIds: [], scale: { O: [], A: [] } });
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [yearId, setYearId] = useState<number | null>(null);
  const [yearName, setYearName] = useState('');
  const [editing, setEditing] = useState<Partial<Mock> | null>(null);

  const reload = useCallback(async () => {
    try {
      const year = await apiService.get<{ data: { id: number; name: string } }>('/academic-years/current');
      setYearId(year.data?.id ?? null);
      setYearName(year.data?.name ?? '');
      const res: any = await apiService.get(`/mock-exams?academicYearId=${year.data?.id ?? ''}`);
      setMocks((res.data || []).map((m: any) => ({ ...m, gradeScale: readScale(m.gradeScale) })));
      setDefaults({ classIds: res.defaultClassIds || [], scale: readScale(res.defaultGradeScale) });
    } catch (e: any) {
      toast.error(e?.message || t('Could not load the mock exams.'));
    }
  }, [t]);

  useEffect(() => {
    reload();
    apiService.get<{ data: any[] }>('/classes?limit=200')
      .then(res => setClasses(sortClassesByLevel((res.data || []).map((c: any) => ({ id: c.id, name: c.name })))))
      .catch(() => setClasses([]));
  }, [reload]);

  const tabs: { key: Tab; label: string }[] = [
    { key: 'mocks', label: t('Mock exams') },
    { key: 'marks', label: t('Enter marks') },
    { key: 'results', label: t('Results') },
    { key: 'classlists', label: t('Class lists') },
  ];

  const setStatus = async (m: Mock, status: 'OPEN' | 'CLOSED') => {
    try {
      await apiService.put(`/mock-exams/${m.id}`, { status });
      toast.success(status === 'OPEN' ? t('Mock exam opened for marks.') : t('Mock exam closed.'));
      reload();
    } catch (e: any) { toast.error(e?.message || t('Could not update the mock exam.')); }
  };
  const remove = async (m: Mock) => {
    if (!window.confirm(`${t('Remove')} ${m.name}? ${t('Its marks will no longer be shown.')}`)) return;
    try { await apiService.delete(`/mock-exams/${m.id}`); toast.success(t('Mock exam removed.')); reload(); }
    catch (e: any) { toast.error(e?.message || t('Could not remove the mock exam.')); }
  };

  return (
    <div className="space-y-4 px-0 py-2 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{t('Mock Exams')}</h1>
          <p className="text-sm text-gray-500">{t('GCE trial exams for the examination classes (Form 5, Upper Sixth). Results are printed as grades.')} {yearName && `· ${yearName}`}</p>
        </div>
        <div className="inline-flex flex-wrap overflow-hidden rounded-md border border-gray-300 text-sm" role="tablist">
          {tabs.map(x => (
            <button key={x.key} role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)}
              className={`px-3 py-2 font-medium sm:px-4 ${tab === x.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>{x.label}</button>
          ))}
        </div>
      </div>

      {tab === 'mocks' && (
        <div className="space-y-3">
          <button onClick={() => setEditing({ name: `Mock ${mocks.length + 1}`, status: 'OPEN', classIds: defaults.classIds, gradeScale: defaults.scale, usesDefaultScale: true })}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            <PlusIcon className="h-4 w-4" /> {t('New mock exam')}
          </button>
          {mocks.length === 0 && <p className="rounded-lg bg-white p-6 text-center text-sm text-gray-500 shadow-sm">{t('No mock exam yet.')}</p>}
          {mocks.map(m => (
            <div key={m.id} className="flex flex-wrap items-start justify-between gap-3 rounded-lg bg-white p-4 shadow-sm">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-gray-900">{m.name}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${m.status === 'OPEN' ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'}`}>{m.status}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${m.window.isOpen ? 'bg-green-50 text-green-700' : 'bg-gray-50 text-gray-500'}`}>
                    {m.window.isOpen ? t('teachers can submit now') : t('teachers cannot submit now')}
                  </span>
                </div>
                <div className="text-xs text-gray-600">{t('Classes')}: {m.classes.map(c => c.name).join(', ')}</div>
                <div className="text-xs text-gray-600">
                  {t('Mark submission')}: {m.submissionOpensAt || m.submissionDeadline
                    ? `${m.submissionOpensAt ? `${t('from')} ${when(m.submissionOpensAt)} ` : ''}${m.submissionDeadline ? `${t('until')} ${when(m.submissionDeadline)}` : ''}`
                    : t('no time limit')}
                </div>
                <div className="text-xs text-gray-600">{t('Grades')}: {m.usesDefaultScale ? t('GCE defaults') : t('custom')} — O: {m.gradeScale.O.map(b => `${b.grade} ${b.min}+`).join(', ')} · A: {m.gradeScale.A.map(b => `${b.grade} ${b.min}+`).join(', ')}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                {m.status === 'OPEN'
                  ? <button onClick={() => setStatus(m, 'CLOSED')} className="rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">{t('Close')}</button>
                  : <button onClick={() => setStatus(m, 'OPEN')} className="rounded border border-green-300 px-2 py-1 text-xs text-green-700 hover:bg-green-50">{t('Open')}</button>}
                <button onClick={() => setEditing(m)} className="inline-flex items-center gap-1 rounded border border-blue-200 px-2 py-1 text-xs text-blue-700 hover:bg-blue-50"><PencilSquareIcon className="h-4 w-4" />{t('Edit')}</button>
                <button onClick={() => remove(m)} className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50"><TrashIcon className="h-4 w-4" />{t('Remove')}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'marks' && <MockMarkSheet mocks={mocks} admin />}
      {tab === 'results' && <MockResults mocks={mocks} />}

      {tab === 'classlists' && <MockClassLists />}

      {editing && (
        <MockEditor
          value={editing}
          classes={classes}
          yearId={yearId}
          defaultScale={defaults.scale}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
    </div>
  );
}

function MockEditor({ value, classes, yearId, defaultScale, onClose, onSaved }: {
  value: Partial<Mock>; classes: { id: number; name: string }[]; yearId: number | null; defaultScale: Scale; onClose: () => void; onSaved: () => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(value.name ?? '');
  const [classIds, setClassIds] = useState<number[]>(value.classIds ?? []);
  const [opensAt, setOpensAt] = useState(toLocalInput(value.submissionOpensAt));
  const [closesAt, setClosesAt] = useState(toLocalInput(value.submissionDeadline));
  const [scale, setScale] = useState<Scale>(value.gradeScale ?? defaultScale);
  const [custom, setCustom] = useState(value.usesDefaultScale === false);
  const [saving, setSaving] = useState(false);

  const editBand = (level: 'O' | 'A', i: number, patch: Partial<Band>) =>
    setScale(s => ({ ...s, [level]: s[level].map((b, j) => (j === i ? { ...b, ...patch } : b)) }));

  const save = async () => {
    if (!name.trim()) { toast.error(t('Give the mock exam a name (e.g. Mock 1).')); return; }
    if (classIds.length === 0) { toast.error(t('Choose at least one class.')); return; }
    if (opensAt && closesAt && new Date(opensAt) >= new Date(closesAt)) { toast.error(t('The closing date and time must be after the opening date and time.')); return; }
    setSaving(true);
    const body: any = {
      name: name.trim(),
      classIds,
      submissionOpensAt: opensAt ? new Date(opensAt).toISOString() : null,
      submissionDeadline: closesAt ? new Date(closesAt).toISOString() : null,
      gradeScale: custom ? scale : null,
    };
    try {
      if (value.id) await apiService.put(`/mock-exams/${value.id}`, body);
      else await apiService.post('/mock-exams', { ...body, academicYearId: yearId, status: 'OPEN' });
      toast.success(t('Mock exam saved.'));
      onSaved();
    } catch (e: any) {
      toast.error(e?.message || t('Could not save the mock exam.'));
    } finally {
      setSaving(false);
    }
  };

  const bandTable = (level: 'O' | 'A', title: string) => (
    <div>
      <div className="mb-1 text-xs font-medium text-gray-700">{title}</div>
      <table className="w-full text-sm">
        <thead className="text-xs text-gray-500"><tr><th className="text-left">{t('Grade')}</th><th className="text-left">{t('From (/20)')}</th><th className="text-left">{t('Points (rank)')}</th><th className="text-left">{t('Pass')}</th></tr></thead>
        <tbody>
          {scale[level].map((b, i) => (
            <tr key={i}>
              <td className="py-0.5 pr-1"><input value={b.grade} disabled={!custom} onChange={e => editBand(level, i, { grade: e.target.value.toUpperCase() })} className="w-14 rounded border border-gray-300 px-1 py-0.5 disabled:bg-gray-50" /></td>
              <td className="py-0.5 pr-1"><input type="number" min={0} max={20} step="0.5" value={b.min} disabled={!custom} onChange={e => editBand(level, i, { min: Number(e.target.value) })} className="w-16 rounded border border-gray-300 px-1 py-0.5 disabled:bg-gray-50" /></td>
              <td className="py-0.5 pr-1"><input type="number" min={0} value={b.points} disabled={!custom} onChange={e => editBand(level, i, { points: Number(e.target.value) })} className="w-14 rounded border border-gray-300 px-1 py-0.5 disabled:bg-gray-50" /></td>
              <td className="py-0.5"><input type="checkbox" checked={b.pass} disabled={!custom} onChange={e => editBand(level, i, { pass: e.target.checked })} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-3xl rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b px-5 py-3">
          <h3 className="text-lg font-semibold text-gray-900">{value.id ? t('Edit mock exam') : t('New mock exam')}</h3>
          <button onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label={t('Close')}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="space-y-5 p-5">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-gray-700">{t('Name')}</span>
            <input value={name} onChange={e => setName(e.target.value)} placeholder="Mock 1" className="rounded-md border border-gray-300 px-3 py-2" />
          </label>
          <div>
            <div className="mb-1 text-sm font-medium text-gray-700">{t('Classes that sit it')}</div>
            <div className="flex flex-wrap gap-1.5">
              {classes.map(c => {
                const on = classIds.includes(c.id);
                return (
                  <button key={c.id} type="button" onClick={() => setClassIds(ids => (on ? ids.filter(i => i !== c.id) : [...ids, c.id]))}
                    className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}>{c.name}</button>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs text-gray-600">{t('Teachers can submit marks from')}</span>
              <input type="datetime-local" value={opensAt} onChange={e => setOpensAt(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1.5" />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-xs text-gray-600">{t('until')}</span>
              <input type="datetime-local" value={closesAt} min={opensAt || undefined} onChange={e => setClosesAt(e.target.value)} className="rounded-md border border-gray-300 px-2 py-1.5" />
            </label>
          </div>
          <div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={custom} onChange={e => { setCustom(e.target.checked); if (!e.target.checked) setScale(defaultScale); }} />
              <span className="font-medium text-gray-700">{t('Use my own grade boundaries (otherwise the GCE defaults)')}</span>
            </label>
            <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {bandTable('O', t('Form 5 — O Level'))}
              {bandTable('A', t('Upper Sixth — A Level'))}
            </div>
            <p className="mt-1 text-xs text-gray-500">{t('A mark (out of 20) gets the highest grade whose lowest mark it reaches. Points are used only to rank students.')}</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button onClick={onClose} className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">{t('Cancel')}</button>
          <button onClick={save} disabled={saving} className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">{saving ? t('Saving...') : t('Save')}</button>
        </div>
      </div>
    </div>
  );
}

interface Results {
  mock: { id: number; name: string };
  subClass: { id: number; name: string };
  levelLabel: string;
  grades: Band[];
  subjects: string[];
  ranked: number;
  students: { studentId: number; name: string; matricule: string | null; rank: number | null; subjects: { subject: string; grade: string | null; pass: boolean }[] }[];
  distribution: { subject: string; counts: Record<string, number>; written: number; passed: number; passRate: number | null }[];
}

function MockResults({ mocks }: { mocks: Mock[] }) {
  const { t } = useLanguage();
  const [mockId, setMockId] = useState<number | ''>('');
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [subClassId, setSubClassId] = useState<number | ''>('');
  const [res, setRes] = useState<Results | null>(null);
  const [busy, setBusy] = useState<number | 'class' | null>(null);

  useEffect(() => { if (mockId === '' && mocks.length) setMockId(mocks[mocks.length - 1].id); }, [mocks, mockId]);
  useEffect(() => {
    setClasses([]); setSubClassId(''); setRes(null);
    if (!mockId) return;
    apiService.get<{ data: { id: number; name: string }[] }>(`/mock-exams/${mockId}/classes`)
      .then(r => { setClasses(r.data || []); if ((r.data || []).length) setSubClassId(r.data[0].id); })
      .catch(() => setClasses([]));
  }, [mockId]);
  useEffect(() => {
    setRes(null);
    if (!mockId || !subClassId) return;
    apiService.get<{ data: Results }>(`/mock-exams/${mockId}/results?subClassId=${subClassId}`)
      .then(r => setRes(r.data))
      .catch(e => toast.error(e?.message || t('Could not load the results.')));
  }, [mockId, subClassId, t]);

  const ordinal = (n: number | null) => {
    if (n === null) return 'NC';
    const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  const download = async (studentId?: number) => {
    if (!mockId || !subClassId) return;
    setBusy(studentId ?? 'class');
    const id = toast.loading(t('Preparing the result slips…'));
    try {
      const blob = await apiService.get<Blob>(`/mock-exams/${mockId}/results/pdf?subClassId=${subClassId}${studentId ? `&studentId=${studentId}` : ''}`, undefined, 'blob');
      const who = studentId ? res?.students.find(s => s.studentId === studentId)?.name ?? 'student' : res?.subClass.name ?? 'class';
      await saveFile(blob, `${res?.mock.name ?? 'mock'}_${who}`.replace(/[^\w-]+/g, '_') + '.pdf', 'application/pdf');
      toast.success(t('Downloaded.'), { id });
    } catch (e: any) {
      toast.error(e?.message || t('Could not generate the result slips.'), { id });
    } finally { setBusy(null); }
  };

  const mockOptions = useMemo(() => mocks.map(m => ({ id: m.id, name: m.name })), [mocks]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-lg bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-gray-700">{t('Mock exam')}</span>
          <select value={mockId} onChange={e => setMockId(e.target.value ? Number(e.target.value) : '')} className="rounded-md border border-gray-300 px-3 py-2">
            <option value="">{t('Select')}</option>
            {mockOptions.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-gray-700">{t('Class')}</span>
          <select value={subClassId} onChange={e => setSubClassId(e.target.value ? Number(e.target.value) : '')} className="rounded-md border border-gray-300 px-3 py-2">
            <option value="">{t('Select')}</option>
            {classes.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
        <button onClick={() => download()} disabled={!res || busy !== null}
          className="ml-auto inline-flex items-center gap-2 rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          <DocumentArrowDownIcon className="h-5 w-5" /> {busy === 'class' ? t('Generating…') : t('Result slips + class summary (PDF)')}
        </button>
      </div>

      {res && (
        <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
          <div className="border-b p-3 text-sm text-gray-700"><strong>{res.subClass.name}</strong> · {res.levelLabel} · {res.ranked} {t('ranked')} · {res.grades.map(g => `${g.grade} ${g.min}+`).join(', ')}</div>
          {res.subjects.length === 0 ? <p className="p-6 text-center text-sm text-gray-500">{t('No mock marks have been entered for this class yet.')}</p> : (
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">{t('Rank')}</th>
                  <th className="px-3 py-2 text-left">{t('Student')}</th>
                  {res.subjects.map(s => <th key={s} className="px-2 py-2 text-center">{s}</th>)}
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {res.students.map(s => (
                  <tr key={s.studentId} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-semibold">{ordinal(s.rank)}</td>
                    <td className="px-3 py-2 font-medium text-gray-900">{s.name}</td>
                    {s.subjects.map(x => (
                      <td key={x.subject} className={`px-2 py-2 text-center font-bold ${x.grade && !x.pass ? 'text-red-700' : 'text-gray-900'}`}>{x.grade ?? <span className="font-normal text-gray-300">—</span>}</td>
                    ))}
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => download(s.studentId)} disabled={busy !== null} className="text-xs text-blue-700 hover:underline disabled:opacity-50">{busy === s.studentId ? t('Generating…') : t('Slip (PDF)')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 text-xs text-gray-600">
                <tr>
                  <td className="px-3 py-2" colSpan={2}>{t('Pass rate')}</td>
                  {res.distribution.map(d => <td key={d.subject} className="px-2 py-2 text-center">{d.passRate === null ? '—' : `${d.passRate}%`}</td>)}
                  <td />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
