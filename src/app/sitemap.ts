import { getURL } from '@/utilities/getURL'
import { isIndexableHost } from '@/utilities/tenancy/isIndexableHost'
import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const headersList = await headers()
  const currentHost = headersList.get('host')

  if (!isIndexableHost(currentHost)) {
    return []
  }

  const SITE_URL = getURL(currentHost)

  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
    },
  ]
}
