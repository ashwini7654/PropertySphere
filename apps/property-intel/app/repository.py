from datetime import date, timedelta
from decimal import Decimal
from typing import Protocol
import psycopg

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


class PostgresIntelRepository:
    """Read-only PostgreSQL query adapter for PropertySphere Property Intelligence."""

    def __init__(self, database_url: str) -> None:
        self._database_url = database_url

    def is_postgres_ready(self) -> bool:
        try:
            with psycopg.connect(self._database_url, connect_timeout=2) as conn:
                with conn.cursor() as cur:
                    cur.execute("SELECT 1")
                    return cur.fetchone() is not None
        except Exception:
            return False

    def get_properties(self) -> list[PropertyRecord]:
        sql = """
            SELECT p.id::text, p.name, p.city, p.state, p.property_type,
                   COALESCE(p.latitude, 12.971599)::float8,
                   COALESCE(p.longitude, 77.594563)::float8,
                   GREATEST(COALESCE(SUM(u.base_rent), 0) * 12 / 0.055, 10000000.00)::numeric(14,2)
            FROM properties p
            LEFT JOIN units u ON u.property_id = p.id
            GROUP BY p.id
            ORDER BY p.created_at DESC
        """
        with psycopg.connect(self._database_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(sql)
                return [
                    PropertyRecord(
                        id=row[0],
                        name=row[1],
                        city=row[2],
                        state=row[3],
                        property_type=row[4],
                        latitude=float(row[5]),
                        longitude=float(row[6]),
                        estimated_value=Decimal(str(row[7])),
                    )
                    for row in cur.fetchall()
                ]

    def get_units(self) -> list[UnitRecord]:
        sql = """
            SELECT id::text, property_id::text, unit_number, bedrooms, area_sqft, base_rent, status::text
            FROM units
        """
        with psycopg.connect(self._database_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(sql)
                return [
                    UnitRecord(
                        id=row[0],
                        property_id=row[1],
                        unit_number=row[2],
                        bedrooms=int(row[3]),
                        area_sqft=int(row[4]),
                        base_rent=Decimal(str(row[5])),
                        status=row[6],
                    )
                    for row in cur.fetchall()
                ]

    def get_listings(self) -> list[ListingRecord]:
        sql = """
            SELECT l.id::text, l.unit_id::text, u.property_id::text, l.title,
                   p.city, p.state, p.property_type,
                   COALESCE(p.latitude, 12.971599)::float8,
                   COALESCE(p.longitude, 77.594563)::float8,
                   u.bedrooms, u.area_sqft, l.monthly_rent, l.status::text
            FROM listings l
            JOIN units u ON u.id = l.unit_id
            JOIN properties p ON p.id = u.property_id
        """
        with psycopg.connect(self._database_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(sql)
                return [
                    ListingRecord(
                        id=row[0],
                        unit_id=row[1],
                        property_id=row[2],
                        title=row[3],
                        city=row[4],
                        state=row[5],
                        property_type=row[6],
                        latitude=float(row[7]),
                        longitude=float(row[8]),
                        bedrooms=int(row[9]),
                        area_sqft=int(row[10]),
                        monthly_rent=Decimal(str(row[11])),
                        status=row[12],
                    )
                    for row in cur.fetchall()
                ]

    def get_rent_schedules(self) -> list[RentScheduleRecord]:
        sql = """
            SELECT rs.id::text, u.property_id::text, rs.due_date,
                   rs.amount_due, rs.amount_paid, rs.status::text
            FROM rent_schedules rs
            JOIN leases le ON le.id = rs.lease_id
            JOIN units u ON u.id = le.unit_id
        """
        with psycopg.connect(self._database_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(sql)
                return [
                    RentScheduleRecord(
                        id=row[0],
                        property_id=row[1],
                        due_date=row[2],
                        amount_due=Decimal(str(row[3])),
                        amount_paid=Decimal(str(row[4])),
                        status=row[5],
                    )
                    for row in cur.fetchall()
                ]

    def get_maintenance_requests(self) -> list[MaintenanceRecord]:
        sql = """
            SELECT mr.id::text, u.property_id::text,
                   COALESCE(mr.estimated_cost, 0)::numeric(12,2),
                   mr.actual_cost,
                   mr.status::text
            FROM maintenance_requests mr
            JOIN units u ON u.id = mr.unit_id
        """
        with psycopg.connect(self._database_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute(sql)
                return [
                    MaintenanceRecord(
                        id=row[0],
                        property_id=row[1],
                        estimated_cost=Decimal(str(row[2])),
                        actual_cost=Decimal(str(row[3])) if row[3] is not None else None,
                        status=row[4],
                    )
                    for row in cur.fetchall()
                ]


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
