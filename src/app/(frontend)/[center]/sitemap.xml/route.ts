import { getURL } from '@/utilities/getURL'
import { isIndexableHost } from '@/utilities/tenancy/isIndexableHost'
import { getServerSideSitemapIndex } from 'next-sitemap'
import { headers } from 'next/headers'

export type SitemapField = {
  loc: string
  lastmod: string
}

export async function GET() {
  const headersList = await headers()
  const currentHost = headersList.get('host')

  if (!isIndexableHost(currentHost)) {
    return getServerSideSitemapIndex([])
  }

  const serverURL = getURL(currentHost)
  const sitemaps = [`${serverURL}/pages-sitemap.xml`, `${serverURL}/posts-sitemap.xml`]

  return getServerSideSitemapIndex(sitemaps)
}
