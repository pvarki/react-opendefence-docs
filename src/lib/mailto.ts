/**
 * A mailto: URL that opens the visitor's mail app with the subject and body
 * filled in. Line breaks are sent as CRLF, as RFC 6068 asks.
 */
export function mailtoUrl(to: string, subject: string, body: string): string {
  const enc = (v: string) => encodeURIComponent(v.replace(/\r?\n/g, "\r\n"));
  return `mailto:${to}?subject=${enc(subject)}&body=${enc(body)}`;
}
