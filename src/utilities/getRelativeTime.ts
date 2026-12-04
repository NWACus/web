/** `now` is a parameter so a client component can pass `useNow()` and not read the clock in render. */
export const getRelativeTime = (dateString: string, now: number): string => {
  const date = new Date(dateString)
  const diffInDays = Math.floor((now - date.getTime()) / (1000 * 60 * 60 * 24))

  if (diffInDays === 0) return 'today'
  if (diffInDays === 1) return 'yesterday'
  if (diffInDays < 7) return `${diffInDays} days ago`
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`
  if (diffInDays < 365) return `${Math.floor(diffInDays / 30)} months ago`
  return `${Math.floor(diffInDays / 365)} years ago`
}
