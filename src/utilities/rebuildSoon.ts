import { unstable_cache } from 'next/cache'
import { NotFoundError } from './notFoundError'

const RETRY_SECONDS = 60

const readShortWindow = unstable_cache(async () => null, ['rebuild-soon'], {
  revalidate: RETRY_SECONDS,
})

/**
 * Call when a render falls back after a failed read. Next gives a render the shortest window it
 * read, so this keeps the fallback from being cached for the route's full day.
 */
export async function rebuildSoon(error: unknown): Promise<void> {
  if (error instanceof NotFoundError) return

  try {
    await readShortWindow()
  } catch {
    // Outside a Next render (a `payload run` script) there is no cache, and no window to shorten.
  }
}
