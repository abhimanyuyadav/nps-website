import tempfile
import unittest
from email.message import Message
from pathlib import Path
from unittest.mock import patch, MagicMock

from scripts import public_monitor as m


class PublicMonitorTests(unittest.TestCase):
    def page_headers(self):
        headers = Message()
        headers["Content-Type"] = "text/html; charset=utf-8"
        headers["X-Content-Type-Options"] = "nosniff"
        headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
        headers["Content-Security-Policy"] = (
            "frame-ancestors 'none'; object-src 'none'; script-src 'self' https://challenges.cloudflare.com"
        )
        return headers

    def test_public_headers_and_sign_in_chooser(self):
        headers = self.page_headers()
        m.check_headers("/", headers)
        headers.replace_header("Content-Security-Policy", "object-src 'none'; frame-ancestors 'none'; script-src 'none'")
        m.check_headers("/sign-in", headers)

    def test_header_regressions_fail_the_monitor(self):
        for field, value in (
            ("Content-Type", "text/plain"),
            ("Strict-Transport-Security", "max-age=0"),
            ("X-Content-Type-Options", ""),
            ("Content-Security-Policy", "object-src 'none'; script-src 'self'"),
            ("Content-Security-Policy", "frame-ancestors 'none'; object-src 'none'; script-src 'unsafe-inline'"),
            ("Content-Security-Policy", "frame-ancestors 'none'; object-src 'none'; script-src *; script-src 'self'"),
        ):
            headers = self.page_headers()
            headers.replace_header(field, value)
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                m.check_headers("/", headers)

    def test_reject_other_script_sources_and_overrides(self):
        for rule in ("script-src-elem https:", "script-src-attr 'unsafe-inline'",
                     "script-src-elem 'self' https://other.test", "script-src-elem 'UNSAFE-EVAL'"):
            headers = self.page_headers()
            headers.replace_header("Content-Security-Policy", headers["Content-Security-Policy"] + "; " + rule)
            with self.subTest(rule=rule), self.assertRaises(ValueError):
                m.check_headers("/", headers)

    def test_assets_must_be_javascript_or_css_as_requested(self):
        for suffix, content in (("css", "text/css"), ("js", "text/javascript"), ("js", "application/javascript")):
            path = "/school-home-assets/a." + suffix
            headers = self.page_headers()
            with self.assertRaises(ValueError):
                m.check_headers(path, headers)
            headers.replace_header("Content-Type", content + "; charset=utf-8")
            m.check_headers(path, headers)

    def test_keep_unexpected_response_for_antivirus_without_logging_it(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(m, "build_opener") as opener, \
                patch("sys.stderr") as err, patch("sys.stdout"):
            result = opener.return_value.open.return_value.__enter__.return_value
            result.status = 200
            result.read.return_value = b"private fixture text"
            result.headers = self.page_headers()
            del result.headers["Content-Security-Policy"]
            folder = Path(tmp) / "pages"
            with self.assertRaises(SystemExit):
                m.collect(folder)
            self.assertEqual((folder / "000.html").read_bytes(), b"private fixture text")
            self.assertNotIn("private fixture text", str(err.write.call_args_list))

    def test_deduplicates_shared_files_and_follows_only_local_chunks(self):
        def get(path):
            if path in m.PAGES:
                return b'NPS Garuda<script src="/school-home-assets/home.js"></script>'
            if path == "/school-home-assets/home.js":
                return b'import{a}from"./part.js";import("./part.js")'
            self.assertEqual(path, "/school-home-assets/part.js")
            return b'import "./home.js"'

        with tempfile.TemporaryDirectory() as tmp, patch("sys.stdout"):
            folder = Path(tmp) / "pages"
            m.collect(folder, get)
            self.assertEqual(len(list(folder.glob("*.js"))), 2)
            self.assertEqual(len(list(folder.glob("*.html"))), len(m.PAGES))

    def test_unapproved_destinations_are_never_fetched(self):
        for url in ("//other.test/app.js", "/api/anything", "/admin/data.js",
                    "/school-home-assets/file.js?token=private", "http://nepalpoliceschool.vercel.app/x.js"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                m.asset_path("/", url)
        with self.assertRaises(ValueError):
            m.NoRedirects().redirect_request()

    def test_partial_scan_fails_without_logging_response_details(self):
        def get(path):
            if path == "/contact":
                raise TimeoutError("private response details")
            return b'NPS Garuda<link rel="stylesheet" href="/school-home-assets/main.css">' if path in m.PAGES else b"body{}"

        with tempfile.TemporaryDirectory() as tmp, patch("sys.stderr") as err, patch("sys.stdout"):
            folder = Path(tmp) / "pages"
            with self.assertRaises(SystemExit):
                m.collect(folder, get)
            self.assertEqual(len(list(folder.glob("*.css"))), 1)
            self.assertNotIn("private response details", str(err.write.call_args_list))

    def test_empty_or_oversized_content_cannot_pass(self):
        for data in (b"", b"a" * (m.MAX_BYTES + 1)):
            with patch.object(m, "build_opener") as opener:
                response = MagicMock(status=200)
                response.read.return_value = data
                opener.return_value.open.return_value.__enter__.return_value = response
                with self.assertRaises(ValueError):
                    m.download("/")
