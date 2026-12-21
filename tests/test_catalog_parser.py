from backend.services.catalog_sync import parse_remocn_index


def test_parse_remocn_index_table():
    sample = """## Typography

| Component | Looks like | Use for | Avoid for | Length | Vibe | Tier | Deps | Docs |
|---|---|---|---|---|---|---|---|---|
 | `soft-blur-in` | Per character blur reveal | Hero headline | A plain cut | 60f | premium | remocn | `@remocn/glide`, `@remocn/timeline` | [docs](https://remocn.dev/docs/typography/soft-blur-in.md) |
"""
    rows = parse_remocn_index(sample)
    assert len(rows) == 1
    row = rows[0]
    assert row["name"] == "soft-blur-in"
    assert row["length"] == "60f"
    assert row["docs_url"] == "https://remocn.dev/docs/typography/soft-blur-in.md"
    assert "@remocn/glide" in row["deps"]
