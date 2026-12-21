from backend.services.downloader import detect_platform, extract_urls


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
