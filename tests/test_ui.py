"""Browser regressions. Skipped unless Playwright is installed."""
import functools
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright
except ImportError:
    sync_playwright = None

DOCS = Path(__file__).resolve().parents[1] / "docs"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@unittest.skipIf(sync_playwright is None, "Playwright is not installed")
class Interface(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        handler = functools.partial(Quiet, directory=str(DOCS))
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_port}/index.html"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def open(self, query=""):
        page = self.browser.new_page(viewport={"width": 1400, "height": 900})
        self.addCleanup(page.close)
        self.errors = []
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.goto(self.url + query)
        page.wait_for_selector("#left-text .verse")
        return page

    def test_failed_chapter_load_hides_the_previous_chapter(self):
        page = self.open()
        page.route("**/data/c*.js", lambda route: route.abort())
        page.locator("#rankings .row", has_text="Psalms 104").click()
        page.wait_for_selector("text=Could not load")
        for selector in ("#passages", "#links", "#summary", ".tabs"):
            self.assertFalse(page.is_visible(selector), selector)

    def test_controls_are_hidden_while_the_first_chapter_loads(self):
        page = self.browser.new_page()
        self.addCleanup(page.close)
        held = []
        page.route("**/data/c*.js", lambda route: held.append(route))
        page.goto(self.url + "?chapter=Psalms+104", wait_until="commit")
        page.wait_for_selector("text=Loading chapter")
        self.assertFalse(page.is_visible(".tabs"))
        held[0].continue_()
        page.wait_for_selector("#left-text .verse")

    def test_settings_keep_the_chapter_and_highlights(self):
        page = self.open("?chapter=Psalms+104")
        page.click("#terms button >> nth=0")
        for action in (lambda: page.click("#tfidf"),
                       lambda: page.select_option("#mode", "full"),
                       lambda: page.click("#linked"),
                       lambda: page.fill("#search", "psalms")):
            action()
            time.sleep(0.5)
            self.assertEqual(page.inner_text("#chapter-title"), "Psalms 104")
            self.assertGreater(page.locator("mark").count(), 0)
        self.assertEqual(self.errors, [])

    def test_parasha_name_with_straight_apostrophe(self):
        page = self.open("?parasha=va%27era")
        self.assertIn("parasha=14", page.url)


if __name__ == "__main__":
    unittest.main()
