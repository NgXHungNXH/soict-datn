'use client';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { AppointmentsPanel } from '@/components/AppointmentsTab';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import type { Project, ProjectClass } from '@/lib/types';

export default function AppointmentsPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [classes, setClasses] = useState<ProjectClass[]>([]);

  useEffect(() => {
    if (user) {
      api.get<Project[]>('/projects').then((res) => setProjects(res.data)).catch(() => {});
      api.get<ProjectClass[]>('/classes').then((res) => setClasses(res.data)).catch(() => {});
    }
  }, [user]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lịch hẹn Tư vấn</h1>
        </div>

        {user && <AppointmentsPanel user={user} projects={projects} classes={classes} />}
      </div>
    </AppShell>
  );
}
