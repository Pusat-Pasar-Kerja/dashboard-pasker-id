/** Every word somewhere in the name or the e-mail address, in any order. */
export function matches(user: { display_name: string; email: string }, words: string): boolean {
  const text = `${user.display_name} ${user.email}`.toLowerCase()
  return words
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word))
}
