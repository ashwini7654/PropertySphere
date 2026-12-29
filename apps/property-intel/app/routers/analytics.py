from datetime import date
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query

from app.config import settings
from app.repository import IntelRepository, PostgresIntelRepository, SyntheticIntelRepository
from app.schemas import (
    ArrearsSummary,
    PortfolioAnalyticsResponse,
    PropertyAnalyticsResponse,
)
from app.services.analytics import (
    build_portfolio_analytics,
    build_property_analytics,
    compute_arrears_aging,
)

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


def get_repository() -> IntelRepository:
    if settings.database_url:
        pg_repo = PostgresIntelRepository(settings.database_url)
        if pg_repo.is_postgres_ready():
            return pg_repo
    return SyntheticIntelRepository()


@router.get("/portfolio", response_model=PortfolioAnalyticsResponse)
def get_portfolio_analytics(
    exclude_maintenance: bool = Query(default=True),
    cap_rate: Decimal = Query(default=settings.default_cap_rate, gt=0, le=1),
    operating_expense_ratio: Decimal = Query(
        default=settings.default_operating_expense_ratio, ge=0, lt=1
    ),
    as_of_date: date = Query(default_factory=date.today),
    repo: IntelRepository = Depends(get_repository),
) -> PortfolioAnalyticsResponse:
    return build_portfolio_analytics(
        repo.get_properties(),
        repo.get_units(),
        repo.get_rent_schedules(),
        repo.get_maintenance_requests(),
        exclude_maintenance=exclude_maintenance,
        cap_rate=cap_rate,
        operating_expense_ratio=operating_expense_ratio,
        as_of_date=as_of_date,
    )


@router.get("/properties/{property_id}", response_model=PropertyAnalyticsResponse)
def get_property_analytics(
    property_id: str,
    exclude_maintenance: bool = Query(default=True),
    cap_rate: Decimal = Query(default=settings.default_cap_rate, gt=0, le=1),
    operating_expense_ratio: Decimal = Query(
        default=settings.default_operating_expense_ratio, ge=0, lt=1
    ),
    as_of_date: date = Query(default_factory=date.today),
    repo: IntelRepository = Depends(get_repository),
) -> PropertyAnalyticsResponse:
    prop = next((p for p in repo.get_properties() if p.id == property_id), None)
    if prop is None:
        raise HTTPException(status_code=404, detail="Property not found")

    units = [u for u in repo.get_units() if u.property_id == property_id]
    schedules = [s for s in repo.get_rent_schedules() if s.property_id == property_id]
    maintenance = [m for m in repo.get_maintenance_requests() if m.property_id == property_id]

    return build_property_analytics(
        prop,
        units,
        schedules,
        maintenance,
        exclude_maintenance=exclude_maintenance,
        cap_rate=cap_rate,
        operating_expense_ratio=operating_expense_ratio,
        as_of_date=as_of_date,
    )


@router.get("/arrears", response_model=ArrearsSummary)
def get_arrears_summary(
    as_of_date: date = Query(default_factory=date.today),
    repo: IntelRepository = Depends(get_repository),
) -> ArrearsSummary:
    return compute_arrears_aging(repo.get_rent_schedules(), as_of_date)
