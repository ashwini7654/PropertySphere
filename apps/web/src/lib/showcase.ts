export interface ShowcaseProperty {
  id: string;
  unit_id: string;
  title: string;
  property_name: string;
  city: string;
  state: string;
  property_type: string;
  intent: 'BUY' | 'RENT';
  monthly_rent: string;
  deposit_amount: string;
  bedrooms: number;
  bathrooms: string;
  area_sqft: number;
  status: string;
  image_url?: string;
  description?: string;
}

const STORAGE_KEY = 'propertysphere_seller_listings_v1';

export const PRESET_PROPERTY_IMAGES = [
  {
    label: 'Modern Glass Apartment',
    url: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Luxury Villa & Garden',
    url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Bright Urban Living Room',
    url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=900&q=80',
  },
  {
    label: 'Contemporary Townhouse',
    url: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=900&q=80',
  },
];

export const DEFAULT_SHOWCASE_PROPERTIES: ShowcaseProperty[] = [
  {
    id: '40000000-0000-4000-8000-000000000001',
    unit_id: '30000000-0000-4000-8000-000000000002',
    title: 'Bright 1BHK at Emerald Heights',
    property_name: 'Emerald Heights',
    city: 'Bengaluru',
    state: 'KA',
    property_type: 'APARTMENT',
    intent: 'RENT',
    monthly_rent: '26000',
    deposit_amount: '100000',
    bedrooms: 1,
    bathrooms: '1.0',
    area_sqft: 720,
    status: 'ACTIVE',
    image_url: PRESET_PROPERTY_IMAGES[0]!.url,
    description: 'East-facing apartment with modular kitchen, balcony, and covered parking.',
  },
  {
    id: '40000000-0000-4000-8000-000000000004',
    unit_id: '30000000-0000-4000-8000-000000000006',
    title: 'Sea-Facing 3BHK at Harborview',
    property_name: 'Harborview Suites',
    city: 'Mumbai',
    state: 'MH',
    property_type: 'CONDOMINIUM',
    intent: 'BUY',
    monthly_rent: '32500000',
    deposit_amount: '500000',
    bedrooms: 3,
    bathrooms: '3.0',
    area_sqft: 1750,
    status: 'ACTIVE',
    image_url: PRESET_PROPERTY_IMAGES[1]!.url,
    description: 'Panoramic sea-view residence on Marine Drive with 24/7 concierge access.',
  },
  {
    id: '40000000-0000-4000-8000-000000000005',
    unit_id: '30000000-0000-4000-8000-000000000007',
    title: 'Garden Townhouse D-01',
    property_name: 'Deccan Courtyard',
    city: 'Hyderabad',
    state: 'TS',
    property_type: 'TOWNHOUSE',
    intent: 'RENT',
    monthly_rent: '55000',
    deposit_amount: '220000',
    bedrooms: 3,
    bathrooms: '3.0',
    area_sqft: 1900,
    status: 'ACTIVE',
    image_url: PRESET_PROPERTY_IMAGES[3]!.url,
    description: 'Quiet gated courtyard townhouse with private patio and two-car garage.',
  },
  {
    id: '40000000-0000-4000-8000-000000000009',
    unit_id: '30000000-0000-4000-8000-000000000009',
    title: 'Skyline 2BHK Corner Residence',
    property_name: 'Indiranagar Terraces',
    city: 'Bengaluru',
    state: 'KA',
    property_type: 'APARTMENT',
    intent: 'BUY',
    monthly_rent: '14800000',
    deposit_amount: '250000',
    bedrooms: 2,
    bathrooms: '2.0',
    area_sqft: 1240,
    status: 'ACTIVE',
    image_url: PRESET_PROPERTY_IMAGES[2]!.url,
    description: 'Sunlit corner residence steps from metro connectivity and parks.',
  },
];

export function getShowcaseListings(): ShowcaseProperty[] {
  if (typeof window === 'undefined') {
    return DEFAULT_SHOWCASE_PROPERTIES;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SHOWCASE_PROPERTIES;
    const custom = JSON.parse(raw) as ShowcaseProperty[];
    return [...custom, ...DEFAULT_SHOWCASE_PROPERTIES];
  } catch {
    return DEFAULT_SHOWCASE_PROPERTIES;
  }
}

export function addSellerListing(item: ShowcaseProperty): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as ShowcaseProperty[]) : [];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([item, ...existing]));
  } catch {
    // ignore storage errors
  }
}
