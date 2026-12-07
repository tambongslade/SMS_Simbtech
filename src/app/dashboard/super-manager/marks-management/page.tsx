'use client';

// Marks Management, first tab: the submission overview only. Viewing and editing
// marks (with the class and subject filters) is the "View / edit marks" tab.

import { useEffect, useState } from 'react';
import { useMarksManagementFilters } from './hooks/useMarksManagementFilters';
import SubmissionOverview from './components/SubmissionOverview';
import MarksManagementTabs from './components/MarksManagementTabs';

export default function MarksOverviewPage() {
    const [yearId, setYearId] = useState<number | ''>('');
    const [sequenceId, setSequenceId] = useState<number | ''>('');
    const { derivedExamSequences, currentYearId, getOngoingSequenceId, isLoadingFilters } = useMarksManagementFilters(yearId, '');

    // The current academic year and its ongoing sequence.
    useEffect(() => {
        if (currentYearId !== '' && yearId === '') setYearId(currentYearId);
    }, [currentYearId, yearId]);
    useEffect(() => {
        if (yearId === '' || sequenceId !== '') return;
        const ongoing = getOngoingSequenceId(yearId);
        if (ongoing !== '') setSequenceId(ongoing);
    }, [yearId, sequenceId, getOngoingSequenceId]);

    const sequences = [...derivedExamSequences].sort((a: any, b: any) => (a.sequenceNumber ?? 0) - (b.sequenceNumber ?? 0));

    return (
        <div className="container mx-auto px-0 py-2 sm:p-6">
            <h1 className="text-2xl font-bold mb-4">Marks Management</h1>
            <MarksManagementTabs />

            {sequences.length > 1 && (
                <div className="mb-4 flex flex-wrap gap-2">
                    {sequences.map((s: any) => (
                        <button
                            key={s.id}
                            type="button"
                            onClick={() => setSequenceId(s.id)}
                            className={`px-3 py-1.5 rounded-full text-sm font-medium border ${s.id === sequenceId
                                ? 'bg-indigo-600 border-indigo-600 text-white'
                                : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}
                        >
                            {s.name || `Sequence ${s.sequenceNumber ?? ''}`}
                        </button>
                    ))}
                </div>
            )}

            {isLoadingFilters && sequenceId === '' ? (
                <p className="text-sm text-gray-500">Loading…</p>
            ) : (
                <SubmissionOverview examSequenceId={sequenceId} />
            )}
        </div>
    );
}
