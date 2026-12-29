from decimal import Decimal
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    intel_port: int = 8000
    database_url: str | None = None
    cors_origins: list[str] = ["http://localhost:3000"]
    use_synthetic_fallback: bool = True
    default_cap_rate: Decimal = Decimal("0.055")
    default_operating_expense_ratio: Decimal = Decimal("0.20")


settings = Settings()
