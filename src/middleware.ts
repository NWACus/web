import { NextRequest, NextResponse } from 'next/server'
import { isDeadLegacyPath } from './utilities/deadLegacyPath'
import { getURL } from './utilities/getURL'
import {
  findCenterByDomain,
  isValidTenantSlug,
  ValidTenantSlug,
} from './utilities/tenancy/avalancheCenters'
import { isIndexableHost, NOINDEX_HEADER_VALUE } from './utilities/tenancy/isIndexableHost'
import { getProductionCustomDomain, isProductionTenant } from './utilities/tenancy/tenants'

export const config = {
  matcher: [
    /*
     * Match all paths except for:
     * 1. /api routes
     * 2. /ingest (PostHog analytics proxy)
     * 3. /monitoring (Sentry tunnelRoute), but not slugs like /monitoring-stations
     * 4. /_next (Next.js internals)
     * 5. /_static (inside /public)
     * 6. all root files inside /public (e.g. /favicon.ico)
     * 7. /media, /thumbnail, /assets (inside /public)
     *
     * The entries after it opt back in root files that middleware handles: sitemaps, robots.txt,
     * and the dead legacy paths in isDeadLegacyPath.
     */
    '/((?!api|ingest|monitoring(?:/|$)|_next|_static|_vercel|[\\w-]+\\.\\w+|media|thumbnail|assets|images).*)',
    '/sitemap.xml',
    '/robots.txt',
    '/pages-sitemap.xml',
    '/posts-sitemap.xml',
    '/ie-incompatible.html',
    '/(wp-.*)', // /wp-login.php, /wp-sitemap.xml
    '/([\\w-]+-rss\\.xml)', // /news-rss.xml
    '/([\\w-]+\\.php)', // /xmlrpc.php
    '/(apple-touch-icon-(?!precomposed\\.png$)[\\w-]+\\.png)', // /apple-touch-icon-120x120.png
  ],
}

const GONE_BODY =
  '<!doctype html><html lang="en"><title>Page removed</title><p>This page no longer exists. <a href="/">Go to the home page</a>.</p></html>'

/**
 * Sets the payload-tenant cookie if needed and returns whether it was set.
 * Cookie stores the tenant slug.
 */
function setCookieIfNeeded(
  response: NextResponse,
  slug: ValidTenantSlug,
  existingCookie: string | undefined,
): boolean {
  if (existingCookie !== slug) {
    response.cookies.set('payload-tenant', slug, {
      path: '/',
      sameSite: 'lax',
    })
    return true
  }
  return false
}

/** Marks non-indexable hosts with `X-Robots-Tag: noindex, nofollow` without touching redirects. */
function applyIndexabilityHeader(
  response: NextResponse,
  requestedHost: string | null,
): NextResponse {
  if (!isIndexableHost(requestedHost)) {
    response.headers.set('X-Robots-Tag', NOINDEX_HEADER_VALUE)
  }
  return response
}

export default function middleware(req: NextRequest) {
  if (isDeadLegacyPath(req.nextUrl.pathname)) {
    return new NextResponse(GONE_BODY, {
      status: 410,
      headers: { 'content-type': 'text/html; charset=utf-8' },
    })
  }

  const middlewareStart = performance.now()

  const logCompletion = (action: string) => {
    const totalDuration = performance.now() - middlewareStart
    console.log(
      `[Middleware] ${action}: ${totalDuration.toFixed(2)}ms total - ${req.nextUrl.pathname}`,
    )
  }

  const host = new URL(getURL()).host
  const requestedHost = req.headers.get('host')
  const isDraftMode = req.cookies.has('__prerender_bypass')
  const hasNextInPath = req.nextUrl.pathname.includes('/next/')
  const isSeedEndpoint = req.nextUrl.pathname.includes('/next/seed')
  const existingCookieValue = req.cookies.get('payload-tenant')?.value

  // If request is to a custom domain (not the root domain and not a subdomain of root)
  if (host && requestedHost && requestedHost !== host && !requestedHost.includes(`.${host}`)) {
    // Look up tenant by custom domain from hardcoded list
    const tenantSlug = findCenterByDomain(requestedHost)

    if (tenantSlug && !hasNextInPath) {
      if (isProductionTenant(tenantSlug)) {
        const pathname = req.nextUrl.pathname

        if (pathname.startsWith('/admin')) {
          const response = NextResponse.next()
          if (setCookieIfNeeded(response, tenantSlug, existingCookieValue)) {
            logCompletion('custom-domain-admin-cookie-set')
            return applyIndexabilityHeader(response, requestedHost)
          }

          logCompletion('custom-domain-admin-passthrough')
          return applyIndexabilityHeader(response, requestedHost)
        }

        const rewrite = req.nextUrl.clone()
        rewrite.pathname = `/${tenantSlug}${rewrite.pathname}`
        console.log(`rewrote custom domain ${req.nextUrl.toString()} to ${rewrite.toString()}`)

        const response = NextResponse.rewrite(rewrite)
        if (setCookieIfNeeded(response, tenantSlug, existingCookieValue)) {
          logCompletion('custom-domain-rewrite-with-cookie')
          return applyIndexabilityHeader(response, requestedHost)
        }

        logCompletion('custom-domain-rewrite')
        return applyIndexabilityHeader(response, requestedHost)
      }

      // Custom domain maps to a tenant in avalancheCenters.ts but not a production tenant —
      // rewrite so the layout can check the DB and render a styled 404 if needed
      const rewrite = req.nextUrl.clone()
      rewrite.pathname = `/${tenantSlug}${rewrite.pathname}`
      logCompletion('rewrite-non-production-custom-domain')
      return applyIndexabilityHeader(NextResponse.rewrite(rewrite), requestedHost)
    }
  }

  // If request is to root domain with tenant in path
  if (host && requestedHost && requestedHost === host) {
    const pathSegments = req.nextUrl.pathname.split('/').filter(Boolean)

    // Check if the first path segment matches a valid tenant slug
    if (pathSegments.length > 0) {
      const potentialTenant = pathSegments[0]

      if (isValidTenantSlug(potentialTenant) && !isDraftMode && !hasNextInPath) {
        // Redirect to the tenant's subdomain or custom domain
        const redirectUrl = new URL(req.nextUrl.clone())

        // For production tenants: use custom domain if available, otherwise fall back to subdomain
        // For non-production tenants: always use subdomain
        const customDomain = getProductionCustomDomain(potentialTenant)
        if (customDomain) {
          redirectUrl.host = customDomain
        } else {
          if (isProductionTenant(potentialTenant)) {
            console.error(
              `Production tenant "${potentialTenant}" is missing a custom domain. Falling back to subdomain.`,
            )
          }
          redirectUrl.host = `${potentialTenant}.${host}`
        }

        // Remove the tenant slug from the path for the redirect
        redirectUrl.pathname = `/${pathSegments.slice(1).join('/')}`

        console.log(`redirecting ${req.nextUrl.toString()} to ${redirectUrl.toString()}`)
        logCompletion('redirect')
        return NextResponse.redirect(redirectUrl, process.env.NODE_ENV === 'production' ? 308 : 302)
      }
    }
  }

  // If request is to subdomain on root domain
  if (host && requestedHost && !isSeedEndpoint) {
    // Extract subdomain: remove the root domain suffix - pattern: slug.host
    const subdomainMatch = requestedHost.match(
      new RegExp(`^([^.]+)\\.${host.replace('.', '\\.')}$`),
    )
    const subdomain = subdomainMatch?.[1]

    if (subdomain) {
      if (isValidTenantSlug(subdomain)) {
        const slug = subdomain
        const customDomain = getProductionCustomDomain(slug)

        // Redirect to custom domain if tenant is a production tenant and has a custom domain configured
        if (customDomain) {
          const redirectUrl = new URL(req.nextUrl.clone())
          redirectUrl.host = customDomain

          console.log(`redirecting ${req.nextUrl.toString()} to ${redirectUrl.toString()}`)
          logCompletion('custom-domain-redirect')
          return NextResponse.redirect(
            redirectUrl,
            process.env.NODE_ENV === 'production' ? 308 : 302,
          )
        }

        if (req.nextUrl.pathname.startsWith('/admin')) {
          const response = NextResponse.next()
          if (setCookieIfNeeded(response, slug, existingCookieValue)) {
            logCompletion('admin-cookie-set')
            return applyIndexabilityHeader(response, requestedHost)
          }

          logCompletion('admin-passthrough')
          return applyIndexabilityHeader(response, requestedHost)
        }

        const original = req.nextUrl.clone()
        original.host = requestedHost
        const rewrite = req.nextUrl.clone()
        rewrite.pathname = `/${slug}${rewrite.pathname}`
        console.log(`rewrote ${original.toString()} to ${rewrite.toString()}`)

        const response = NextResponse.rewrite(rewrite)
        if (setCookieIfNeeded(response, slug, existingCookieValue)) {
          logCompletion('rewrite-with-cookie')
          return applyIndexabilityHeader(response, requestedHost)
        }

        logCompletion('rewrite')
        return applyIndexabilityHeader(response, requestedHost)
      }

      // Subdomain extracted but not a valid tenant — rewrite so the layout renders a styled 404
      const rewrite = req.nextUrl.clone()
      rewrite.pathname = `/${subdomain}${rewrite.pathname}`
      logCompletion('rewrite-unrecognized-subdomain')
      return applyIndexabilityHeader(NextResponse.rewrite(rewrite), requestedHost)
    }
  }

  logCompletion('passthrough')
  return applyIndexabilityHeader(NextResponse.next(), requestedHost)
}
