// Keep automatic destinations aligned with api/school_navigation.py.
const pagePath = /^\/(?:[\p{L}\p{M}\w-]+(?:\/[\p{L}\p{M}\w-]+)*)?(?:#[\p{L}\p{M}\w-]+)?$/u;
const reserved =
  /^\/(?:admin|api|sign-in|login|forgot-password|student|newsletter|_next|admissions\/submitted|events\/cancel)(?:[/#]|$)/i;
const studentHelp = new Set(["/student/login", "/student/register", "/student/account"]);

export function isAssistantDestination(path: unknown): path is string {
  return typeof path === "string" && pagePath.test(path) && (studentHelp.has(path) || !reserved.test(path));
}

// Citations can also refer to public search results and filtered lists.
const filters = new Map([
  ["/search", ["q"]],
  ["/notices", ["q"]],
  ["/downloads", ["category"]],
  ["/admissions/faq", ["q", "category"]],
  ["/articles", ["after"]],
]);

export function isAssistantCitation(path: unknown): path is string {
  if (typeof path !== "string" || path.length > 500) return false;
  if (isAssistantDestination(path)) return true;
  const match = /^(\/[\w/-]+)\?([^#]+)(#[\w-]+)?$/.exec(path);
  if (!match || /[\s\\\p{Cc}]/u.test(path)) return false;
  const allowed = filters.get(match[1]);
  return (
    !!allowed &&
    match[2].split("&").every((pair) => {
      const equals = pair.indexOf("=");
      return equals > 0 && allowed.includes(pair.slice(0, equals));
    })
  );
}

export function assistantSources(value: unknown): Array<{ title: string; href: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((source) =>
    typeof source?.title === "string" && isAssistantCitation(source.href)
      ? [{ title: source.title, href: source.href }]
      : [],
  );
}
