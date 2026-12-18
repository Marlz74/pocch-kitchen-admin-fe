/** "Chicken, Jollof Rice +5 more": the first few names, then a count. */
export function nameList(names: string[], max = 2): string {
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')} +${names.length - max} more`
}

/** Case-insensitive "does this name contain the search text". */
export function matchesSearch(name: string, search: string): boolean {
  const needle = search.trim().toLowerCase()
  return needle === '' || name.toLowerCase().includes(needle)
}
