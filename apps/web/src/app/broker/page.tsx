'use client';

import type { PaginatedResponse } from '@propertysphere/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { RoleGuard } from '@/components/RoleGuard';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';

interface ListingRow {
  id: string;
  title: string;
  monthly_rent: string;
  status: string;
  city: string;
}

interface InquiryRow {
  id: string;
  listing_title: string;
  message: string;
  status: string;
}

interface VisitRow {
  id: string;
  listing_title: string;
  scheduled_at: string;
  status: string;
}

export default function BrokerPortalPage() {
  const queryClient = useQueryClient();

  const listingsQuery = useQuery({
    queryKey: ['broker-listings'],
    queryFn: () => apiFetch<PaginatedResponse<ListingRow>>('/listings?limit=25'),
  });
  const inquiriesQuery = useQuery({
    queryKey: ['broker-inquiries'],
    queryFn: () => apiFetch<PaginatedResponse<InquiryRow>>('/inquiries?limit=25'),
  });
  const visitsQuery = useQuery({
    queryKey: ['broker-visits'],
    queryFn: () => apiFetch<PaginatedResponse<VisitRow>>('/visits?limit=25'),
  });

  async function updateInquiryStatus(id: string, status: 'RESPONDED' | 'CLOSED') {
    await apiFetch(`/inquiries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await queryClient.invalidateQueries({ queryKey: ['broker-inquiries'] });
  }

  return (
    <RoleGuard allowedRoles={['BROKER', 'OWNER', 'ADMIN']}>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Broker CRM</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track active listings, respond to prospective tenant inquiries, and manage site visits.
          </p>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Inquiries Pipeline</h2>
          {inquiriesQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading inquiries..." />
            </div>
          ) : (inquiriesQuery.data?.data ?? []).length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No inquiries yet"
                description="Incoming inquiries for your listings will appear here."
              />
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {inquiriesQuery.data!.data.map((inq) => (
                <div
                  key={inq.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 p-4"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{inq.listing_title}</p>
                    <p className="mt-1 text-xs text-slate-600">{inq.message}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={inq.status} />
                    <button
                      type="button"
                      onClick={() => void updateInquiryStatus(inq.id, 'RESPONDED')}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Mark Responded
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Site Visit Schedule</h2>
          {visitsQuery.isLoading ? (
            <div className="mt-4">
              <LoadingState label="Loading site visits..." />
            </div>
          ) : (visitsQuery.data?.data ?? []).length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No scheduled visits"
                description="Booked site visits will appear in this schedule."
              />
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Listing</th>
                    <th className="py-2 pr-4">Scheduled At</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visitsQuery.data!.data.map((visit) => (
                    <tr key={visit.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {visit.listing_title}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        {new Date(visit.scheduled_at).toLocaleString()}
                      </td>
                      <td className="py-3">
                        <StatusBadge status={visit.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Listings Overview</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {(listingsQuery.data?.data ?? []).map((item) => (
              <div key={item.id} className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <StatusBadge status={item.status} />
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {item.city} &middot; INR {Number(item.monthly_rent).toLocaleString()}/mo
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </RoleGuard>
  );
}
