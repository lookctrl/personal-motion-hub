"""Fixtures for exercising the archived Studio implementation in isolation."""
import pytest


@pytest.fixture
def legacy_writer(monkeypatch):
    """Allow legacy regression tests to generate pre-migration input via the old API."""
    from backend.app import app, legacy_read_only
    monkeypatch.setitem(app.dependency_overrides, legacy_read_only, lambda: None)
