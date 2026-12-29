'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

interface MaintenanceRow {
  id: string;
  property_name: string;
  unit_number: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  estimated_cost: string | null;
  actual_cost: string | null;
}

export default function FacilityPortalPage() {
  const queryClient = useQueryClient();
  const [priorityFilter, setPriorityFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['facility-maintenance'],
    queryFn: () => apiFetch<PaginatedResponse<MaintenanceRow>>('/maintenance?limit=50'),
  });

  async function updateStatus(id: string, status: 'IN_PROGRESS' | 'RESOLVED') {
    await apiFetch(`/maintenance/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await queryClient.invalidateQueries({ queryKey: ['facility-maintenance'] });
  }

  const tickets = (data?.data ?? []).filter(
    (item) => !priorityFilter || item.priority === priorityFilter,
  );

  return (
    <RoleGuard allowedRoles={['FACILITY_MANAGER', 'OWNER', 'ADMIN']}>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Facility Operations</h1>
            <p className="mt-1 text-sm text-slate-600">
              Manage assigned maintenance tickets, priorities, and resolution status.
            </p>
          </div>
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">All Priorities</option>
            <option value="EMERGENCY">Emergency</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        {isLoading ? (
          <LoadingState label="Loading maintenance queue..." />
        ) : tickets.length === 0 ? (
          <EmptyState
            title="No maintenance tickets"
            description="No tickets match the current filter."
          />
        ) : (
          <div className="space-y-3">
            {tickets.map((ticket) => (
              <div
                key={ticket.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-semibold text-slate-900">{ticket.title}</h2>
                    <StatusBadge status={ticket.priority} />
                    <StatusBadge status={ticket.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {ticket.property_name} &middot; Unit {ticket.unit_number}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">{ticket.description}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updateStatus(ticket.id, 'IN_PROGRESS')}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Start Work
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateStatus(ticket.id, 'RESOLVED')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                  >
                    Mark Resolved
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
