from datetime import date, timedelta
from decimal import Decimal
from typing import Protocol

from app.schemas import (
    ListingRecord,
    MaintenanceRecord,
    PropertyRecord,
    RentScheduleRecord,
    UnitRecord,
)


class IntelRepository(Protocol):
    def is_postgres_ready(self) -> bool: ...
    def get_properties(self) -> list[PropertyRecord]: ...
    def get_units(self) -> list[UnitRecord]: ...
    def get_listings(self) -> list[ListingRecord]: ...
    def get_rent_schedules(self) -> list[RentScheduleRecord]: ...
    def get_maintenance_requests(self) -> list[MaintenanceRecord]: ...


class SyntheticIntelRepository:
    """In-memory synthetic dataset matching Phase 1 seed topology for offline & test runs."""

    def __init__(self, empty: bool = False) -> None:
        if empty:
            self._properties: list[PropertyRecord] = []
            self._units: list[UnitRecord] = []
            self._listings: list[ListingRecord] = []
            self._schedules: list[RentScheduleRecord] = []
            self._maintenance: list[MaintenanceRecord] = []
            return

        self._properties = [
            PropertyRecord(
                id="20000000-0000-4000-8000-000000000001",
                name="Emerald Heights",
                city="Bengaluru",
                state="KA",
                property_type="APARTMENT",
                latitude=12.971599,
                longitude=77.594563,
                estimated_value=Decimal("24000000.00"),
            ),
            PropertyRecord(
                id="20000000-0000-4000-8000-000000000002",
                name="Harborview Suites",
                city="Mumbai",
                state="MH",
                property_type="CONDOMINIUM",
                latitude=18.943888,
                longitude=72.823059,
                estimated_value=Decimal("36000000.00"),
            ),
            PropertyRecord(
                id="20000000-0000-4000-8000-000000000003",
                name="Deccan Courtyard",
                city="Hyderabad",
                state="TS",
                property_type="TOWNHOUSE",
                latitude=17.432523,
                longitude=78.407015,
                estimated_value=Decimal("22000000.00"),
            ),
        ]

        self._units = [
            UnitRecord(
                id="30000000-0000-4000-8000-000000000001",
                property_id="20000000-0000-4000-8000-000000000001",
                unit_number="A-101",
                bedrooms=2,
                area_sqft=1150,
                base_rent=Decimal("38000.00"),
                status="OCCUPIED",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000002",
                property_id="20000000-0000-4000-8000-000000000001",
                unit_number="A-102",
                bedrooms=1,
                area_sqft=720,
                base_rent=Decimal("26000.00"),
                status="AVAILABLE",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000003",
                property_id="20000000-0000-4000-8000-000000000001",
                unit_number="A-201",
                bedrooms=3,
                area_sqft=1520,
                base_rent=Decimal("48000.00"),
                status="RESERVED",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000004",
                property_id="20000000-0000-4000-8000-000000000001",
                unit_number="A-202",
                bedrooms=2,
                area_sqft=1180,
                base_rent=Decimal("39500.00"),
                status="MAINTENANCE",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000005",
                property_id="20000000-0000-4000-8000-000000000002",
                unit_number="H-501",
                bedrooms=2,
                area_sqft=1300,
                base_rent=Decimal("75000.00"),
                status="OCCUPIED",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000006",
                property_id="20000000-0000-4000-8000-000000000002",
                unit_number="H-502",
                bedrooms=3,
                area_sqft=1750,
                base_rent=Decimal("98000.00"),
                status="AVAILABLE",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000007",
                property_id="20000000-0000-4000-8000-000000000003",
                unit_number="D-01",
                bedrooms=3,
                area_sqft=1900,
                base_rent=Decimal("55000.00"),
                status="AVAILABLE",
            ),
            UnitRecord(
                id="30000000-0000-4000-8000-000000000008",
                property_id="20000000-0000-4000-8000-000000000003",
                unit_number="D-02",
                bedrooms=2,
                area_sqft=1400,
                base_rent=Decimal("42000.00"),
                status="AVAILABLE",
            ),
        ]

        self._listings = [
            ListingRecord(
                id="40000000-0000-4000-8000-000000000001",
                unit_id="30000000-0000-4000-8000-000000000002",
                property_id="20000000-0000-4000-8000-000000000001",
                title="Bright 1BHK at Emerald Heights",
                city="Bengaluru",
                state="KA",
                property_type="APARTMENT",
                latitude=12.971599,
                longitude=77.594563,
                bedrooms=1,
                area_sqft=720,
                monthly_rent=Decimal("26000.00"),
                status="ACTIVE",
            ),
            ListingRecord(
                id="40000000-0000-4000-8000-000000000004",
                unit_id="30000000-0000-4000-8000-000000000006",
                property_id="20000000-0000-4000-8000-000000000002",
                title="Sea-Facing 3BHK at Harborview",
                city="Mumbai",
                state="MH",
                property_type="CONDOMINIUM",
                latitude=18.943888,
                longitude=72.823059,
                bedrooms=3,
                area_sqft=1750,
                monthly_rent=Decimal("98000.00"),
                status="ACTIVE",
            ),
            ListingRecord(
                id="40000000-0000-4000-8000-000000000005",
                unit_id="30000000-0000-4000-8000-000000000007",
                property_id="20000000-0000-4000-8000-000000000003",
                title="Garden Townhouse D-01",
                city="Hyderabad",
                state="TS",
                property_type="TOWNHOUSE",
                latitude=17.432523,
                longitude=78.407015,
                bedrooms=3,
                area_sqft=1900,
                monthly_rent=Decimal("55000.00"),
                status="ACTIVE",
            ),
        ]

        today = date(2026, 12, 29)
        self._schedules = [
            RentScheduleRecord(
                id="62000000-0000-4000-8000-000000000001",
                property_id="20000000-0000-4000-8000-000000000001",
                due_date=today - timedelta(days=54),
                amount_due=Decimal("38000.00"),
                amount_paid=Decimal("38000.00"),
                status="PAID",
            ),
            RentScheduleRecord(
                id="62000000-0000-4000-8000-000000000002",
                property_id="20000000-0000-4000-8000-000000000001",
                due_date=today - timedelta(days=24),
                amount_due=Decimal("38000.00"),
                amount_paid=Decimal("0.00"),
                status="OVERDUE",
            ),
            RentScheduleRecord(
                id="62000000-0000-4000-8000-000000000003",
                property_id="20000000-0000-4000-8000-000000000002",
                due_date=today - timedelta(days=45),
                amount_due=Decimal("75000.00"),
                amount_paid=Decimal("25000.00"),
                status="OVERDUE",
            ),
        ]

        self._maintenance = [
            MaintenanceRecord(
                id="70000000-0000-4000-8000-000000000001",
                property_id="20000000-0000-4000-8000-000000000001",
                estimated_cost=Decimal("1500.00"),
                actual_cost=None,
                status="IN_PROGRESS",
            ),
            MaintenanceRecord(
                id="70000000-0000-4000-8000-000000000002",
                property_id="20000000-0000-4000-8000-000000000001",
                estimated_cost=Decimal("18000.00"),
                actual_cost=None,
                status="ASSIGNED",
            ),
            MaintenanceRecord(
                id="70000000-0000-4000-8000-000000000003",
                property_id="20000000-0000-4000-8000-000000000002",
                estimated_cost=Decimal("1200.00"),
                actual_cost=Decimal("1100.00"),
                status="RESOLVED",
            ),
        ]

    def is_postgres_ready(self) -> bool:
        return False

    def get_properties(self) -> list[PropertyRecord]:
        return list(self._properties)

    def get_units(self) -> list[UnitRecord]:
        return list(self._units)

    def get_listings(self) -> list[ListingRecord]:
        return list(self._listings)

    def get_rent_schedules(self) -> list[RentScheduleRecord]:
        return list(self._schedules)

    def get_maintenance_requests(self) -> list[MaintenanceRecord]:
        return list(self._maintenance)
