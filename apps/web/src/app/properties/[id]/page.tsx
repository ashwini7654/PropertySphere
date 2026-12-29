'use client';

import { useQuery } from '@tanstack/react-query';
import { Calendar, CheckCircle2, MapPin, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ListingVisual } from '@/components/ListingVisual';
import { LoadingState } from '@/components/LoadingState';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface ListingDetail {
  id: string;
  unit_id: string;
  title: string;
  description: string | null;
  monthly_rent: string;
  deposit_amount: string;
  available_from: string;
  status: string;
  unit_number: string;
  bedrooms: number;
  bathrooms: string;
  area_sqft: number;
  property_name: string;
  city: string;
  state: string;
  latitude?: string | null;
  longitude?: string | null;
}

export default function PropertyDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [inquiryMessage, setInquiryMessage] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [monthlyIncome, setMonthlyIncome] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['listing-detail', params.id],
    queryFn: () => apiFetch<{ data: ListingDetail }>(`/listings/${params.id}`),
  });

  function requireAuthOrRedirect(): boolean {
    if (!user) {
      router.push('/login');
      return false;
    }
    return true;
  }

  async function handleInquiry(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setActionError(null);
    if (!requireAuthOrRedirect()) return;
    try {
      await apiFetch('/inquiries', {
        method: 'POST',
        body: JSON.stringify({ listingId: params.id, message: inquiryMessage }),
      });
      setInquiryMessage('');
      setFeedback('Inquiry submitted to the property team.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit inquiry');
    }
  }

  async function handleVisit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setActionError(null);
    if (!requireAuthOrRedirect()) return;
    try {
      await apiFetch('/visits', {
        method: 'POST',
        body: JSON.stringify({
          listingId: params.id,
          scheduledAt: new Date(visitDate).toISOString(),
        }),
      });
      setVisitDate('');
      setFeedback('Site visit scheduled.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to schedule site visit');
    }
  }

  async function handleApplication(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setActionError(null);
    if (!requireAuthOrRedirect() || !data) return;
    try {
      await apiFetch('/applications', {
        method: 'POST',
        body: JSON.stringify({
          unitId: data.data.unit_id,
          listingId: params.id,
          monthlyIncome: Number(monthlyIncome),
          moveInDate,
        }),
      });
      setMonthlyIncome('');
      setMoveInDate('');
      setFeedback('Rental application submitted for owner review.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to submit application');
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <LoadingState label="Loading listing details..." />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <ErrorBanner message={error instanceof Error ? error.message : 'Listing not found'} />
      </div>
    );
  }

  const listing = data.data;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Link href="/properties" className="text-sm font-medium text-brand-600 hover:underline">
        &larr; Back to Properties
      </Link>

      <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <ListingVisual city={`${listing.city}, ${listing.state}`} />
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 sm:text-3xl">{listing.title}</h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
                <MapPin className="h-4 w-4 text-slate-400" />
                {listing.property_name} &middot; Unit {listing.unit_number} &middot; {listing.city},{' '}
                {listing.state}
              </p>
            </div>
            <StatusBadge status={listing.status} />
          </div>

          <div className="mt-6 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-4">
            <div>
              <p className="text-xs text-slate-500">Monthly Rent</p>
              <p className="text-lg font-bold text-slate-900">
                INR {Number(listing.monthly_rent).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Security Deposit</p>
              <p className="text-lg font-bold text-slate-900">
                INR {Number(listing.deposit_amount).toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Configuration</p>
              <p className="text-sm font-semibold text-slate-900">
                {listing.bedrooms} BHK &middot; {listing.bathrooms} Bath
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Area &amp; Availability</p>
              <p className="text-sm font-semibold text-slate-900">
                {listing.area_sqft} sqft &middot; {listing.available_from?.slice(0, 10)}
              </p>
            </div>
          </div>

          {listing.description ? (
            <p className="mt-6 text-sm leading-relaxed text-slate-700">{listing.description}</p>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div className="mt-6 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      ) : null}
      {actionError ? (
        <div className="mt-6">
          <ErrorBanner message={actionError} />
        </div>
      ) : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleInquiry}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <MessageSquare className="h-4 w-4 text-brand-600" />
            Send Inquiry
          </h2>
          <textarea
            required
            minLength={5}
            rows={3}
            value={inquiryMessage}
            onChange={(e) => setInquiryMessage(e.target.value)}
            placeholder="Ask about parking, lease terms, or move-in dates..."
            className="mt-3 w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-brand-500"
          />
          <button
            type="submit"
            className="mt-3 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Submit Inquiry
          </button>
        </form>

        <form
          onSubmit={handleVisit}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Calendar className="h-4 w-4 text-brand-600" />
            Schedule Site Visit
          </h2>
          <input
            type="datetime-local"
            required
            value={visitDate}
            onChange={(e) => setVisitDate(e.target.value)}
            className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
          <button
            type="submit"
            className="mt-3 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
          >
            Book Visit
          </button>
        </form>

        <form
          onSubmit={handleApplication}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="font-semibold text-slate-900">Apply for This Unit</h2>
          <input
            type="number"
            required
            min="0"
            value={monthlyIncome}
            onChange={(e) => setMonthlyIncome(e.target.value)}
            placeholder="Monthly Income (INR)"
            className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
          <input
            type="date"
            required
            value={moveInDate}
            onChange={(e) => setMoveInDate(e.target.value)}
            className="mt-2.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
          <button
            type="submit"
            className="mt-3 w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
          >
            Submit Application
          </button>
        </form>
      </div>
    </div>
  );
}
