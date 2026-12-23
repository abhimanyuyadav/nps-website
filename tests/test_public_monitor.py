import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch, MagicMock

from scripts import public_monitor as m


class PublicMonitorTests(unittest.TestCase):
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
