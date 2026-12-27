// Keep every candidate, including duplicate operations and ambiguous entries.
// First-match indexing would conceal collisions between otherwise valid records.
export function groups<T>(items: T[], key: (item: T) => string) {
  const grouped = new Map<string, T[]>()
  for (const item of items) {
    const name = key(item)
    const existing = grouped.get(name)
    if (existing) existing.push(item)
    else grouped.set(name, [item])
  }
  return grouped
}
