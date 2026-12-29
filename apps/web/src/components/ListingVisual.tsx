interface ListingVisualProps {
  city?: string;
  imageUrl?: string | null;
  title?: string;
  intent?: 'BUY' | 'RENT';
}

export function ListingVisual({ city, imageUrl, title, intent }: ListingVisualProps) {
  return (
    <div className="relative flex h-44 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-brand-50 via-slate-100 to-brand-100">
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageUrl}
          alt={title || city || 'Property image'}
          className="h-full w-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 240 120"
          className="h-28 w-52 text-brand-600/80"
          fill="none"
          aria-hidden="true"
        >
          <rect x="24" y="34" width="62" height="72" rx="4" fill="currentColor" fillOpacity="0.14" />
          <rect x="94" y="18" width="70" height="88" rx="4" fill="currentColor" fillOpacity="0.22" />
          <rect x="172" y="44" width="44" height="62" rx="4" fill="currentColor" fillOpacity="0.14" />
          <rect x="108" y="34" width="12" height="12" rx="2" fill="#ffffff" />
          <rect x="128" y="34" width="12" height="12" rx="2" fill="#ffffff" />
          <rect x="108" y="54" width="12" height="12" rx="2" fill="#ffffff" />
          <rect x="128" y="54" width="12" height="12" rx="2" fill="#ffffff" />
          <rect x="38" y="50" width="10" height="10" rx="2" fill="#ffffff" />
          <rect x="56" y="50" width="10" height="10" rx="2" fill="#ffffff" />
        </svg>
      )}

      {intent ? (
        <span
          className={`absolute left-3 top-2.5 rounded-md px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white shadow-sm ${
            intent === 'BUY' ? 'bg-rose-600' : 'bg-brand-600'
          }`}
        >
          {intent === 'BUY' ? 'For Sale' : 'For Rent'}
        </span>
      ) : null}

      {city ? (
        <span className="absolute bottom-2.5 left-3 rounded-md bg-white/90 px-2.5 py-0.5 text-xs font-medium text-slate-800 shadow-sm">
          {city}
        </span>
      ) : null}
    </div>
  );
}
