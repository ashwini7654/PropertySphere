from datetime import date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    status: str
    service: str


class ReadyResponse(BaseModel):
    status: str
    mode: Literal["postgres", "synthetic"]


class ErrorDetail(BaseModel):
    code: str
    message: str
    request_id: str | None = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


class PropertyRecord(BaseModel):
    id: str
    name: str
    city: str
    state: str
    property_type: str
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    estimated_value: Decimal = Field(gt=0)


class UnitRecord(BaseModel):
    id: str
    property_id: str
    unit_number: str
    bedrooms: int = Field(ge=0)
    area_sqft: int = Field(gt=0)
    base_rent: Decimal = Field(ge=0)
    status: Literal["AVAILABLE", "RESERVED", "OCCUPIED", "MAINTENANCE"]


class ListingRecord(BaseModel):
    id: str
    unit_id: str
    property_id: str
    title: str
    city: str
    state: str
    property_type: str
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)
    bedrooms: int = Field(ge=0)
    area_sqft: int = Field(gt=0)
    monthly_rent: Decimal = Field(gt=0)
    status: Literal["DRAFT", "ACTIVE", "PAUSED", "ARCHIVED"]


class RentScheduleRecord(BaseModel):
    id: str
    property_id: str
    due_date: date
    amount_due: Decimal = Field(gt=0)
    amount_paid: Decimal = Field(ge=0)
    status: Literal["DUE", "PARTIAL", "PAID", "OVERDUE", "WAIVED"]


class MaintenanceRecord(BaseModel):
    id: str
    property_id: str
    estimated_cost: Decimal = Field(ge=0)
    actual_cost: Decimal | None = Field(default=None, ge=0)
    status: Literal["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED", "CANCELLED"]


class ArrearsAgingBuckets(BaseModel):
    days_0_30: Decimal
    days_31_60: Decimal
    days_61_plus: Decimal


class ArrearsSummary(BaseModel):
    total_overdue_rent: Decimal
    overdue_count: int
    as_of_date: date
    aging_buckets: ArrearsAgingBuckets


class ValuationEstimate(BaseModel):
    estimated_value: Decimal
    low_estimate: Decimal
    high_estimate: Decimal
    cap_rate: Decimal
    net_operating_income: Decimal
    assumptions: dict[str, str]


class PropertyAnalyticsResponse(BaseModel):
    property_id: str
    property_name: str
    city: str
    occupancy_rate_pct: Decimal
    occupied_units: int
    rentable_units: int
    annualized_gross_rent: Decimal
    annual_maintenance_spend: Decimal
    maintenance_cost_ratio_pct: Decimal
    gross_rental_yield_pct: Decimal
    net_rental_yield_pct: Decimal
    valuation: ValuationEstimate
    arrears: ArrearsSummary


class PortfolioAnalyticsResponse(BaseModel):
    total_properties: int
    total_units: int
    occupied_units: int
    rentable_units: int
    occupancy_rate_pct: Decimal
    annualized_gross_rent: Decimal
    annual_maintenance_spend: Decimal
    maintenance_cost_ratio_pct: Decimal
    gross_rental_yield_pct: Decimal
    net_rental_yield_pct: Decimal
    valuation: ValuationEstimate
    arrears: ArrearsSummary
    assumptions: dict[str, str]


class GeoPoint(BaseModel):
    latitude: float = Field(ge=-90.0, le=90.0)
    longitude: float = Field(ge=-180.0, le=180.0)


class DistanceRequest(BaseModel):
    origin: GeoPoint
    destination: GeoPoint


class DistanceResponse(BaseModel):
    distance_km: float
    formula: str


class GeoListingHit(BaseModel):
    listing_id: str
    property_id: str
    title: str
    city: str
    state: str
    property_type: str
    bedrooms: int
    area_sqft: int
    monthly_rent: Decimal
    status: str
    latitude: float
    longitude: float
    distance_km: float


class GeoSearchResponse(BaseModel):
    data: list[GeoListingHit]
    total: int
    page: int
    limit: int
    radius_km: float


class AreaAnalyticsItem(BaseModel):
    city: str
    listing_count: int
    average_rent: Decimal
    min_rent: Decimal
    max_rent: Decimal
    average_area_sqft: float
    occupancy_rate_pct: Decimal


class AreaAnalyticsResponse(BaseModel):
    areas: list[AreaAnalyticsItem]
