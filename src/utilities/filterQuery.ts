/** A filter query with the empty values left out and the keys sorted, so equal filters compare equal. */
export const toFilterQuery = (filters: Record<string, string | null | undefined>) => {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(filters)) {
    if (value) query.set(key, value)
  }
  query.sort()
  return query.toString()
}
