export const MAX_RESULTS = 10;
const HEADING_WEIGHT = 5;
const PAGE_WEIGHT = 2;
const TEXT_WEIGHT = 1;

export function tokenize(text) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function weightOf(words, term) {
  return words.some((word) => word.startsWith(term)) ? 1 : 0;
}

function score(entry, terms) {
  const heading = tokenize(entry.heading);
  const page = tokenize(entry.page);
  const text = tokenize(entry.text);
  let total = 0;
  for (const term of terms) {
    const found =
      weightOf(heading, term) * HEADING_WEIGHT + weightOf(page, term) * PAGE_WEIGHT + weightOf(text, term) * TEXT_WEIGHT;
    if (found === 0) return 0;
    total += found;
  }
  return total;
}

export function rank(index, query) {
  const terms = tokenize(query);
  if (terms.length === 0) return [];
  return index
    .map((entry) => ({ entry, value: score(entry, terms) }))
    .filter((scored) => scored.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, MAX_RESULTS)
    .map((scored) => scored.entry);
}
