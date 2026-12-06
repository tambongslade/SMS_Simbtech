'use client';

import React, { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { sessionReallyEnded } from '@/lib/sessionCheck';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';
import { clearCachedReads } from '@/lib/offline/cache';
import { translate } from '@/lib/i18n/translations';

// Types
interface User {
    id: number;
    name: string;
    email: string;
    matricule: string;
    gender: 'MALE' | 'FEMALE';
    dateOfBirth: string;
    phone: string;
    address: string;
    photo?: string;
    status: 'ACTIVE' | 'INACTIVE';
    createdAt: string;
    updatedAt: string;
    userRoles: UserRole[];
}

interface UserRole {
    id: number;
    userId: number;
    role: string;
    academicYearId: number | null;
    createdAt: string;
    updatedAt: string;
}

interface AcademicYear {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    isCurrent: boolean;
    status: 'ACTIVE' | 'COMPLETED' | 'INACTIVE';
    studentCount?: number;
    classCount?: number;
    terms?: Term[];
}

interface Term {
    id: number;
    name: string;
    startDate: string;
    endDate: string;
    feeDeadline: string;
}

interface LoginResponse {
    success: boolean;
    data: {
        token: string;
        expiresIn: string;
        user: User;
    };
}

interface AuthContextType {
    // State
    user: User | null;
    selectedRole: string | null;
    selectedAcademicYear: AcademicYear | null;
    availableRoles: string[];
    availableAcademicYears: AcademicYear[];
    isAuthenticated: boolean;
    isLoading: boolean;
    isSelectingAcademicYear: boolean; // Add new loading state for academic year selection
    currentAcademicYear: AcademicYear | null; // Added this line

    // Actions
    login: (email: string, password: string) => Promise<void>;
    loginParent: (matricule: string) => Promise<void>;
    logout: () => void;
    selectRole: (role: string) => Promise<void>;
    selectAcademicYear: (academicYear: AcademicYear) => Promise<void>; // Make this async
    refreshUser: () => Promise<void>;

    // Helpers
    hasRole: (role: string) => boolean;
    requiresAcademicYear: (role: string) => boolean;
    getToken: () => string | null;
}

// Login failures: say which part was wrong. The backend answers 'User not found'
// for an unknown email/phone/matricule and 'Invalid credentials' for a wrong password.
const loginErrorMessage = (error: unknown): string => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const raw = String((error as any)?.data?.error ?? (error instanceof Error ? error.message : ''));
    let message: string;
    if (/user not found/i.test(raw)) message = 'This username is not registered.';
    else if (/invalid credentials/i.test(raw)) message = 'Wrong password. Please try again.';
    else message = error instanceof Error && error.message ? error.message : 'Login failed. Please try again.';
    try {
        if (localStorage.getItem('app-language') === 'fr') return translate(message, 'fr');
    } catch { /* storage unavailable */ }
    return message;
};

const AuthContext = createContext<AuthContextType | null>(null);

// Helper functions
const ROLES_REQUIRING_ACADEMIC_YEAR = [
    'TEACHER',
    'HOD',
    'PRINCIPAL',
    'VICE_PRINCIPAL',
    'DISCIPLINE_MASTER',
    'SENIOR_DISCIPLINE_MASTER',
    'DEAN_OF_DISCIPLINE',
    'DISCIPLINE_COORDINATOR',
    'DEAN_OF_STUDIES',
    'GUIDANCE_COUNSELOR',
    'BURSAR',
    'FEE_AUDITOR',
    'SECRETARY',
    'NURSE',
    'CONTROLLER'
];

const DASHBOARD_ROUTES: Record<string, string> = {
    'SUPER_MANAGER': '/dashboard/super-manager',
    'PRINCIPAL': '/dashboard/principal',
    'VICE_PRINCIPAL': '/dashboard/vice-principal',
    'TEACHER': '/dashboard/teacher',
    'HOD': '/dashboard/hod',
    'BURSAR': '/dashboard/bursar',
    'DISCIPLINE_MASTER': '/dashboard/discipline-master',
    'SENIOR_DISCIPLINE_MASTER': '/dashboard/senior-discipline-master',
    'DEAN_OF_DISCIPLINE': '/dashboard/dean-of-discipline',
    'DISCIPLINE_COORDINATOR': '/dashboard/discipline-coordinator',
    'DEAN_OF_STUDIES': '/dashboard/dean-of-studies',
    'GUIDANCE_COUNSELOR': '/dashboard/guidance-counselor',
    'FEE_AUDITOR': '/dashboard/fee-auditor',
    'SECRETARY': '/dashboard/secretary',
    'NURSE': '/dashboard/nurse',
    'PARENT': '/dashboard/parent-student',
    'STUDENT': '/dashboard/parent-student',
    'MANAGER': '/dashboard/manager',
    'CONTROLLER': '/dashboard/controller'
};

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:4000/api/v1';

// Token management
const getAuthToken = (): string | null => {
    if (typeof window !== 'undefined') {
        return localStorage.getItem('token');
    }
    return null;
};

const setAuthToken = (token: string) => {
    if (typeof window !== 'undefined') {
        localStorage.setItem('token', token);
    }
};

const clearAuthData = () => {
    if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('userData');
        localStorage.removeItem('userRole');
        localStorage.removeItem('academicYear');
        localStorage.removeItem('parentPortal');
    }
};

// A failed request that still carries the HTTP status, so callers can tell a
// rejected login (401) from a network or server hiccup.
class HttpError extends Error {
    status: number;
    constructor(message: string, status: number) {
        super(message);
        this.name = 'HttpError';
        this.status = status;
    }
}

// Server messages that mean the token itself is no good (auth.middleware.ts).
const TOKEN_REJECTED = /invalid token|token expired|invalidated|not active|no token provided/i;

// ExamSequence rows have no display name in the database (only a sequenceNumber
// and status) -- derive one here so every page reading examSequences off
// selectedAcademicYear/availableAcademicYears gets a real label instead of a
// blank name next to the status.
const withDerivedSequenceNames = (years: AcademicYear[]): AcademicYear[] =>
    years.map((year: any) => ({
        ...year,
        examSequences: (year.examSequences || []).map((seq: any) => ({
            ...seq,
            name: seq.name || `Sequence ${seq.sequenceNumber}`,
        })),
    }));

// API functions
const apiCall = async <T,>(endpoint: string, options: RequestInit = {}): Promise<T> => {
    const token = getAuthToken();
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        // Merge existing headers if any, ensuring they are also strings
        ...(options.headers as Record<string, string> || {}),
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers,
    });

    // A wrong login is not an expired session: /auth/login falls through so its reason is shown.
    if (response.status === 401 && endpoint !== '/auth/login') {
        // Only a rejected token ends the session; a 401 from a role-restricted
        // endpoint must not wipe a good login.
        // And only when the server confirms it (twice): a deploy restart or a stale page
        // can answer 401 while the session is fine.
        const body = await response.clone().json().catch(() => ({}));
        if (endpoint === '/auth/me' || TOKEN_REJECTED.test(String(body?.error ?? ''))) {
            if (await sessionReallyEnded()) {
                clearAuthData();
                throw new HttpError('Authentication failed or session expired. Please log in again.', 401);
            }
            throw new HttpError('The server is not answering yet. Please try again in a moment.', 503);
        }
        throw new HttpError('Authentication failed or session expired. Please log in again.', 401);
    }

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new HttpError(errorData.error || errorData.message || `Request failed with status ${response.status}`, response.status);
    }

    return response.json();
};

// Auth Provider Component
export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [selectedRole, setSelectedRole] = useState<string | null>(null);
    const [selectedAcademicYear, setSelectedAcademicYear] = useState<AcademicYear | null>(null);
    const [availableRoles, setAvailableRoles] = useState<string[]>([]);
    const [availableAcademicYears, setAvailableAcademicYears] = useState<AcademicYear[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSelectingAcademicYear, setIsSelectingAcademicYear] = useState(false); // Initialize new loading state
    const router = useRouter();
    const refreshRetries = useRef(0);

    // Initialize auth state on mount
    useEffect(() => {
        const initializeAuth = async () => {
            const token = getAuthToken();
            if (token) {
                try {
                    await refreshUser();
                } catch (error) {
                    // refreshUser handles a rejected session itself; anything else (no
                    // network, the server restarting) must not sign anyone out.
                    console.error('Failed to refresh user:', error);
                    if (error instanceof HttpError && error.status === 401 && (await sessionReallyEnded())) clearAuthData();
                }
            } else {
                // Parent portal sessions are matricule-based and token-free —
                // restore the synthetic parent user saved by loginParent.
                try {
                    const portal = localStorage.getItem('parentPortal');
                    const savedUser = localStorage.getItem('userData');
                    if (portal && savedUser) {
                        const parsed = JSON.parse(savedUser) as User;
                        if (parsed?.userRoles?.some(r => r.role === 'PARENT')) {
                            setUser(parsed);
                            setAvailableRoles(['PARENT']);
                        }
                    }
                } catch { /* corrupted storage — stay logged out */ }
            }
            setIsLoading(false);
        };

        initializeAuth();
    }, []);

    // Restore selected role and academic year from localStorage
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const savedRole = localStorage.getItem('userRole');
            const savedAcademicYear = localStorage.getItem('academicYear');

            if (savedRole) {
                setSelectedRole(savedRole);
            }

            // Conditionally restore academic year
            if (savedAcademicYear) {
                try {
                    const parsedAcademicYear = JSON.parse(savedAcademicYear) as AcademicYear;
                    setSelectedAcademicYear(parsedAcademicYear); // Always set if valid
                } catch (error) {
                    console.error('Failed to parse saved academic year:', error);
                    localStorage.removeItem('academicYear'); // Clear corrupted item
                    setSelectedAcademicYear(null);
                }
            } else {
                setSelectedAcademicYear(null);
            }
        }
    }, []);

    const login = async (email: string, password: string): Promise<void> => {
        setIsLoading(true);
        try {
            const trimmed = email.trim();
            const requestBody: any = { password };

            if (trimmed.includes('@')) {
                requestBody.email = trimmed;
            } else if (/^\+?[\d\s-]+$/.test(trimmed)) {
                // Digits (with optional +, spaces, dashes) → phone. Staff-only on the backend.
                requestBody.phone = trimmed;
            } else {
                requestBody.matricule = trimmed;
            }

            const response: LoginResponse = await apiCall('/auth/login', {
                method: 'POST',
                body: JSON.stringify(requestBody),
            });

            const { token, user } = response.data;
            setAuthToken(token);
            setUser(user);

            const uniqueRoles: string[] = [...new Set((user.userRoles || []).map(ur => ur.role))];

            // A role-less account authenticates fine but has nowhere to land —
            // fail here rather than dropping the user back on the login form
            // behind a success toast, with no way forward.
            if (uniqueRoles.length === 0) {
                clearAuthData();
                setUser(null);
                setAvailableRoles([]);
                throw new Error('No roles found for your account. Please contact administrator.');
            }

            setAvailableRoles(uniqueRoles);

            // Store user data
            localStorage.setItem('userData', JSON.stringify(user));

            toast.success('Login successful!');

            // If there's only one role, automatically select it and trigger the next step
            if (uniqueRoles.length === 1) {
                // Call selectRole which handles academic year check and setting selectedAcademicYear
                await selectRole(uniqueRoles[0]);

                // Only redirect immediately if the selected role does NOT require an academic year
                if (!ROLES_REQUIRING_ACADEMIC_YEAR.includes(uniqueRoles[0])) {
                    redirectToDashboard(uniqueRoles[0]);
                }
            } else {
                // Multiple roles: UI should prompt for selection.
                // Redirect to login page, which is expected to display the role selection
                // based on `availableRoles` in AuthContext.
                router.push('/');
            }

        } catch (error) {
            console.error('Login error:', error);
            toast.error(loginErrorMessage(error));
            throw error;
        } finally {
            setIsLoading(false);
        }
    };

    // Parent portal sign-in: matricule only, no password and no JWT.
    // Validates the matricule against the public per-child dashboard endpoint,
    // then creates a synthetic local PARENT session.
    const loginParent = async (matricule: string): Promise<void> => {
        setIsLoading(true);
        try {
            const normalized = matricule.trim().toUpperCase();
            const res = await fetch(`${API_BASE_URL}/parents/${encodeURIComponent(normalized)}/dashboard`);
            const json = await res.json().catch(() => ({}));
            if (!res.ok || json?.success === false) {
                throw new Error(json?.error || 'Student not found for the provided matricule.');
            }
            const childName: string = json?.data?.student?.name || json?.data?.name || '';

            const parentUser = {
                id: -1,
                name: childName ? `Parent of ${childName}` : 'Parent',
                email: '',
                matricule: normalized,
                gender: 'MALE',
                dateOfBirth: '',
                phone: '',
                address: '',
                status: 'ACTIVE',
                createdAt: '',
                updatedAt: '',
                userRoles: [{ id: -1, userId: -1, role: 'PARENT', academicYearId: null, createdAt: '', updatedAt: '' }],
            } as User;

            // Keep a device-local list of children (multi-child parents add more later)
            let matricules: string[] = [normalized];
            try {
                const existing = JSON.parse(localStorage.getItem('parentPortal') || 'null');
                matricules = Array.from(new Set([...(existing?.matricules || []), normalized]));
            } catch { /* start fresh */ }
            localStorage.setItem('parentPortal', JSON.stringify({ matricules, active: normalized }));
            localStorage.setItem('userData', JSON.stringify(parentUser));
            localStorage.setItem('userRole', 'PARENT');

            setUser(parentUser);
            setAvailableRoles(['PARENT']);
            setSelectedRole('PARENT');
            toast.success(childName ? `Welcome! Viewing ${childName}.` : 'Welcome!');
            router.push('/dashboard/parent-student');
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'Could not find that matricule. Please check and try again.');
            throw error;
        } finally {
            setIsLoading(false);
        }
    };

    const logout = (): void => {
        // Drop cached reads so the next person to use this phone cannot see the
        // previous user's data. The unsent write queue is deliberately kept —
        // it belongs to whoever entered it and reappears when they log back in.
        void clearCachedReads();
        clearAuthData();
        setUser(null);
        setSelectedRole(null);
        setSelectedAcademicYear(null);
        setAvailableRoles([]);
        setAvailableAcademicYears([]);
        toast('Logged out successfully.');
        router.push('/');
    };

    const selectRole = async (role: string): Promise<void> => {
        setIsLoading(true);
        try {
            setSelectedRole(role);
            localStorage.setItem('userRole', role);

            // Fetch academic years relevant to the selected role
            if (ROLES_REQUIRING_ACADEMIC_YEAR.includes(role)) {
                const academicYearsResponse = await apiCall<{ data: { academicYears: AcademicYear[], currentAcademicYearId: number, userHasAccessTo: number[] } }>(`/academic-years/available-for-role?role=${role}`);
                const fetchedAcademicYears = withDerivedSequenceNames(academicYearsResponse.data.academicYears);
                setAvailableAcademicYears(fetchedAcademicYears);

                if (fetchedAcademicYears.length === 1) {
                    // Only one year is open to this role — picking it is not a
                    // decision, so make it silently instead of prompting.
                    const onlyYear = fetchedAcademicYears[0];
                    setSelectedAcademicYear(onlyYear);
                    localStorage.setItem('academicYear', JSON.stringify(onlyYear));
                } else {
                    // Several years: the UI must prompt for one.
                    setSelectedAcademicYear(null);
                    localStorage.removeItem('academicYear'); // Clear any old saved academic year
                }

                if (fetchedAcademicYears.length === 0) {
                    toast.error('No academic years available for this role. Please contact administrator.');
                }

            } else {
                // For roles that do NOT require an academic year
                setSelectedAcademicYear(null);
                localStorage.removeItem('academicYear');
                setAvailableAcademicYears([]);
            }

            // Removed redirectToDashboard(role) from here.
            // Redirection logic will be handled after academic year selection or in login flow.
        } catch (error) {
            console.error('Error selecting role:', error);
            toast.error(error instanceof Error ? error.message : 'Failed to select role.');
            // Revert role selection if API call fails
            setSelectedRole(null);
            localStorage.removeItem('userRole');
        } finally {
            setIsLoading(false);
        }
    };

    const selectAcademicYear = async (academicYear: AcademicYear): Promise<void> => {
        setIsSelectingAcademicYear(true); // Set loading state
        try {
            // Show initial loading toast
            const loadingToast = toast.loading(`Setting up ${academicYear.name}...`);

            setSelectedAcademicYear(academicYear);
            if (typeof window !== 'undefined') {
                localStorage.setItem('academicYear', JSON.stringify(academicYear));
            }

            // Simulate some processing time (can be removed if you have actual async operations)
            await new Promise(resolve => setTimeout(resolve, 2000));

            // Dismiss loading toast and show success
            toast.dismiss(loadingToast);
            toast.success(`Academic Year set to ${academicYear.name}`);

            // Redirect to dashboard after academic year is selected
            if (selectedRole) {
                redirectToDashboard(selectedRole);
            }
        } catch (error) {
            console.error('Error selecting academic year:', error);
            toast.error(error instanceof Error ? error.message : 'Failed to select academic year.');
        } finally {
            setIsSelectingAcademicYear(false); // Reset loading state
        }
    };

    const redirectToDashboard = (role: string): void => {
        const path = DASHBOARD_ROUTES[role] || '/dashboard';
        router.push(path);
    };

    const refreshUser = async (): Promise<void> => {
        setIsLoading(true);
        try {
            const token = getAuthToken();
            if (!token) {
                clearAuthData();
                router.push('/');
                return;
            }

            const response = await apiCall<{ data: User }>('/auth/me');
            const user: User = response.data;

            // Ensure user object and userRoles exist before proceeding
            if (!user || !user.userRoles) {
                console.error('Refresh user: Invalid user data received from /auth/me', user);
                clearAuthData();
                router.push('/');
                toast.error('Invalid user session. Please log in again.');
                return; // Exit early
            }

            setUser(user);

            // Extract unique roles
            const uniqueRoles: string[] = [...new Set(user.userRoles.map(ur => ur.role))];
            setAvailableRoles(uniqueRoles);

            // Restore selected role and academic year based on refreshed user data
            const savedRole = localStorage.getItem('userRole');
            const savedAcademicYearString = localStorage.getItem('academicYear');

            let refreshedSelectedRole = savedRole;
            let refreshedAcademicYear: AcademicYear | null = null;

            if (user.userRoles.some(ur => ur.role === savedRole)) {
                setSelectedRole(savedRole);
            } else if (uniqueRoles.length > 0) {
                // If saved role is no longer valid, default to first available role
                setSelectedRole(uniqueRoles[0]);
                localStorage.setItem('userRole', uniqueRoles[0]);
                refreshedSelectedRole = uniqueRoles[0];
            } else {
                // No roles available, clear auth and redirect
                clearAuthData();
                router.push('/');
                toast.error('No roles found for your account. Please contact administrator.');
                return; // Exit early as there's no valid role
            }

            // Attempt to restore academic year if a valid academic year dependent role is selected
            if (refreshedSelectedRole && ROLES_REQUIRING_ACADEMIC_YEAR.includes(refreshedSelectedRole)) {
                // Do NOT automatically set selectedAcademicYear from localStorage or API for these roles
                // The UI should prompt the user to select one from availableAcademicYears.
                // We only ensure availableAcademicYears is populated.

                const academicYearsResponse = await apiCall<{ data: { academicYears: AcademicYear[], currentAcademicYearId: number } }>(`/academic-years/available-for-role?role=${refreshedSelectedRole}`);
                const fetchedAcademicYears = withDerivedSequenceNames(academicYearsResponse.data.academicYears);
                setAvailableAcademicYears(fetchedAcademicYears);

                // If no academic years are found for the role, toast an error.
                if (fetchedAcademicYears.length === 0) {
                    toast.error(`No academic years found for role: ${refreshedSelectedRole}. Please contact administrator.`);
                } else {
                    // Restore the previously selected academic year across refreshes /
                    // deep-links, as long as it's still valid for this role. Falls back
                    // to the current academic year so dependent pages (e.g. Fee
                    // Management) aren't left without one.
                    let restored: AcademicYear | null = null;
                    if (savedAcademicYearString) {
                        try {
                            const saved = JSON.parse(savedAcademicYearString) as AcademicYear;
                            restored = fetchedAcademicYears.find(y => y.id === saved.id) || null;
                        } catch {
                            restored = null;
                        }
                    }
                    if (!restored) {
                        const currentId = academicYearsResponse.data.currentAcademicYearId;
                        restored = fetchedAcademicYears.find(y => y.id === currentId) || null;
                    }
                    if (restored) {
                        refreshedAcademicYear = restored;
                        setSelectedAcademicYear(restored);
                        localStorage.setItem('academicYear', JSON.stringify(restored));
                    }
                }

            } else {
                // For roles that do NOT require an academic year, clear any saved academic year
                setSelectedAcademicYear(null);
                localStorage.removeItem('academicYear');
                setAvailableAcademicYears([]);
            }
        } catch (error) {
            console.error('Error refreshing user session:', error);
            if (error instanceof HttpError && error.status === 401) {
                // The server rejected the saved login: this is a real sign-out.
                toast.error(error.message);
                clearAuthData();
                router.push('/');
            } else {
                // No signal, a timeout, or the server restarting (an update): the login
                // is still good. Keep it, run on the saved profile, and try again shortly.
                try {
                    const saved = JSON.parse(localStorage.getItem('userData') || 'null') as User | null;
                    if (saved?.userRoles?.length) {
                        setUser(saved);
                        setAvailableRoles([...new Set(saved.userRoles.map(ur => ur.role))]);
                    }
                } catch { /* corrupted cache — stay as is */ }
                if (refreshRetries.current < 3) {
                    refreshRetries.current += 1;
                    setTimeout(() => { refreshUser().catch(() => { /* handled inside */ }); }, 10000);
                }
            }
        } finally {
            setIsLoading(false);
        }
    };

    const hasRole = (role: string): boolean => {
        return user?.userRoles?.some(ur => ur.role === role) || false;
    };

    const requiresAcademicYear = (role: string): boolean => {
        return ROLES_REQUIRING_ACADEMIC_YEAR.includes(role);
    };

    const getToken = (): string | null => {
        return getAuthToken();
    };

    return (
        <AuthContext.Provider value={{
            user,
            selectedRole,
            selectedAcademicYear,
            availableRoles,
            availableAcademicYears,
            isAuthenticated: !!user,
            isLoading,
            isSelectingAcademicYear, // Provide new loading state
            currentAcademicYear: selectedAcademicYear, // Provide currentAcademicYear from selectedAcademicYear

            login,
            loginParent,
            logout,
            selectRole,
            selectAcademicYear,
            refreshUser,
            hasRole,
            requiresAcademicYear,
            getToken,
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (context === null) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}; 