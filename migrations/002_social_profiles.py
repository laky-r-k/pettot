"""Add social profile columns and create separate social post tables.

Run from the repository root before deploying the social API:
    python migrations/002_social_profiles.py
"""
from sqlalchemy import inspect, text

from app.core.database import engine
from app.models.db import Base  # noqa: F401 - imports/registers all models


NEW_COLUMNS = {
    "users": {"bio": "VARCHAR", "avatar_path": "VARCHAR", "avatar_content_type": "VARCHAR"},
    "pets": {"bio": "VARCHAR", "profile_photo_path": "VARCHAR", "profile_photo_content_type": "VARCHAR"},
}


def migrate():
    # Create missing tables on fresh installations. create_all leaves existing
    # tables alone, so the additive column migration below handles upgrades.
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        for table, columns in NEW_COLUMNS.items():
            existing = {column["name"] for column in inspect(connection).get_columns(table)}
            for column, sql_type in columns.items():
                if column not in existing:
                    connection.execute(text(f'ALTER TABLE "{table}" ADD COLUMN "{column}" {sql_type}'))
    print("Social profile schema is ready.")


if __name__ == "__main__":
    migrate()
