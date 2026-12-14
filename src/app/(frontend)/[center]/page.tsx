import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { RenderBlocks } from '@/blocks/RenderBlocks'
import HighlightedContent from '@/collections/HomePages/components/HighlightedContent'
import QuickLinkButton from '@/components/QuickLinkButton'
import { HomeDangerMap } from '@/components/dangerMap/HomeDangerMap'
import { HomeWarnings } from '@/components/warnings/HomeWarnings'
import { centerStaticParams } from '@/utilities/centerRoutePage'
import { getCachedHomePage } from '@/utilities/getCachedHomePage'
import { rebuildSoon } from '@/utilities/rebuildSoon'
import { isValidTenantSlug } from '@/utilities/tenancy/avalancheCenters'
import { draftMode } from 'next/headers'
import { notFound } from 'next/navigation'

export const dynamic = 'force-static'
export const revalidate = 86400 // 24 hours. Next.js requires a static literal here
export const dynamicParams = true

export const generateStaticParams = centerStaticParams

type Args = {
  params: Promise<PathArgs>
}

type PathArgs = {
  center: string
}

export default async function Page({ params }: Args) {
  const payload = await getPayload({ config: configPromise })
  const { isEnabled: draft } = await draftMode()
  const { center } = await params

  if (!isValidTenantSlug(center)) {
    notFound()
  }
  // The miss is never cached, so the next regeneration retries the database and this repairs itself.
  const homePage = await getCachedHomePage(center, draft)().catch(async (err) => {
    payload.logger.error({ err }, `Rendering home page for ${center} without CMS content`)
    await rebuildSoon(err)
    return undefined
  })

  const { quickLinks, highlightedContent, layout } = homePage ?? {}

  return (
    <>
      <HomeWarnings centerSlug={center} />
      <div className="py-4 md:py-6 flex flex-col gap-8 md:gap-14">
        <div className="container flex flex-col md:flex-row gap-4 md:gap-8">
          <div className="w-full md:flex-1 md:min-w-0">
            <HomeDangerMap centerSlug={center} />
          </div>
          {quickLinks && quickLinks.length > 0 && (
            // Capped so a long label wraps instead of squeezing the danger map; looser at tablet
            // width, where the row is too narrow for common labels to fit within 40%.
            <div className="flex flex-col gap-4 md:shrink-0 md:max-w-[50%] lg:max-w-[40%]">
              <div className="prose md:prose-md dark:prose-invert">
                <h2>Quick Links</h2>
              </div>
              <div className="flex flex-row flex-wrap justify-center md:flex-col gap-2">
                {quickLinks.map((quickLink) => (
                  <QuickLinkButton key={quickLink.id} {...quickLink} />
                ))}
              </div>
            </div>
          )}
        </div>
        {highlightedContent &&
          highlightedContent.enabled &&
          (highlightedContent.heading ||
            (highlightedContent.columns && highlightedContent.columns.length > 0)) && (
            <div className="container">
              <HighlightedContent {...highlightedContent} />
            </div>
          )}
      </div>
      {layout && <RenderBlocks blocks={layout} payload={payload} />}
    </>
  )
}
