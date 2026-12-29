'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, FileText, Home, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/EmptyState';
import { ErrorBanner } from '@/components/ErrorBanner';
import { LoadingState } from '@/components/LoadingState';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

interface PropertyRow {
  id: string;
  name: string;
  city: string;
  state: string;
  property_type: string;
  total_units: number;
}

interface UnitRow {
  id: string;
  unit_number: string;
  property_name: string;
  base_rent: string;
  status: string;
}

interface ApplicationRow {
  id: string;
  unit_id: string;
  unit_number: string;
  property_name: string;
  monthly_income: string;
  move_in_date: string;
  status: string;
}

interface LeaseRow {
  id: string;
  status: string;
}

export default function OwnerPortalPage() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [propertyType, setPropertyType] = useState('APARTMENT');
  const [totalUnits, setTotalUnits] = useState('1');
  const [actionError, setActionError] = useState<string | null>(null);

  const propertiesQuery = useQuery({
    queryKey: ['owner-properties'],
    queryFn: () => apiFetch<PaginatedResponse<PropertyRow>>('/properties?limit=50'),
  });
  const unitsQuery = useQuery({
    queryKey: ['owner-units'],
    queryFn: () => apiFetch<PaginatedResponse<UnitRow>>('/units?limit=50'),
  });
  const leasesQuery = useQuery({
    queryKey: ['owner-leases'],
    queryFn: () => apiFetch<PaginatedResponse<LeaseRow>>('/leases?limit=50'),
  });
  const appsQuery = useQuery({
    queryKey: ['owner-applications'],
    queryFn: () => apiFetch<PaginatedResponse<ApplicationRow>>('/applications?limit=50'),
  });

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    try {
      await apiFetch('/properties', {
        method: 'POST',
        body: JSON.stringify({
          name,
          addressLine1,
          city,
          state,
          postalCode,
          propertyType,
          totalUnits: Number(totalUnits),
        }),
      });
      setName('');
      setAddressLine1('');
      setCity('');
      setState('');
      setPostalCode('');
      await queryClient.invalidateQueries({ queryKey: ['owner-properties'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create property');
    }
  }

  async function handleReviewApplication(id: string, status: 'APPROVED' | 'REJECTED') {
    setActionError(null);
    try {
      await apiFetch(`/applications/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await queryClient.invalidateQueries({ queryKey: ['owner-applications'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to review application');
    }
  }

  const properties = propertiesQuery.data?.data ?? [];
  const units = unitsQuery.data?.data ?? [];
  const leases = leasesQuery.data?.data ?? [];
  const applications = appsQuery.data?.data ?? [];
  const activeLeases = leases.filter((l) => l.status === 'ACTIVE').length;
  const occupancyPct = units.length > 0 ? Math.round((activeLeases / units.length) * 100) : 0;

  return (
    <RoleGuard allowedRoles={['OWNER', 'ADMIN']}>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Owner Portal</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage properties, units, incoming applications, and lease readiness.
          </p>
        </div>

        {actionError ? <ErrorBanner message={actionError} /> : null}

        <div className="grid gap-4 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Properties</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Building2 className="h-5 w-5 text-brand-600" />
              {properties.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Units</p>
            <p className="mt-1 flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Home className="h-5 w-5 text-brand-600" />
              {units.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Active Leases</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{activeLeases}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Occupancy</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{occupancyPct}%</p>
          </div>
        </div>

        <form
          onSubmit={handleCreateProperty}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <Plus className="h-4 w-4 text-brand-600" />
            Add Property
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Property Name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={addressLine1}
              onChange={(e) => setAddressLine1(e.target.value)}
              placeholder="Address Line 1"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="State"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="Postal Code"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex gap-2">
              <select
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="APARTMENT">Apartment</option>
                <option value="CONDOMINIUM">Condominium</option>
                <option value="TOWNHOUSE">Townhouse</option>
              </select>
              <input
                type="number"
                min="1"
                value={totalUnits}
                onChange={(e) => setTotalUnits(e.target.value)}
                className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Create Property
          </button>
        </form>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Properties &amp; Units</h2>
          {propertiesQuery.isLoading || unitsQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading portfolio..." />
            </div>
          ) : units.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No units yet"
                description="Create a property and add units to start marketing listings."
              />
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Property</th>
                    <th className="py-2 pr-4">Unit</th>
                    <th className="py-2 pr-4">Base Rent</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {units.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900">{u.property_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{u.unit_number}</td>
                      <td className="py-3 pr-4 text-slate-700">
                        INR {Number(u.base_rent).toLocaleString()}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={u.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Application Review Queue</h2>
          <p className="mt-1 text-xs text-slate-500">
            Approving an application marks it ready for lease drafting without auto-activating a
            lease.
          </p>
          {appsQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading applications..." />
            </div>
          ) : applications.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No applications to review"
                description="Submitted rental applications for your units will appear here."
              />
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Unit</th>
                    <th className="py-2 pr-4">Monthly Income</th>
                    <th className="py-2 pr-4">Move-in</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {applications.map((app) => (
                    <tr key={app.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {app.property_name} &middot; {app.unit_number}
                      </td>
                      <td className="py-3 pr-4">INR {Number(app.monthly_income).toLocaleString()}</td>
                      <td className="py-3 pr-4">{app.move_in_date?.slice(0, 10)}</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={app.status} />
                      </td>
                      <td className="py-3">
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void handleReviewApplication(app.id, 'APPROVED')}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3 w-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewApplication(app.id, 'REJECTED')}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700"
                          >
                            <X className="h-3 w-3" />
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <FileText className="h-4 w-4 text-brand-600" />
            Document Vault
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Lease agreements and property compliance documents are protected by role-scoped access
            controls via <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">/api/v1/documents/:id</code>.
          </p>
        </section>
      </div>
    </RoleGuard>
  );
}
