import json

from backend.services.downloader import (
    build_douyin_info,
    detect_platform,
    douyin_play_candidates,
    extract_urls,
    normalize_douyin_url,
    parse_douyin_share_html,
)


def test_extracts_share_text_and_deduplicates():
    text = """
    7.89 复制打开抖音，看看【某作者的作品】 https://v.douyin.com/AbC123x/ 复制此链接！
    再看一次 https://v.douyin.com/AbC123x/
    其他 https://www.bilibili.com/video/BV1xx411c7mD?p=1，。
    """
    urls = extract_urls(text)
    assert urls == [
        "https://v.douyin.com/AbC123x/",
        "https://www.bilibili.com/video/BV1xx411c7mD?p=1",
    ]


def test_extracts_bare_douyin_and_platforms():
    urls = extract_urls("看看这个 v.douyin.com/Def456/ 还有 www.douyin.com/video/123456")
    assert urls[0] == "https://v.douyin.com/Def456"
    assert urls[1] == "https://www.douyin.com/video/123456"
    assert detect_platform(urls[0]) == "douyin"
    assert detect_platform("https://www.bilibili.com/video/BV1") == "bilibili"
    assert detect_platform("https://youtu.be/abc") == "youtube"
    assert detect_platform("https://example.com/a.mp4") == "generic"


def test_normalizes_douyin_modal_id_links():
    raw = "https://www.douyin.com/user/self?modal_id=7719001023179672883&showTab=record"
    assert normalize_douyin_url(raw) == "https://www.douyin.com/video/7719001023179672883"
    assert extract_urls(raw) == ["https://www.douyin.com/video/7719001023179672883"]
    assert normalize_douyin_url("https://v.douyin.com/krExuF8AIJc/") == "https://v.douyin.com/krExuF8AIJc/"


def test_parses_douyin_share_router_data_and_builds_candidates():
    item = {
        "aweme_id": "7720254214261793609",
        "desc": "测试视频描述",
        "create_time": 1797511760,
        "author": {"nickname": "测试作者", "unique_id": "author_id"},
        "statistics": {"digg_count": 10, "comment_count": 2, "share_count": 1, "play_count": 100},
        "text_extra": [{"hashtag_name": "测试"}],
        "video": {
            "duration": 89769,
            "width": 1920,
            "height": 1080,
            "play_addr": {
                "url_list": [
                    "https://aweme.snssdk.com/aweme/v1/playwm/?video_id=abc&ratio=720p&line=0"
                ]
            },
        },
    }
    payload = {
        "loaderData": {
            "video_(id)/page": {
                "videoInfoRes": {"status_code": 0, "item_list": [item]}
            }
        }
    }
    html = f"<html><script>window._ROUTER_DATA = {json.dumps(payload, ensure_ascii=False)}</script></html>"
    parsed_item, video = parse_douyin_share_html(html, expected_id="7720254214261793609")
    assert parsed_item["aweme_id"] == "7720254214261793609"
    candidates = douyin_play_candidates(video)
    assert candidates[0].startswith("https://aweme.snssdk.com/aweme/v1/play/?")
    assert "ratio=1080p" in candidates[0]
    assert "/playwm/" in candidates[-1]
    info = build_douyin_info(parsed_item, video, "https://v.douyin.com/test/")
    assert info["id"] == "7720254214261793609"
    assert info["duration"] == 89.769
    assert info["uploader"] == "测试作者"
    assert info["like_count"] == 10
    assert info["tags"] == ["测试"]
    assert info["extractor_key"] == "Douyin"
