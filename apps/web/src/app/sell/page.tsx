'use client';

import { CheckCircle2, ImagePlus, Upload } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ListingVisual } from '@/components/ListingVisual';
import { StatusBadge } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { addSellerListing, PRESET_PROPERTY_IMAGES } from '@/lib/showcase';

export default function SellPropertyPage() {
  const { user } = useAuth();
  const [title, setTitle] = useState('');
  const [propertyName, setPropertyName] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [state, setState] = useState('KA');
  const [propertyType, setPropertyType] = useState('APARTMENT');
  const [intent, setIntent] = useState<'BUY' | 'RENT'>('BUY');
  const [price, setPrice] = useState('12500000');
  const [bedrooms, setBedrooms] = useState('3');
  const [bathrooms, setBathrooms] = useState('2.5');
  const [areaSqft, setAreaSqft] = useState('1650');
  const [imageUrl, setImageUrl] = useState(PRESET_PROPERTY_IMAGES[0]!.url);
  const [description, setDescription] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitted(false);

    if (!title.trim() || !propertyName.trim() || !city.trim()) {
      setError('Please enter a listing title, property name, and city.');
      return;
    }

    const newItem = {
      id: `seller-${Date.now()}`,
      unit_id: `unit-${Date.now()}`,
      title: title.trim(),
      property_name: propertyName.trim(),
      city: city.trim(),
      state: state.trim() || 'IN',
      property_type: propertyType,
      intent,
      monthly_rent: price || '0',
      deposit_amount: '100000',
      bedrooms: Number(bedrooms) || 1,
      bathrooms: bathrooms || '1.0',
      area_sqft: Number(areaSqft) || 1000,
      status: 'ACTIVE',
      image_url: imageUrl,
      description: description.trim(),
    };

    addSellerListing(newItem);

    // If signed in as an Owner/Admin with a live DB, persist property -> unit -> listing.
    if (user && (user.role === 'OWNER' || user.role === 'ADMIN')) {
      try {
        const propRes = await apiFetch<{ data: { id: string } }>('/properties', {
          method: 'POST',
          body: JSON.stringify({
            name: propertyName.trim(),
            addressLine1: `${propertyName.trim()}, ${city.trim()}`,
            city: city.trim(),
            state: state.trim() || 'KA',
            postalCode: '560001',
            propertyType,
            totalUnits: 1,
            description: description.trim() || undefined,
          }),
        });
        const unitRes = await apiFetch<{ data: { id: string } }>('/units', {
          method: 'POST',
          body: JSON.stringify({
            propertyId: propRes.data.id,
            unitNumber: '101',
            floor: 1,
            bedrooms: Number(bedrooms) || 1,
            bathrooms: Number(bathrooms) || 1,
            areaSqft: Number(areaSqft) || 1000,
            baseRent: Number(price) || 25000,
            securityDeposit: 100000,
            status: 'AVAILABLE',
          }),
        });
        await apiFetch('/listings', {
          method: 'POST',
          body: JSON.stringify({
            unitId: unitRes.data.id,
            title: title.trim(),
            description: description.trim() || undefined,
            monthlyRent: Number(price) || 25000,
            depositAmount: 100000,
            availableFrom: new Date().toISOString().slice(0, 10),
            status: 'ACTIVE',
          }),
        });
      } catch {
        // Showcase card is already saved locally even if DB is offline.
      }
    }

    setSubmitted(true);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">List &amp; Sell Your Property</h1>
        <p className="mt-1 text-sm text-slate-600">
          Add your property details and upload or choose a property image to publish your listing
          card into the PropertySphere showcase.
        </p>
      </div>

      {submitted ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Your property listing card has been published to the showcase!</span>
          </div>
          <Link href="/" className="font-semibold underline">
            View in Card Showcase &rarr;
          </Link>
        </div>
      ) : null}

      {error ? (
        <div className="mb-6">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="title" className="block text-xs font-medium text-slate-700">
                Listing Title
              </label>
              <input
                id="title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunlit 3BHK Garden Villa"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="propertyName" className="block text-xs font-medium text-slate-700">
                Building / Society Name
              </label>
              <input
                id="propertyName"
                required
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
                placeholder="e.g. Emerald Heights"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="city" className="block text-xs font-medium text-slate-700">
                City
              </label>
              <input
                id="city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="state" className="block text-xs font-medium text-slate-700">
                State
              </label>
              <input
                id="state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="intent" className="block text-xs font-medium text-slate-700">
                Listing For
              </label>
              <select
                id="intent"
                value={intent}
                onChange={(e) => setIntent(e.target.value as 'BUY' | 'RENT')}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              >
                <option value="BUY">For Sale (Sell)</option>
                <option value="RENT">For Rent</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div>
              <label htmlFor="propertyType" className="block text-xs font-medium text-slate-700">
                Property Type
              </label>
              <select
                id="propertyType"
                value={propertyType}
                onChange={(e) => setPropertyType(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              >
                <option value="APARTMENT">Apartment</option>
                <option value="CONDOMINIUM">Condominium</option>
                <option value="TOWNHOUSE">Townhouse</option>
                <option value="COMMERCIAL">Commercial</option>
              </select>
            </div>
            <div>
              <label htmlFor="price" className="block text-xs font-medium text-slate-700">
                {intent === 'BUY' ? 'Sale Price (INR)' : 'Monthly Rent (INR)'}
              </label>
              <input
                id="price"
                type="number"
                min="1"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="bedrooms" className="block text-xs font-medium text-slate-700">
                Bedrooms
              </label>
              <input
                id="bedrooms"
                type="number"
                min="0"
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
            <div>
              <label htmlFor="areaSqft" className="block text-xs font-medium text-slate-700">
                Area (sqft)
              </label>
              <input
                id="areaSqft"
                type="number"
                min="100"
                value={areaSqft}
                onChange={(e) => setAreaSqft(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <ImagePlus className="h-4 w-4 text-brand-600" />
              Property Image (used in Card Showcase)
            </label>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESET_PROPERTY_IMAGES.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setImageUrl(preset.url)}
                  className={`overflow-hidden rounded-lg border text-left transition-all ${
                    imageUrl === preset.url
                      ? 'border-brand-600 ring-2 ring-brand-500/40'
                      : 'border-slate-200'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preset.url} alt={preset.label} className="h-14 w-full object-cover" />
                  <p className="truncate bg-white px-1.5 py-1 text-[10px] font-medium text-slate-700">
                    {preset.label}
                  </p>
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="url"
                value={imageUrl.startsWith('data:') ? '' : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Or paste an image URL (https://...)"
                aria-label="Property Image URL"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-brand-500"
              />
              <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-3.5 w-3.5 text-brand-600" />
                <span>Upload Photo from Device</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label htmlFor="description" className="block text-xs font-medium text-slate-700">
              Property Description
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Highlight amenities, nearby transit, parking, or renovation details..."
              className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-brand-500"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-rose-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-700"
          >
            Publish Property Card
          </button>
        </form>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Live Showcase Card Preview
          </h2>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <ListingVisual
              city={`${city || 'City'}, ${state || 'IN'}`}
              imageUrl={imageUrl}
              title={title || 'Property Preview'}
              intent={intent}
            />
            <div className="p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-semibold text-slate-900">
                  {title || 'Sunlit 3BHK Garden Villa'}
                </h3>
                <StatusBadge status="ACTIVE" />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {propertyName || 'Emerald Heights'} &middot; {propertyType}
              </p>
              <div className="mt-4 flex items-baseline justify-between border-t border-slate-100 pt-3">
                <span className="text-base font-bold text-slate-900">
                  INR {Number(price || 0).toLocaleString()}
                  {intent === 'RENT' ? (
                    <span className="text-xs font-normal text-slate-500">/mo</span>
                  ) : null}
                </span>
                <span className="text-xs text-slate-600">
                  {bedrooms} BHK &middot; {areaSqft} sqft
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
