from datetime import date
from decimal import Decimal, ROUND_HALF_UP

from app.schemas import (
    ArrearsAgingBuckets,
    ArrearsSummary,
    MaintenanceRecord,
    PortfolioAnalyticsResponse,
    PropertyAnalyticsResponse,
    PropertyRecord,
    RentScheduleRecord,
    UnitRecord,
    ValuationEstimate,
)

HUNDRED = Decimal("100")
TWELVE = Decimal("12")
ZERO = Decimal("0.00")


def _q2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_occupancy_rate(
    units: list[UnitRecord],
    exclude_maintenance: bool = True,
) -> tuple[Decimal, int, int]:
    """Compute occupancy rate = occupied_units / rentable_units * 100."""
    rentable = [
        u for u in units if not (exclude_maintenance and u.status == "MAINTENANCE")
    ]
    occupied = sum(1 for u in rentable if u.status == "OCCUPIED")
    rentable_count = len(rentable)
    if rentable_count == 0:
        return ZERO, 0, 0
    pct = _q2((Decimal(occupied) / Decimal(rentable_count)) * HUNDRED)
    return pct, occupied, rentable_count


def compute_arrears_aging(
    schedules: list[RentScheduleRecord],
    as_of_date: date,
) -> ArrearsSummary:
    """Aggregate overdue rent and bucket balances by days past due (0-30, 31-60, 61+)."""
    bucket_0_30 = ZERO
    bucket_31_60 = ZERO
    bucket_61_plus = ZERO
    overdue_count = 0

    for item in schedules:
        outstanding = max(Decimal("0"), item.amount_due - item.amount_paid)
        if outstanding <= 0:
            continue
        is_overdue = item.status == "OVERDUE" or (
            item.status in {"DUE", "PARTIAL"} and item.due_date < as_of_date
        )
        if not is_overdue:
            continue

        overdue_count += 1
        days_past_due = max(0, (as_of_date - item.due_date).days)
        if days_past_due <= 30:
            bucket_0_30 += outstanding
        elif days_past_due <= 60:
            bucket_31_60 += outstanding
        else:
            bucket_61_plus += outstanding

    total_overdue = _q2(bucket_0_30 + bucket_31_60 + bucket_61_plus)
    return ArrearsSummary(
        total_overdue_rent=total_overdue,
        overdue_count=overdue_count,
        as_of_date=as_of_date,
        aging_buckets=ArrearsAgingBuckets(
            days_0_30=_q2(bucket_0_30),
            days_31_60=_q2(bucket_31_60),
            days_61_plus=_q2(bucket_61_plus),
        ),
    )


def compute_maintenance_spend(records: list[MaintenanceRecord]) -> Decimal:
    total = ZERO
    for rec in records:
        if rec.status == "CANCELLED":
            continue
        total += rec.actual_cost if rec.actual_cost is not None else rec.estimated_cost
    return _q2(total)


def compute_maintenance_cost_ratio(maintenance_spend: Decimal, annualized_rent: Decimal) -> Decimal:
    if annualized_rent <= 0:
        return ZERO
    return _q2((maintenance_spend / annualized_rent) * HUNDRED)


def compute_yields_and_noi(
    annualized_gross_rent: Decimal,
    maintenance_spend: Decimal,
    estimated_property_value: Decimal,
    operating_expense_ratio: Decimal,
) -> tuple[Decimal, Decimal, Decimal]:
    """Return (gross_yield_pct, net_yield_pct, net_operating_income)."""
    operating_expenses = _q2(annualized_gross_rent * operating_expense_ratio) + maintenance_spend
    noi = _q2(max(Decimal("0"), annualized_gross_rent - operating_expenses))
    if estimated_property_value <= 0:
        return ZERO, ZERO, noi
    gross_yield = _q2((annualized_gross_rent / estimated_property_value) * HUNDRED)
    net_yield = _q2((noi / estimated_property_value) * HUNDRED)
    return gross_yield, net_yield, noi


def compute_valuation_indicator(
    noi: Decimal,
    cap_rate: Decimal,
    operating_expense_ratio: Decimal,
) -> ValuationEstimate:
    """Income-capitalization valuation indicator: Estimated Value = NOI / cap_rate."""
    estimated = _q2(noi / cap_rate) if cap_rate > 0 else ZERO
    low = _q2(estimated * Decimal("0.90"))
    high = _q2(estimated * Decimal("1.10"))
    return ValuationEstimate(
        estimated_value=estimated,
        low_estimate=low,
        high_estimate=high,
        cap_rate=cap_rate,
        net_operating_income=noi,
        assumptions={
            "method": "Income Capitalization (NOI / cap_rate)",
            "cap_rate": f"{(cap_rate * HUNDRED).quantize(Decimal('0.01'))}%",
            "operating_expense_ratio": f"{(operating_expense_ratio * HUNDRED).quantize(Decimal('0.01'))}%",
            "sensitivity_band": "+/- 10% around point estimate",
        },
    )


def build_property_analytics(
    prop: PropertyRecord,
    units: list[UnitRecord],
    schedules: list[RentScheduleRecord],
    maintenance: list[MaintenanceRecord],
    *,
    exclude_maintenance: bool,
    cap_rate: Decimal,
    operating_expense_ratio: Decimal,
    as_of_date: date,
) -> PropertyAnalyticsResponse:
    occ_pct, occupied, rentable = compute_occupancy_rate(units, exclude_maintenance)
    annualized_rent = _q2(sum((u.base_rent for u in units if u.status == "OCCUPIED"), ZERO) * TWELVE)
    maint_spend = compute_maintenance_spend(maintenance)
    maint_ratio = compute_maintenance_cost_ratio(maint_spend, annualized_rent)
    gross_yield, net_yield, noi = compute_yields_and_noi(
        annualized_rent,
        maint_spend,
        prop.estimated_value,
        operating_expense_ratio,
    )
    valuation = compute_valuation_indicator(noi, cap_rate, operating_expense_ratio)
    arrears = compute_arrears_aging(schedules, as_of_date)

    return PropertyAnalyticsResponse(
        property_id=prop.id,
        property_name=prop.name,
        city=prop.city,
        occupancy_rate_pct=occ_pct,
        occupied_units=occupied,
        rentable_units=rentable,
        annualized_gross_rent=annualized_rent,
        annual_maintenance_spend=maint_spend,
        maintenance_cost_ratio_pct=maint_ratio,
        gross_rental_yield_pct=gross_yield,
        net_rental_yield_pct=net_yield,
        valuation=valuation,
        arrears=arrears,
    )


def build_portfolio_analytics(
    properties: list[PropertyRecord],
    units: list[UnitRecord],
    schedules: list[RentScheduleRecord],
    maintenance: list[MaintenanceRecord],
    *,
    exclude_maintenance: bool,
    cap_rate: Decimal,
    operating_expense_ratio: Decimal,
    as_of_date: date,
) -> PortfolioAnalyticsResponse:
    occ_pct, occupied, rentable = compute_occupancy_rate(units, exclude_maintenance)
    annualized_rent = _q2(sum((u.base_rent for u in units if u.status == "OCCUPIED"), ZERO) * TWELVE)
    total_value = sum((p.estimated_value for p in properties), ZERO)
    maint_spend = compute_maintenance_spend(maintenance)
    maint_ratio = compute_maintenance_cost_ratio(maint_spend, annualized_rent)
    gross_yield, net_yield, noi = compute_yields_and_noi(
        annualized_rent,
        maint_spend,
        total_value,
        operating_expense_ratio,
    )
    valuation = compute_valuation_indicator(noi, cap_rate, operating_expense_ratio)
    arrears = compute_arrears_aging(schedules, as_of_date)

    return PortfolioAnalyticsResponse(
        total_properties=len(properties),
        total_units=len(units),
        occupied_units=occupied,
        rentable_units=rentable,
        occupancy_rate_pct=occ_pct,
        annualized_gross_rent=annualized_rent,
        annual_maintenance_spend=maint_spend,
        maintenance_cost_ratio_pct=maint_ratio,
        gross_rental_yield_pct=gross_yield,
        net_rental_yield_pct=net_yield,
        valuation=valuation,
        arrears=arrears,
        assumptions={
            "exclude_maintenance_units_from_rentable": str(exclude_maintenance).lower(),
            "cap_rate": f"{(cap_rate * HUNDRED).quantize(Decimal('0.01'))}%",
            "operating_expense_ratio": f"{(operating_expense_ratio * HUNDRED).quantize(Decimal('0.01'))}%",
        },
    )
