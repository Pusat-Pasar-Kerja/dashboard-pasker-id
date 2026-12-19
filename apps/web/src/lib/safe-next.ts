/**
 * Where to go after signing in, taken from the address ("?next="). Only a page of this
 * website counts: a link that leads to another website ("//", "/\" or a full address) could
 * be used to lure people there right after they typed their password.
 */
export function safeNext(value: string | null): string | null {
  if (!value || !/^\/(?![/\\])/.test(value)) return null
  // Control characters are dropped by browsers, which would turn "/\t/x" into "//x".
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(value)) return null
  return /^\/login(?:[/?#]|$)/.test(value) ? null : value
}
