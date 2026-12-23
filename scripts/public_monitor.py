"""Collect only public school HTML and static code for an offline antivirus scan."""
from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from urllib.parse import urljoin, urlsplit
from urllib.request import build_opener, HTTPRedirectHandler, Request

ORIGIN = "https://nepalpoliceschool.vercel.app"
PAGES = ("/", "/contact", "/forms", "/admissions/apply", "/events",
         "/articles", "/campus-life/gallery", "/notices", "/news", "/sign-in")
MAX_BYTES = 2 * 1024 * 1024
MAX_ASSETS = 48
ASSET = re.compile(r"/(?:school-home-assets|_next/static)/(?:[\w.-]+/)*[\w.-]+\.(?:js|css)")
# The school's esbuild output uses relative imports for shared JavaScript chunks.
IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["'](\./[\w.-]+\.js)["']""")


class NoRedirects(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("Unexpected redirect")


class Assets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.sources = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "script" and a.get("src"):
            self.sources.add(a["src"])
        if tag == "link" and a.get("href") and set((a.get("rel") or "").lower().split()) & {
            "stylesheet", "modulepreload"
        }:
            self.sources.add(a["href"])


def asset_path(page, source):
    target = urlsplit(urljoin(ORIGIN + page, source))
    if (target.scheme != "https" or target.netloc != urlsplit(ORIGIN).netloc
            or not ASSET.fullmatch(target.path) or ".." in target.path.split("/")
            or target.query or target.fragment):
        raise ValueError("Unexpected asset reference")
    return target.path


def download(path):
    if path not in PAGES and not ASSET.fullmatch(path):
        raise ValueError("Unexpected path")
    req = Request(ORIGIN + path, headers={"User-Agent": "NPS-Public-Monitor/1.0"})
    with build_opener(NoRedirects).open(req, timeout=15) as response:
        data = response.read(MAX_BYTES + 1)
        if response.status != 200 or not data.strip() or len(data) > MAX_BYTES:
            raise ValueError("Missing or oversized response")
        if path in PAGES and response.headers.get_content_type() != "text/html":
            raise ValueError("Expected HTML")
        return data


def collect(folder, fetch=download):
    folder.mkdir()
    todo = list(PAGES)
    errors = 0
    for index, path in enumerate(todo):
        try:
            data = fetch(path)
            suffix = ".html" if path in PAGES else Path(path).suffix
            (folder / f"{index:03d}{suffix}").write_bytes(data)
            source = data.decode("utf-8")
            refs = set()
            if path in PAGES:
                html = Assets()
                html.feed(source)
                html.close()
                refs = html.sources
                if "NPS Garuda" not in source or (path == "/" and not refs):
                    raise ValueError("Unexpected page")
            elif suffix == ".js":
                refs = set(IMPORT.findall(source))
            for ref in sorted(refs):
                asset = asset_path(path, ref)
                if asset not in todo:
                    if len(todo) >= len(PAGES) + MAX_ASSETS:
                        raise ValueError("Too many assets")
                    todo.append(asset)
        except (OSError, ValueError) as exc:
            # Do not publish response bodies, discovered URLs, or query strings.
            print(f"Check failed for item {index:03d} ({type(exc).__name__})", file=sys.stderr)
            errors += 1
    print(f"Requested {len(PAGES)} pages and {len(todo)-len(PAGES)} assets. Errors: {errors}.")
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    collect(Path(sys.argv[1]))
