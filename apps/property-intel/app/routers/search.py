from decimal import Decimal
from typing import Literal
from fastapi import APIRouter, Depends, Query

from app.repository import IntelRepository
from app.routers.analytics import get_repository
from app.schemas import (
    AreaAnalyticsResponse,
    DistanceRequest,
    DistanceResponse,
    GeoSearchResponse,
)
from app.services.geospatial import (
    compute_area_analytics,
    haversine_km,
    search_listings_within_radius,
)

router = APIRouter(prefix="/api/v1/geo", tags=["geospatial"])


@router.get("/search", response_model=GeoSearchResponse)
def geo_search(
    lat: float = Query(ge=-90.0, le=90.0),
    lng: float = Query(ge=-180.0, le=180.0),
    radius_km: float = Query(default=10.0, gt=0, le=500.0),
    city: str | None = Query(default=None),
    property_type: str | None = Query(default=None),
    min_rent: Decimal | None = Query(default=None, ge=0),
    max_rent: Decimal | None = Query(default=None, gt=0),
    bedrooms: int | None = Query(default=None, ge=0),
    status: str | None = Query(default="ACTIVE"),
    sort_by: Literal["distance", "monthly_rent"] = Query(default="distance"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    repo: IntelRepository = Depends(get_repository),
) -> GeoSearchResponse:
    hits, total = search_listings_within_radius(
        repo.get_listings(),
        lat=lat,
        lng=lng,
        radius_km=radius_km,
        city=city,
        property_type=property_type,
        min_rent=min_rent,
        max_rent=max_rent,
        bedrooms=bedrooms,
        status=status,
        sort_by=sort_by,
        page=page,
        limit=limit,
    )
    return GeoSearchResponse(
        data=hits,
        total=total,
        page=page,
        limit=limit,
        radius_km=radius_km,
    )


@router.post("/distance", response_model=DistanceResponse)
def calculate_distance(payload: DistanceRequest) -> DistanceResponse:
    distance_km = haversine_km(
        payload.origin.latitude,
        payload.origin.longitude,
        payload.destination.latitude,
        payload.destination.longitude,
    )
    return DistanceResponse(
        distance_km=distance_km,
        formula="Haversine great-circle approximation (R = 6371.0 km)",
    )


@router.get("/areas", response_model=AreaAnalyticsResponse)
def get_area_analytics(repo: IntelRepository = Depends(get_repository)) -> AreaAnalyticsResponse:
    areas = compute_area_analytics(
        repo.get_properties(),
        repo.get_units(),
        repo.get_listings(),
    )
    return AreaAnalyticsResponse(areas=areas)
