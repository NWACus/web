import configPromise from '@payload-config'
import { getPayload } from 'payload'

import { getCenterSettings } from '@/utilities/getCenterSettings'
import { getImageWidthFromMaxHeight } from '@/utilities/getImageWidthFromMaxHeight'
import { rebuildSoon } from '@/utilities/rebuildSoon'
import { draftMode } from 'next/headers'
import Link from 'next/link'
import invariant from 'tiny-invariant'
import { ImageMedia } from '../Media/ImageMedia'
import { DesktopNav } from './DesktopNav.client'
import { MobileNav } from './MobileNav.client'
import { getCachedTopLevelNavItems } from './utils'

export async function Header({ center }: { center: string }) {
  const { isEnabled: draft } = await draftMode()
  const payload = await getPayload({ config: configPromise })

  const settings = await getCenterSettings(center)

  invariant(settings, `Settings for center value ${center} not found.`)

  const banner = settings.banner

  invariant(
    typeof banner === 'object',
    `Depth not set correctly when querying settings. Banner for tenant ${center} not an object.`,
  )

  const usfsLogo = settings.usfsLogo

  invariant(
    usfsLogo === undefined || typeof usfsLogo === 'object',
    `Depth not set correctly when querying settings. USFS Logo for tenant ${center} exists but is not an object.`,
  )

  // The miss is never cached, so the next regeneration retries the database and this repairs itself.
  const { topLevelNavItems } = await getCachedTopLevelNavItems(center, draft)().catch(
    async (err) => {
      payload.logger.error({ err }, `Rendering header for ${center} without navigation`)
      await rebuildSoon(err)
      return { topLevelNavItems: [] }
    },
  )

  return (
    // Below lg this pins to the top of the viewport as the page scrolls, via the sticky wrapper it
    // shares with the announcement banners in Announcements.client.tsx.
    <header className="bg-header lg:shadow-sm lg:border-b">
      <MobileNav topLevelNavItems={topLevelNavItems} banner={banner} usfsLogo={usfsLogo} />

      <div className="hidden lg:flex container pt-8 flex-col justify-center items-center gap-4">
        {banner && (
          <Link href="/" className="w-fit flex gap-10">
            <ImageMedia
              resource={banner}
              loading="eager"
              priority={true}
              pictureClassName="my-2"
              imgClassName="h-[80px] object-contain w-fit"
              sizes={getImageWidthFromMaxHeight(banner, 80)}
            />
            {usfsLogo && (
              <ImageMedia
                resource={usfsLogo}
                loading="eager"
                priority={true}
                pictureClassName="my-2"
                imgClassName="h-[80px] object-contain w-fit"
                sizes={getImageWidthFromMaxHeight(usfsLogo, 80)}
              />
            )}
          </Link>
        )}
        <DesktopNav topLevelNavItems={topLevelNavItems} />
      </div>
    </header>
  )
}
