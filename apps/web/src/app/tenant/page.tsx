'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { LoadingState } from '@/components/LoadingState';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

interface LeaseRow {
  id: string;
  unit_id: string;
  unit_number: string;
  property_name: string;
  start_date: string;
  end_date: string;
  monthly_rent: string;
  status: string;
}

interface RentScheduleRow {
  id: string;
  lease_id: string;
  due_date: string;
  amount_due: string;
  amount_paid: string;
  status: string;
}

interface ApplicationRow {
  id: string;
  property_name: string;
  unit_number: string;
  status: string;
}

export default function TenantPortalPage() {
  const queryClient = useQueryClient();
  const [maintUnitId, setMaintUnitId] = useState('');
  const [maintTitle, setMaintTitle] = useState('');
  const [maintDescription, setMaintDescription] = useState('');
  const [payLeaseId, setPayLeaseId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const leasesQuery = useQuery({
    queryKey: ['tenant-leases'],
    queryFn: () => apiFetch<PaginatedResponse<LeaseRow>>('/leases?limit=20'),
  });
  const rentQuery = useQuery({
    queryKey: ['tenant-rent'],
    queryFn: () => apiFetch<PaginatedResponse<RentScheduleRow>>('/rent-schedules?limit=20'),
  });
  const appsQuery = useQuery({
    queryKey: ['tenant-apps'],
    queryFn: () => apiFetch<PaginatedResponse<ApplicationRow>>('/applications?limit=20'),
  });

  async function handlePayment(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      const idempotencyKey = `web-pay-${payLeaseId.slice(0, 8)}-${Date.now()}`;
      await apiFetch('/payments', {
        method: 'POST',
        body: JSON.stringify({
          leaseId: payLeaseId,
          amount: Number(payAmount),
          currency: 'INR',
          idempotencyKey,
        }),
      });
      setPayAmount('');
      setMessage('Payment recorded via sandbox payment adapter.');
      await queryClient.invalidateQueries({ queryKey: ['tenant-rent'] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process payment');
    }
  }

  async function handleMaintenance(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      await apiFetch('/maintenance', {
        method: 'POST',
        body: JSON.stringify({
          unitId: maintUnitId,
          title: maintTitle,
          description: maintDescription,
          priority: 'MEDIUM',
        }),
      });
      setMaintTitle('');
      setMaintDescription('');
      setMessage('Maintenance ticket submitted.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit maintenance ticket');
    }
  }

  const leases = leasesQuery.data?.data ?? [];

  return (
    <RoleGuard allowedRoles={['ACTIVE_TENANT', 'PROSPECTIVE_TENANT', 'ADMIN']}>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Tenant Portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your rental applications, active leases, rent schedules, and maintenance requests.
          </p>
        </div>

        {message ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {message}
          </div>
        ) : null}
        {error ? <ErrorBanner message={error} /> : null}

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">My Applications</h2>
          {appsQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading applications..." />
            </div>
          ) : (appsQuery.data?.data ?? []).length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No applications submitted"
                description="Browse active listings to submit your first rental application."
              />
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {appsQuery.data!.data.map((app) => (
                <div key={app.id} className="rounded-lg border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">
                    {app.property_name} &middot; {app.unit_number}
                  </p>
                  <div className="mt-2">
                    <StatusBadge status={app.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Leases &amp; Rent Schedule</h2>
          {leasesQuery.isLoading || rentQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading leases..." />
            </div>
          ) : leases.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No active leases"
                description="Once an owner activates your lease, rent schedules will appear here."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {leases.map((lease) => (
                <div
                  key={lease.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 p-4"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {lease.property_name} &middot; Unit {lease.unit_number}
                    </p>
                    <p className="text-xs text-slate-600">
                      {lease.start_date?.slice(0, 10)} to {lease.end_date?.slice(0, 10)} &middot; INR{' '}
                      {Number(lease.monthly_rent).toLocaleString()}/mo
                    </p>
                  </div>
                  <StatusBadge status={lease.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handlePayment}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Simulated Rent Payment</h2>
            <select
              required
              value={payLeaseId}
              onChange={(e) => setPayLeaseId(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Lease</option>
              {leases.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.property_name} - {l.unit_number}
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min="1"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Amount (INR)"
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Submit Payment
            </button>
          </form>

          <form
            onSubmit={handleMaintenance}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Report Maintenance Issue</h2>
            <select
              required
              value={maintUnitId}
              onChange={(e) => setMaintUnitId(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Unit</option>
              {leases.map((l) => (
                <option key={l.id} value={l.unit_id}>
                  {l.property_name} - {l.unit_number}
                </option>
              ))}
            </select>
            <input
              required
              value={maintTitle}
              onChange={(e) => setMaintTitle(e.target.value)}
              placeholder="Issue Title"
              className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={2}
              value={maintDescription}
              onChange={(e) => setMaintDescription(e.target.value)}
              placeholder="Describe the issue..."
              className="mt-3 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
            <button
              type="submit"
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Submit Ticket
            </button>
          </form>
        </div>
      </div>
    </RoleGuard>
  );
}
