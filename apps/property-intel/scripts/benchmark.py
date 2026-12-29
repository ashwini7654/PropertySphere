from datetime import date
from decimal import Decimal
import statistics
import time

from app.schemas import ListingRecord, PropertyRecord, RentScheduleRecord, UnitRecord
from app.services.analytics import build_portfolio_analytics
from app.services.geospatial import search_listings_within_radius


def generate_synthetic_data(count: int = 1000) -> tuple[list[PropertyRecord], list[UnitRecord], list[ListingRecord]]:
    properties: list[PropertyRecord] = []
    units: list[UnitRecord] = []
    listings: list[ListingRecord] = []

    for i in range(count):
        lat = 12.90 + (i % 50) * 0.005
        lng = 77.50 + (i // 50) * 0.005
        prop_id = f"prop-{i:04d}"
        unit_id = f"unit-{i:04d}"
        status = "OCCUPIED" if i % 3 == 0 else "AVAILABLE"

        properties.append(
            PropertyRecord(
                id=prop_id,
                name=f"Property {i}",
                city="Bengaluru",
                state="KA",
                property_type="APARTMENT",
                latitude=lat,
                longitude=lng,
                estimated_value=Decimal("10000000.00"),
            )
        )
        units.append(
            UnitRecord(
                id=unit_id,
                property_id=prop_id,
                unit_number="101",
                bedrooms=(i % 3) + 1,
                area_sqft=900 + (i % 5) * 150,
                base_rent=Decimal(str(25000 + (i % 10) * 3000)),
                status=status,
            )
        )
        listings.append(
            ListingRecord(
                id=f"list-{i:04d}",
                unit_id=unit_id,
                property_id=prop_id,
                title=f"Listing {i}",
                city="Bengaluru",
                state="KA",
                property_type="APARTMENT",
                latitude=lat,
                longitude=lng,
                bedrooms=(i % 3) + 1,
                area_sqft=900 + (i % 5) * 150,
                monthly_rent=Decimal(str(25000 + (i % 10) * 3000)),
                status="ACTIVE",
            )
        )
    return properties, units, listings


def run_benchmark() -> None:
    properties, units, listings = generate_synthetic_data(1000)
    schedules: list[RentScheduleRecord] = []

    geo_times_ms: list[float] = []
    for _ in range(25):
        t0 = time.perf_counter()
        hits, total = search_listings_within_radius(
            listings,
            lat=12.971599,
            lng=77.594563,
            radius_km=10.0,
            sort_by="distance",
            page=1,
            limit=20,
        )
        geo_times_ms.append((time.perf_counter() - t0) * 1000.0)
        assert total >= len(hits)

    analytics_times_ms: list[float] = []
    for _ in range(25):
        t0 = time.perf_counter()
        result = build_portfolio_analytics(
            properties,
            units,
            schedules,
            [],
            exclude_maintenance=True,
            cap_rate=Decimal("0.055"),
            operating_expense_ratio=Decimal("0.20"),
            as_of_date=date(2026, 12, 29),
        )
        analytics_times_ms.append((time.perf_counter() - t0) * 1000.0)
        assert result.total_properties == 1000

    geo_p50 = round(statistics.median(geo_times_ms), 3)
    geo_p95 = round(sorted(geo_times_ms)[int(0.95 * len(geo_times_ms)) - 1], 3)
    ana_p50 = round(statistics.median(analytics_times_ms), 3)
    ana_p95 = round(sorted(analytics_times_ms)[int(0.95 * len(analytics_times_ms)) - 1], 3)

    print(f"Geospatial search (1000 listings): p50={geo_p50} ms, p95={geo_p95} ms")
    print(f"Portfolio analytics (1000 properties): p50={ana_p50} ms, p95={ana_p95} ms")


if __name__ == "__main__":
    run_benchmark()
