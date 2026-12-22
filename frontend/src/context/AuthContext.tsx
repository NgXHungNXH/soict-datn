'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import type { User } from '@/lib/types';

export interface RegisterResult {
  requiresVerification?: boolean;
  email?: string;
  mailDelivered?: boolean;
  message?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (
    email: string,
    password: string,
    portalRole?: 'ADVISOR' | 'STUDENT',
  ) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role?: 'ADVISOR' | 'STUDENT';
    studentCode?: string;
  }) => Promise<RegisterResult>;
  verifyEmail: (email: string, code: string) => Promise<void>;
  resendVerification: (email: string) => Promise<{ message?: string; mailDelivered?: boolean }>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('datn_token') : null;
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get<User>('/auth/me');
      setUser(data);
    } catch {
      localStorage.removeItem('datn_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (
    email: string,
    password: string,
    portalRole?: 'ADVISOR' | 'STUDENT',
  ) => {
    const { data } = await api.post('/auth/login', { email, password, portalRole });
    localStorage.setItem('datn_token', data.accessToken);
    setUser(data.user);
    router.push('/dashboard');
  };

  const register = async (payload: {
    email: string;
    password: string;
    fullName: string;
    role?: 'ADVISOR' | 'STUDENT';
    studentCode?: string;
  }): Promise<RegisterResult> => {
    const { data } = await api.post('/auth/register', payload);
    if (data.requiresVerification) {
      return {
        requiresVerification: true,
        email: data.email,
        mailDelivered: data.mailDelivered,
        message: data.message,
      };
    }
    localStorage.setItem('datn_token', data.accessToken);
    setUser(data.user);
    router.push('/dashboard');
    return { requiresVerification: false };
  };

  const verifyEmail = async (email: string, code: string) => {
    const { data } = await api.post('/auth/verify-email', { email, code });
    localStorage.setItem('datn_token', data.accessToken);
    setUser(data.user);
    router.push('/dashboard');
  };

  const resendVerification = async (email: string) => {
    const { data } = await api.post('/auth/resend-verification', { email });
    return { message: data.message, mailDelivered: data.mailDelivered };
  };

  const logout = () => {
    localStorage.removeItem('datn_token');
    disconnectSocket();
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        verifyEmail,
        resendVerification,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
