'use client';

// Super Manager only: the Fee Defaulters list, plus a Statistics tab (defaulters and
// collection over time). The other roles' Fee Defaulters pages show the list only.

import { useEffect, useState } from 'react';
import DefaultersReport from '@/components/finance/DefaultersReport';
import FeeDefaulterStats from '@/components/finance/FeeDefaulterStats';

type Tab = 'list' | 'statistics';

export default function DefaultersPage() {
    const [tab, setTab] = useState<Tab>('list');

    // Keep the tab in the address (#statistics) so a refresh or a shared link opens it.
    useEffect(() => {
        if (window.location.hash === '#statistics') setTab('statistics');
    }, []);
    const choose = (next: Tab) => {
        setTab(next);
        try {
            window.history.replaceState(null, '', next === 'statistics' ? '#statistics' : window.location.pathname);
        } catch {
            /* not important */
        }
    };

    return (
        <div>
            <div className="px-4 sm:px-6 pt-4 sm:pt-6">
                <div className="inline-flex rounded-md border border-gray-300 overflow-hidden text-sm" role="tablist">
                    {([
                        { key: 'list', label: 'Defaulters list' },
                        { key: 'statistics', label: 'Statistics' },
                    ] as { key: Tab; label: string }[]).map(t => (
                        <button
                            key={t.key}
                            role="tab"
                            aria-selected={tab === t.key}
                            onClick={() => choose(t.key)}
                            className={`px-4 py-2 font-medium ${tab === t.key ? 'bg-blue-600 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            </div>
            {tab === 'list' ? (
                <DefaultersReport />
            ) : (
                <div className="p-4 sm:p-6">
                    <FeeDefaulterStats />
                </div>
            )}
        </div>
    );
}
