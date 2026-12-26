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
ASSET_TYPES = {
    ".js": {"application/javascript", "text/javascript"},
    ".css": {"text/css"},
}
ASSET = re.compile(r"/(?:school-home-assets|_next/static)/(?:[\w.-]+/)*[\w.-]+\.(?:js|css)")
# The school's esbuild output uses relative imports for shared JavaScript chunks.
IMPORT = re.compile(r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["'](\./[\w.-]+\.js)["']""")


class ResponsePolicyError(ValueError):
    """Keep the bounded response available for the offline scanner."""

    def __init__(self, data):
        super().__init__("Unexpected response policy")
        self.data = data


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


def check_headers(path, headers):
    """Check what visitors actually receive, without printing header values."""
    content_type = headers.get_content_type()
    if path not in PAGES:
        if content_type not in ASSET_TYPES[Path(path).suffix]:
            raise ValueError("Unexpected asset type")
        return
    if content_type != "text/html":
        raise ValueError("Expected HTML")
    if headers.get("X-Content-Type-Options", "").strip().lower() != "nosniff":
        raise ValueError("Missing content type protection")
    hsts = headers.get("Strict-Transport-Security", "").lower().split(";")
    if not any(re.fullmatch(r"max-age\s*=\s*[1-9][0-9]*", item.strip()) for item in hsts):
        raise ValueError("Missing HTTPS protection")
    directives = {}
    for directive in headers.get("Content-Security-Policy", "").split(";"):
        words = directive.split()
        if words:
            directives.setdefault(words[0].lower(), set(words[1:]))
    for name in ("frame-ancestors", "object-src"):
        if directives.get(name) != {"'none'"}:
            raise ValueError("Missing framing or object protection")
    # Expect the exact public script sources. More specific CSP directives
    # take precedence over script-src, so check those independently too.
    allowed = {"'self'", "https://challenges.cloudflare.com"}
    for name in ("script-src", "script-src-elem"):
        if name == "script-src-elem" and name not in directives:
            continue
        sources = directives.get(name, set())
        if not sources or (sources != {"'none'"} and not sources <= allowed):
            raise ValueError("Unexpected script policy")
    if directives.get("script-src-attr", {"'none'"}) != {"'none'"}:
        raise ValueError("Unexpected script attribute policy")


def download(path):
    if path not in PAGES and not ASSET.fullmatch(path):
        raise ValueError("Unexpected path")
    req = Request(ORIGIN + path, headers={"User-Agent": "NPS-Public-Monitor/1.0"})
    with build_opener(NoRedirects).open(req, timeout=15) as response:
        data = response.read(MAX_BYTES + 1)
        if response.status != 200 or not data.strip() or len(data) > MAX_BYTES:
            raise ValueError("Missing or oversized response")
        try:
            check_headers(path, response.headers)
        except ValueError as exc:
            raise ResponsePolicyError(data) from exc
        return data


def collect(folder, fetch=download):
    folder.mkdir()
    todo = list(PAGES)
    errors = 0
    for index, path in enumerate(todo):
        suffix = ".html" if path in PAGES else Path(path).suffix
        sample = folder / f"{index:03d}{suffix}"
        try:
            data = fetch(path)
            sample.write_bytes(data)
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
            if isinstance(exc, ResponsePolicyError):
                # Save for ClamAV, but do not follow references from this file.
                sample.write_bytes(exc.data)
            # Do not publish response bodies, discovered URLs, or query strings.
            print(f"Check failed for item {index:03d} ({type(exc).__name__})", file=sys.stderr)
            errors += 1
    print(f"Requested {len(PAGES)} pages and {len(todo)-len(PAGES)} assets. Errors: {errors}.")
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    collect(Path(sys.argv[1]))
