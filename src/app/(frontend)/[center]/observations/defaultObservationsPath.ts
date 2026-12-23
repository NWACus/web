import { nacCenterId } from '@/services/nac/centerSlug'

/**
 * Default `/[center]/observations` to pre-checking "Only <CENTER> observations".
 * Visitors can still uncheck it to view all observations in the map area.
 *
 * Existing valid hash routes, including bare `#/view/observations` links (e.g. from AFP
 * `obs_view_url` or hazard discussions) and detail deep links (`#/view/observations/<id>`), are
 * intentionally left untouched so `<WidgetRouterHandler>` does not fight visitors who uncheck the
 * center filter back to `#/view/observations`.
 *
 * The CMS `ObservationsWidget` block (`src/blocks/ObservationsWidget/Component.tsx`) is also
 * intentionally unaffected because editors configure its filters per block.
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
