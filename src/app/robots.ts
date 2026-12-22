import { getURL } from '@/utilities/getURL'
import { isIndexableHost } from '@/utilities/tenancy/isIndexableHost'
import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'

export default async function robots(): Promise<MetadataRoute.Robots> {
  const headersList = await headers()
  const currentHost = headersList.get('host')
  const SITE_URL = getURL(currentHost)

  return {
    rules: [
      {
        userAgent: 'facebookexternaluser',
        disallow: '/',
      },
      {
        userAgent: 'facebookexternaluser',
        disallow: '/',
      },
      {
        userAgent: 'Twitterbot',
        disallow: '/',
      },
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/admin/'],
      },
      {
        userAgent: '*',
        disallow: ['/*.pdf', '/*.jpg', '/*.jpeg', '/*.png', '/*.gif', '/*.svg', '/*.webp'],
      },
    ],
    ...(isIndexableHost(currentHost) ? { sitemap: `${SITE_URL}/sitemap.xml` } : {}),
  }
}
