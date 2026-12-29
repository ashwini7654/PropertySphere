from datetime import date
from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import create_app
from app.repository import SyntheticIntelRepository
from app.routers.analytics import get_repository
from app.services.geospatial import haversine_km


def test_health_and_ready() -> None:
    app = create_app()
    client = TestClient(app)

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "service": "propertysphere-intel"}
    assert "x-request-id" in health.headers

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json() == {"status": "ready", "mode": "synthetic"}

    metrics = client.get("/metrics")
    assert metrics.status_code == 200
    assert "propertysphere_intel_up 1" in metrics.text


def test_portfolio_and_property_analytics_accuracy() -> None:
    app = create_app()
    client = TestClient(app)

    res = client.get(
        "/api/v1/analytics/portfolio",
        params={"as_of_date": "2026-12-29", "exclude_maintenance": "true"},
    )
    assert res.status_code == 200
    body = res.json()

    # 2 occupied units out of 7 rentable units (1 unit in MAINTENANCE excluded) = 28.57%
    assert body["occupied_units"] == 2
    assert body["rentable_units"] == 7
    assert Decimal(body["occupancy_rate_pct"]) == Decimal("28.57")

    # Occupied monthly rents: 38,000 + 75,000 = 113,000 -> annualized = 1,356,000.00
    assert Decimal(body["annualized_gross_rent"]) == Decimal("1356000.00")
    # Maintenance spend: 1,500 + 18,000 + 1,100 = 20,600.00
    assert Decimal(body["annual_maintenance_spend"]) == Decimal("20600.00")
    assert Decimal(body["maintenance_cost_ratio_pct"]) == Decimal("1.52")
    # Arrears: 38,000 (24d -> 0-30) + 50,000 (45d -> 31-60) = 88,000.00
    assert Decimal(body["arrears"]["total_overdue_rent"]) == Decimal("88000.00")
    assert body["arrears"]["overdue_count"] == 2
    assert Decimal(body["arrears"]["aging_buckets"]["days_0_30"]) == Decimal("38000.00")
    assert Decimal(body["arrears"]["aging_buckets"]["days_31_60"]) == Decimal("50000.00")
    assert Decimal(body["arrears"]["aging_buckets"]["days_61_plus"]) == Decimal("0.00")
    assert Decimal(body["valuation"]["estimated_value"]) > Decimal("0")

    prop_res = client.get(
        "/api/v1/analytics/properties/20000000-0000-4000-8000-000000000001",
        params={"as_of_date": "2026-12-29"},
    )
    assert prop_res.status_code == 200
    assert prop_res.json()["property_name"] == "Emerald Heights"


def test_geospatial_distance_radius_and_areas() -> None:
    # Known Bengaluru -> Mumbai great-circle distance (~837.217 km)
    dist = haversine_km(12.971599, 77.594563, 18.943888, 72.823059)
    assert 835.0 <= dist <= 840.0

    app = create_app()
    client = TestClient(app)

    dist_res = client.post(
        "/api/v1/geo/distance",
        json={
            "origin": {"latitude": 12.971599, "longitude": 77.594563},
            "destination": {"latitude": 18.943888, "longitude": 72.823059},
        },
    )
    assert dist_res.status_code == 200
    assert 835.0 <= dist_res.json()["distance_km"] <= 840.0

    search_res = client.get(
        "/api/v1/geo/search",
        params={"lat": 12.971599, "lng": 77.594563, "radius_km": 15},
    )
    assert search_res.status_code == 200
    hits = search_res.json()["data"]
    assert len(hits) == 1
    assert hits[0]["city"] == "Bengaluru"

    areas_res = client.get("/api/v1/geo/areas")
    assert areas_res.status_code == 200
    cities = {a["city"] for a in areas_res.json()["areas"]}
    assert cities == {"Bengaluru", "Hyderabad", "Mumbai"}


def test_validation_errors_422() -> None:
    app = create_app()
    client = TestClient(app)

    neg_rent = client.get(
        "/api/v1/geo/search",
        params={"lat": 12.97, "lng": 77.59, "min_rent": -500},
    )
    assert neg_rent.status_code == 422

    bad_coords = client.get(
        "/api/v1/geo/search",
        params={"lat": 95.0, "lng": 77.59},
    )
    assert bad_coords.status_code == 422

    zero_cap = client.get(
        "/api/v1/analytics/portfolio",
        params={"cap_rate": 0},
    )
    assert zero_cap.status_code == 422


def test_empty_dataset_not_found_and_sanitized_errors() -> None:
    app = create_app()
    app.dependency_overrides[get_repository] = lambda: SyntheticIntelRepository(empty=True)
    client = TestClient(app, raise_server_exceptions=False)

    portfolio = client.get("/api/v1/analytics/portfolio")
    assert portfolio.status_code == 200
    assert portfolio.json()["total_properties"] == 0
    assert Decimal(portfolio.json()["occupancy_rate_pct"]) == Decimal("0.00")

    missing = client.get("/api/v1/analytics/properties/non-existent-id")
    assert missing.status_code == 404
    assert missing.json()["error"]["code"] == "NOT_FOUND"

    class BrokenRepo:
        def get_properties(self):
            raise RuntimeError("secret internal stack trace detail")

    app.dependency_overrides[get_repository] = lambda: BrokenRepo()
    err_res = client.get("/api/v1/analytics/portfolio")
    assert err_res.status_code == 500
    assert err_res.json()["error"]["code"] == "INTERNAL_ERROR"
    assert "secret internal" not in err_res.text
