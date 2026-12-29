import { withTimeoutAndRetry } from './resilience.js';

export interface GeocodeResult {
  adapterMode: 'sandbox';
  address: string;
  latitude: number;
  longitude: number;
  staticPreviewUrl: string;
}

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  bengaluru: { lat: 12.971599, lng: 77.594563 },
  mumbai: { lat: 18.943888, lng: 72.823059 },
  hyderabad: { lat: 17.432523, lng: 78.407015 },
};

export async function geocodeSandbox(address: string): Promise<GeocodeResult> {
  return withTimeoutAndRetry('mapsAdapter.geocode', async () => {
    const lower = address.toLowerCase();
    const matched = Object.entries(CITY_COORDS).find(([city]) => lower.includes(city));
    const coords = matched ? matched[1] : { lat: 12.971599, lng: 77.594563 };
    return {
      adapterMode: 'sandbox',
      address,
      latitude: coords.lat,
      longitude: coords.lng,
      staticPreviewUrl: `/sandbox-maps/preview?lat=${coords.lat}&lng=${coords.lng}`,
    };
  });
}
