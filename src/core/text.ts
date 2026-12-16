/** Searches are compared by meaning, so case and punctuation don't make two prompts different. */
export const normalizeQuery = (text: string): string =>
  text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Keeps the first occurrence of each value, in order. */
export const unique = <T>(items: Iterable<T>): T[] => [...new Set(items)];
