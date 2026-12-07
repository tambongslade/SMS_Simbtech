"use client";
import React, { useState, useEffect, useMemo } from "react";
import { toast } from "react-hot-toast";
import { AddEditPersonnelModal } from "../personnel-management/components/AddEditPersonnelModal";
import apiService from "../../../../lib/apiService";
import { useLanguage } from "@/components/context/LanguageContext";

// Bursar type
type Bursar = {
    id: number;
    name: string;
    email: string;
    phone?: string;
    dateJoined?: string;
    roles: string[];
    status: 'active' | 'inactive';
};

function formatDate(dateString?: string) {
    if (!dateString) return "-";
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return "-";
    return d.toISOString().split("T")[0];
}

export default function BursarManagementPage() {
    const { t } = useLanguage();
    const [bursars, setBursars] = useState<Bursar[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingBursar, setEditingBursar] = useState<Bursar | null>(null);
    const [formData, setFormData] = useState<Partial<Bursar>>({});

    // Fetch bursars
    const fetchBursars = async () => {
        setIsLoading(true);
        try {
            const result = await apiService.get(`/users?role=BURSAR`);
            setBursars(
                (result.data || []).map((b: any) => ({
                    id: b.id,
                    name: b.name,
                    email: b.email,
                    phone: b.phone,
                    dateJoined: b.dateJoined || b.createdAt || b.date_joined,
                    roles: b.userRoles ? b.userRoles.map((r: any) => r.role) : [],
                    status: typeof b.status === 'string' && b.status.toLowerCase() === 'active' ? 'active' : 'inactive',
                }))
            );
        } catch (error) {
            toast.error("Failed to load bursars");
            setBursars([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchBursars();
    }, []);

    // Handlers
    const openEditModal = (bursar: Bursar) => {
        setEditingBursar(bursar);
        setFormData({ ...bursar });
        setIsEditModalOpen(true);
    };
    const closeEditModal = () => {
        setIsEditModalOpen(false);
        setEditingBursar(null);
        setFormData({});
    };
    const handleEditInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };
    const handleUpdateBursar = async () => {
        if (!editingBursar || !formData) return;
        if (!formData.name || !formData.email) {
            toast.error("Name and email are required.");
            return;
        }
        setIsLoading(true);
        try {
            await apiService.put(`/users/${editingBursar.id}`, {
                name: formData.name,
                email: formData.email,
                phone: formData.phone || null,
            });
            toast.success("Bursar updated successfully!");
            closeEditModal();
            fetchBursars();
        } catch (error) {
            toast.error("Failed to update bursar");
        } finally {
            setIsLoading(false);
        }
    };

    // Table rendering
    return (
        <div className="min-h-screen bg-gray-50 px-0 py-2 sm:p-6">
            <div className="max-w-4xl mx-auto">
                <h1 className="text-2xl font-bold text-gray-900 mb-6">{t('Bursar Management')}</h1>
                <div className="bg-white rounded-lg shadow-sm overflow-hidden">
                    {isLoading && bursars.length === 0 ? (
                        <div className="p-6 text-center text-gray-500 italic">{t('Loading bursars...')}</div>
                    ) : !isLoading && bursars.length === 0 ? (
                        <div className="p-6 text-center text-gray-500">{t('No bursars found.')}</div>
                    ) : (
                        <>
                        <div className="hidden md:block overflow-x-auto">
                            <table className="min-w-full divide-y divide-gray-200">
                                <thead className="bg-gray-50">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('Name')}</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('Email')}</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('Phone')}</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('Date Joined')}</th>
                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{t('Actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-gray-200">
                                    {bursars.map((bursar) => (
                                        <tr key={bursar.id} className="hover:bg-gray-50">
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{bursar.name}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{bursar.email}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{bursar.phone || '-'}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(bursar.dateJoined)}</td>
                                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                                                <button
                                                    onClick={() => openEditModal(bursar)}
                                                    className="px-3 py-1 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
                                                    disabled={isLoading}
                                                >
                                                    {t('Edit')}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <div className="md:hidden divide-y divide-gray-100">
                            {bursars.map((bursar) => (
                                <div key={bursar.id} className="p-4 space-y-1.5">
                                    <div className="text-sm font-semibold text-gray-900 break-words">{bursar.name}</div>
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="text-xs text-gray-500">{t('Email')}</span>
                                        <span className="text-sm text-gray-900 text-right break-words">{bursar.email}</span>
                                    </div>
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="text-xs text-gray-500">{t('Phone')}</span>
                                        <span className="text-sm text-gray-900 text-right break-words">{bursar.phone || '-'}</span>
                                    </div>
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="text-xs text-gray-500">{t('Date Joined')}</span>
                                        <span className="text-sm text-gray-900 text-right break-words">{formatDate(bursar.dateJoined)}</span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 pt-1.5">
                                        <button
                                            onClick={() => openEditModal(bursar)}
                                            className="px-3 py-1 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50"
                                            disabled={isLoading}
                                        >
                                            Edit
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                        </>
                    )}
                </div>
            </div>
            {isEditModalOpen && editingBursar && (
                <AddEditPersonnelModal
                    isOpen={isEditModalOpen}
                    onClose={closeEditModal}
                    onSubmit={handleUpdateBursar}
                    initialData={editingBursar}
                    formData={formData}
                    setFormData={setFormData}
                    isLoading={isLoading}
                    allRoles={[{ value: "BURSAR", label: t('Bursar') }]}
                />
            )}
        </div>
    );
} 