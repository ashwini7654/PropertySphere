from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
import math

from app.schemas import (
    AreaAnalyticsItem,
    GeoListingHit,
    ListingRecord,
    PropertyRecord,
    UnitRecord,
)
from app.services.analytics import compute_occupancy_rate

EARTH_RADIUS_KM = 6371.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance between two WGS84 coordinates in kilometers."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return round(EARTH_RADIUS_KM * c, 3)


def bounding_box(lat: float, lng: float, radius_km: float) -> tuple[float, float, float, float]:
    """Compute (min_lat, max_lat, min_lng, max_lng) pre-filter box for a radius."""
    lat_delta = math.degrees(radius_km / EARTH_RADIUS_KM)
    cos_lat = max(1e-6, math.cos(math.radians(lat)))
    lng_delta = math.degrees(radius_km / (EARTH_RADIUS_KM * cos_lat))
    return (
        max(-90.0, lat - lat_delta),
        min(90.0, lat + lat_delta),
        max(-180.0, lng - lng_delta),
        min(180.0, lng + lng_delta),
    )


def search_listings_within_radius(
    listings: list[ListingRecord],
    *,
    lat: float,
    lng: float,
    radius_km: float,
    city: str | None = None,
    property_type: str | None = None,
    min_rent: Decimal | None = None,
    max_rent: Decimal | None = None,
    bedrooms: int | None = None,
    status: str | None = "ACTIVE",
    sort_by: str = "distance",
    page: int = 1,
    limit: int = 20,
) -> tuple[list[GeoListingHit], int]:
    """Filter listings using a bounding-box pre-filter followed by exact Haversine distance."""
    min_lat, max_lat, min_lng, max_lng = bounding_box(lat, lng, radius_km)
    hits: list[GeoListingHit] = []

    for item in listings:
        if status and item.status != status:
            continue
        if city and item.city.lower() != city.lower():
            continue
        if property_type and item.property_type.lower() != property_type.lower():
            continue
        if min_rent is not None and item.monthly_rent < min_rent:
            continue
        if max_rent is not None and item.monthly_rent > max_rent:
            continue
        if bedrooms is not None and item.bedrooms != bedrooms:
            continue

        if not (min_lat <= item.latitude <= max_lat and min_lng <= item.longitude <= max_lng):
            continue

        dist_km = haversine_km(lat, lng, item.latitude, item.longitude)
        if dist_km <= radius_km:
            hits.append(
                GeoListingHit(
                    listing_id=item.id,
                    property_id=item.property_id,
                    title=item.title,
                    city=item.city,
                    state=item.state,
                    property_type=item.property_type,
                    bedrooms=item.bedrooms,
                    area_sqft=item.area_sqft,
                    monthly_rent=item.monthly_rent,
                    status=item.status,
                    latitude=item.latitude,
                    longitude=item.longitude,
                    distance_km=dist_km,
                )
            )

    if sort_by == "monthly_rent":
        hits.sort(key=lambda x: (x.monthly_rent, x.distance_km))
    else:
        hits.sort(key=lambda x: (x.distance_km, x.monthly_rent))

    total = len(hits)
    start = (page - 1) * limit
    return hits[start : start + limit], total


def compute_area_analytics(
    properties: list[PropertyRecord],
    units: list[UnitRecord],
    listings: list[ListingRecord],
) -> list[AreaAnalyticsItem]:
    """Summarize listing rents, areas, and occupancy rate grouped by city."""
    prop_by_id = {p.id: p for p in properties}
    units_by_city: dict[str, list[UnitRecord]] = defaultdict(list)
    for unit in units:
        prop = prop_by_id.get(unit.property_id)
        if prop:
            units_by_city[prop.city].append(unit)

    listings_by_city: dict[str, list[ListingRecord]] = defaultdict(list)
    for listing in listings:
        listings_by_city[listing.city].append(listing)

    cities = sorted(set(units_by_city.keys()) | set(listings_by_city.keys()))
    items: list[AreaAnalyticsItem] = []

    for city in cities:
        city_listings = listings_by_city.get(city, [])
        city_units = units_by_city.get(city, [])
        occ_pct, _, _ = compute_occupancy_rate(city_units, exclude_maintenance=True)

        if city_listings:
            rents = [l.monthly_rent for l in city_listings]
            avg_rent = (sum(rents) / Decimal(len(rents))).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            min_rent = min(rents)
            max_rent = max(rents)
            avg_sqft = round(sum(l.area_sqft for l in city_listings) / len(city_listings), 1)
        else:
            avg_rent = Decimal("0.00")
            min_rent = Decimal("0.00")
            max_rent = Decimal("0.00")
            avg_sqft = 0.0

        items.append(
            AreaAnalyticsItem(
                city=city,
                listing_count=len(city_listings),
                average_rent=avg_rent,
                min_rent=min_rent,
                max_rent=max_rent,
                average_area_sqft=avg_sqft,
                occupancy_rate_pct=occ_pct,
            )
        )

    return items
