import { getURL } from '@/utilities/getURL'
import { isIndexableHost } from '@/utilities/tenancy/isIndexableHost'
import { headers } from 'next/headers'

export async function GET(): Promise<Response> {
  const headersList = await headers()
  const currentHost = headersList.get('host')
  const serverURL = getURL(currentHost)

  // Keep `Allow: /` so crawlers can read `X-Robots-Tag: noindex, nofollow` and drop indexed URLs.
  const lines = ['User-agent: *', 'Allow: /', 'Disallow: /admin', 'Disallow: /admin/']
  if (isIndexableHost(currentHost)) {
    lines.push('', `Sitemap: ${serverURL}/sitemap.xml`)
  }
  const robotsTxt = lines.join('\n')

  return new Response(robotsTxt, {
    headers: {
      'Content-Type': 'text/plain',
    },
  })
}
