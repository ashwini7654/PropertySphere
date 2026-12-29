'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery } from '@tanstack/react-query';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

export default function AdminPortalPage() {
  const propertiesQuery = useQuery({
    queryKey: ['admin-properties'],
    queryFn: () => apiFetch<PaginatedResponse<{ id: string }>>('/properties?limit=1'),
  });
  const listingsQuery = useQuery({
    queryKey: ['admin-listings'],
    queryFn: () => apiFetch<PaginatedResponse<{ id: string }>>('/listings?limit=1'),
  });
  const leasesQuery = useQuery({
    queryKey: ['admin-leases'],
    queryFn: () => apiFetch<PaginatedResponse<{ id: string }>>('/leases?limit=1'),
  });

  return (
    <RoleGuard allowedRoles={['ADMIN']}>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Admin Governance Portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform-wide operational metrics, role distribution, and immutable audit trail status.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Properties</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {propertiesQuery.data?.pagination.total ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Active Listings</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {listingsQuery.data?.pagination.total ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Total Leases</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {leasesQuery.data?.pagination.total ?? 0}
            </p>
          </div>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">RBAC Role Matrix</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Primary Scope</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 pr-4 font-medium">OWNER</td>
                  <td className="py-3 pr-4 text-slate-600">Properties, units, applications, leases</td>
                  <td className="py-3"><StatusBadge status="ACTIVE" /></td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium">BROKER</td>
                  <td className="py-3 pr-4 text-slate-600">Assigned listings, inquiries, site visits</td>
                  <td className="py-3"><StatusBadge status="ACTIVE" /></td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium">ACTIVE_TENANT / PROSPECTIVE_TENANT</td>
                  <td className="py-3 pr-4 text-slate-600">Search, applications, own leases &amp; rent</td>
                  <td className="py-3"><StatusBadge status="ACTIVE" /></td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-medium">FACILITY_MANAGER</td>
                  <td className="py-3 pr-4 text-slate-600">Maintenance queue (no private lease financials)</td>
                  <td className="py-3"><StatusBadge status="ACTIVE" /></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
