'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { disconnectSocket } from '@/lib/socket';
import type { User } from '@/lib/types';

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
  }) => Promise<void>;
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
  }) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('datn_token', data.accessToken);
    setUser(data.user);
    router.push('/dashboard');
  };

  const logout = () => {
    localStorage.removeItem('datn_token');
    disconnectSocket();
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
