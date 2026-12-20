import { nacCenterId } from '@/services/nac/centerSlug'

/**
 * Default `/[center]/observations` to pre-checking "Only <CENTER> observations".
 * Visitors can still uncheck it to view all observations in the map area, and deep links
 * with an existing valid hash route (e.g. `#/view/observations/<id>`) are preserved untouched.
 */
export const DEFAULT_OBSERVATIONS_TO_CENTER = true

/**
 * Initial hash path passed to `<WidgetRouterHandler>` on `/[center]/observations`.
 * Uses the NAC observations widget's JSON-serialized query format (`center="NWAC"`).
 */
export function defaultObservationsPath(
  centerSlug: string,
  scopeToCenter: boolean = DEFAULT_OBSERVATIONS_TO_CENTER,
): string {
  if (!scopeToCenter) return '/view/observations'

  const params = new URLSearchParams()
  params.set('center', JSON.stringify(nacCenterId(centerSlug)))
  return `/view/observations?${params.toString()}`
}
