import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest, getToken, setAuth, clearAuth } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [donorProfile, setDonorProfile] = useState(null);
    const [hospitalProfile, setHospitalProfile] = useState(null);
    const [loading, setLoading] = useState(true);
    const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'light');
    const [toast, setToast] = useState(null);

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);
    }, [theme]);

    const toggleTheme = () => setTheme(prev => (prev === 'light' ? 'dark' : 'light'));

    const showToast = useCallback((message, type = 'info') => {
        setToast({ message, type });
        setTimeout(() => setToast(null), 3500);
    }, []);

    const refreshMe = useCallback(async () => {
        if (!getToken()) {
            setUser(null);
            setDonorProfile(null);
            setHospitalProfile(null);
            setLoading(false);
            return null;
        }
        try {
            const data = await apiRequest('/auth/me');
            setUser(data.user);
            setDonorProfile(data.donorProfile || null);
            setHospitalProfile(data.hospitalProfile || null);
            return data;
        } catch {
            setUser(null);
            setDonorProfile(null);
            setHospitalProfile(null);
            return null;
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshMe();
    }, [refreshMe]);

    const login = async (email, password) => {
        const data = await apiRequest('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password })
        });
        setAuth(data.token, data.user);
        await refreshMe();
        return data;
    };

    const register = async (payload) => {
        const data = await apiRequest('/auth/register', {
            method: 'POST',
            body: JSON.stringify(payload)
        });
        setAuth(data.token, data.user);
        await refreshMe();
        return data;
    };

    const logout = async () => {
        try {
            await apiRequest('/auth/logout', { method: 'POST', skipAuthClear: true });
        } catch {
            // ignore
        }
        clearAuth();
        setUser(null);
        setDonorProfile(null);
        setHospitalProfile(null);
    };

    return (
        <AuthContext.Provider value={{
            user,
            donorProfile,
            hospitalProfile,
            loading,
            theme,
            toggleTheme,
            toast,
            showToast,
            login,
            register,
            logout,
            refreshMe
        }}>
            {children}
            {toast && (
                <div
                    className="bb-toast"
                    style={{
                        background: toast.type === 'error'
                            ? 'linear-gradient(135deg,#ef4444,#dc2626)'
                            : toast.type === 'success'
                                ? 'linear-gradient(135deg,#10b981,#059669)'
                                : 'linear-gradient(135deg,#3399ff,#2563eb)'
                    }}
                >
                    {toast.message}
                </div>
            )}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    return useContext(AuthContext);
}
