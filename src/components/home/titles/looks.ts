/** The space under a section that stands right above a title banner. */
export const ABOVE_TITLE = "mb-6 md:mb-8";

/**
 * A title in three parts: before, in and after the words that take the accent
 * colour. The words are chosen per title and language (`home.titles.accent`);
 * if they are not in the title, nothing is coloured.
 */
export function splitAccent(
  title: string,
  accent: string,
): [string, string, string] {
  const at = accent ? title.indexOf(accent) : -1;
  if (at < 0) return [title, "", ""];
  return [title.slice(0, at), accent, title.slice(at + accent.length)];
}
