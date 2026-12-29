'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, FileText, Home, Plus, ShieldCheck, X } from 'lucide-react';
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
  security_deposit: string;
  status: string;
}

interface ApplicationRow {
  id: string;
  unit_id: string;
  applicant_id: string;
  unit_number: string;
  property_name: string;
  monthly_income: string;
  move_in_date: string;
  status: string;
}

interface LeaseRow {
  id: string;
  unit_number: string;
  property_name: string;
  start_date: string;
  end_date: string;
  monthly_rent: string;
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

  // Add Unit state
  const [unitPropertyId, setUnitPropertyId] = useState('');
  const [unitNumber, setUnitNumber] = useState('');
  const [unitBedrooms, setUnitBedrooms] = useState('2');
  const [unitAreaSqft, setUnitAreaSqft] = useState('1100');
  const [unitBaseRent, setUnitBaseRent] = useState('35000');

  // Publish Listing state
  const [listingUnitId, setListingUnitId] = useState('');
  const [listingTitle, setListingTitle] = useState('');
  const [listingRent, setListingRent] = useState('35000');

  const [feedback, setFeedback] = useState<string | null>(null);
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
    setFeedback(null);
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
      setFeedback('Property created.');
      await queryClient.invalidateQueries({ queryKey: ['owner-properties'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create property');
    }
  }

  async function handleCreateUnit(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setFeedback(null);
    try {
      await apiFetch('/units', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: unitPropertyId,
          unitNumber,
          bedrooms: Number(unitBedrooms),
          bathrooms: 2,
          areaSqft: Number(unitAreaSqft),
          baseRent: Number(unitBaseRent),
          securityDeposit: Number(unitBaseRent) * 3,
          status: 'AVAILABLE',
        }),
      });
      setUnitNumber('');
      setFeedback('Unit added to property.');
      await queryClient.invalidateQueries({ queryKey: ['owner-units'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to add unit');
    }
  }

  async function handlePublishListing(e: React.FormEvent) {
    e.preventDefault();
    setActionError(null);
    setFeedback(null);
    try {
      await apiFetch('/listings', {
        method: 'POST',
        body: JSON.stringify({
          unitId: listingUnitId,
          title: listingTitle,
          monthlyRent: Number(listingRent),
          depositAmount: Number(listingRent) * 3,
          availableFrom: new Date().toISOString().slice(0, 10),
          status: 'ACTIVE',
        }),
      });
      setListingTitle('');
      setFeedback('Listing published to public search.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to publish listing');
    }
  }

  async function handleReviewApplication(id: string, status: 'APPROVED' | 'REJECTED') {
    setActionError(null);
    setFeedback(null);
    try {
      await apiFetch(`/applications/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setFeedback(`Application ${status.toLowerCase()}.`);
      await queryClient.invalidateQueries({ queryKey: ['owner-applications'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to review application');
    }
  }

  async function handleCreateDraftLease(app: ApplicationRow) {
    setActionError(null);
    setFeedback(null);
    try {
      const start = app.move_in_date?.slice(0, 10) || new Date().toISOString().slice(0, 10);
      const endYear = Number(start.slice(0, 4)) + 1;
      const end = `${endYear}${start.slice(4)}`;
      await apiFetch('/leases', {
        method: 'POST',
        body: JSON.stringify({
          unitId: app.unit_id,
          applicationId: app.id,
          tenantId: app.applicant_id,
          startDate: start,
          endDate: end,
          monthlyRent: 38000,
          depositAmount: 114000,
        }),
      });
      setFeedback('Draft lease created.');
      await queryClient.invalidateQueries({ queryKey: ['owner-leases'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to create draft lease');
    }
  }

  async function handleEsignAndActivate(leaseId: string) {
    setActionError(null);
    setFeedback(null);
    try {
      const envRes = await apiFetch<{ data: { envelopeId: string } }>(
        '/integrations/esign/envelope',
        {
          method: 'POST',
          body: JSON.stringify({
            leaseId,
            signerEmail: 'tenant@propertysphere.example',
            signerName: 'Tenant Signer',
          }),
        },
      );
      await apiFetch(`/lifecycle/leases/${leaseId}/activate`, {
        method: 'POST',
        body: JSON.stringify({ signatureEnvelopeId: envRes.data.envelopeId }),
      });
      setFeedback('Lease signed (sandbox) and activated with rent schedules!');
      await queryClient.invalidateQueries({ queryKey: ['owner-leases'] });
      await queryClient.invalidateQueries({ queryKey: ['owner-units'] });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to activate lease');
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
            Manage properties, units, listings, applications, and lease activations.
          </p>
        </div>

        {feedback ? (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {feedback}
          </div>
        ) : null}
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

        <div className="grid gap-6 lg:grid-cols-2">
          <form
            onSubmit={handleCreateUnit}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Add Unit</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <select
                required
                value={unitPropertyId}
                onChange={(e) => setUnitPropertyId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Property</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.city})
                  </option>
                ))}
              </select>
              <input
                required
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="Unit Number (e.g. B-204)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                value={unitBedrooms}
                onChange={(e) => setUnitBedrooms(e.target.value)}
                placeholder="Bedrooms"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="100"
                value={unitAreaSqft}
                onChange={(e) => setUnitAreaSqft(e.target.value)}
                placeholder="Area (sqft)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="1"
                value={unitBaseRent}
                onChange={(e) => setUnitBaseRent(e.target.value)}
                placeholder="Base Rent (INR)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
              />
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              Add Unit
            </button>
          </form>

          <form
            onSubmit={handlePublishListing}
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-lg font-semibold text-slate-900">Publish Listing</h2>
            <div className="mt-4 space-y-3">
              <select
                required
                value={listingUnitId}
                onChange={(e) => setListingUnitId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Unit</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.property_name} - {u.unit_number} ({u.status})
                  </option>
                ))}
              </select>
              <input
                required
                value={listingTitle}
                onChange={(e) => setListingTitle(e.target.value)}
                placeholder="Listing Title"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="1"
                required
                value={listingRent}
                onChange={(e) => setListingRent(e.target.value)}
                placeholder="Monthly Rent (INR)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
            >
              Publish Listing
            </button>
          </form>
        </div>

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
                        <div className="flex flex-wrap gap-2">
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
                          {app.status === 'APPROVED' ? (
                            <button
                              type="button"
                              onClick={() => void handleCreateDraftLease(app)}
                              className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-700"
                            >
                              Draft Lease
                            </button>
                          ) : null}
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
            <ShieldCheck className="h-4 w-4 text-brand-600" />
            Leases &amp; Sandbox E-Sign Activation
          </h2>
          {leases.length === 0 ? (
            <p className="mt-2 text-sm text-slate-600">No leases created yet.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {leases.map((lease) => (
                <div
                  key={lease.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {lease.property_name} &middot; Unit {lease.unit_number}
                    </p>
                    <p className="text-xs text-slate-600">
                      {lease.start_date?.slice(0, 10)} to {lease.end_date?.slice(0, 10)} &middot;
                      INR {Number(lease.monthly_rent).toLocaleString()}/mo
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={lease.status} />
                    {lease.status === 'DRAFT' || lease.status === 'PENDING_SIGNATURE' ? (
                      <button
                        type="button"
                        onClick={() => void handleEsignAndActivate(lease.id)}
                        className="rounded-md bg-brand-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-700"
                      >
                        E-Sign &amp; Activate
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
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
