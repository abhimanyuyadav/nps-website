const commandWords = new Set(["open", "edit", "change", "please", "the", "खोल्नुहोस्", "खोल", "सम्पादन"]);

function words(text: string) {
  return text
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean);
}

export function matchesEditorSearch(query: string, ...fields: string[]) {
  const terms = words(query).filter((word) => !commandWords.has(word));
  const searchable = words(fields.join(" ")).join(" ");
  return terms.length > 0 && terms.every((term) => searchable.includes(term));
}
