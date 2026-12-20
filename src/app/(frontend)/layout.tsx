import { AdminBar } from '@/components/AdminBar'
import { PostHogProvider } from '@/providers/PostHogProvider'
import { getURL } from '@/utilities/getURL'
import { mergeOpenGraph } from '@/utilities/mergeOpenGraph'
import { cn } from '@/utilities/ui'
import type { Metadata } from 'next'
import localFont from 'next/font/local'
import { draftMode } from 'next/headers'
import NextTopLoader from 'nextjs-toploader'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import React from 'react'
import './globals.css'

const lato = localFont({
  src: [
    {
      path: './fonts/LatoLatin-Regular.woff2',
      weight: '400',
      style: 'normal',
    },
    {
      path: './fonts/LatoLatin-Medium.woff2',
      weight: '500',
      style: 'normal',
    },
    {
      path: './fonts/LatoLatin-Semibold.woff2',
      weight: '600',
      style: 'normal',
    },
    {
      path: './fonts/LatoLatin-Bold.woff2',
      weight: '700',
      style: 'normal',
    },
  ],
  display: 'swap',
  preload: true,
  variable: '--font-lato',
})

type Args = {
  children: React.ReactNode
}

export default async function RootLayout({ children }: Args) {
  const { isEnabled } = await draftMode()

  return (
    // Anchor targets need to clear the sticky mobile header block (banners + header), which only
    // sticks below lg. StickyHeaderStrip publishes its height; pages without it fall back to 4rem.
    <html
      className={cn(
        lato.variable,
        'scroll-pt-[calc(var(--admin-bar-height,0px)+var(--sticky-header-height,4rem))] lg:scroll-pt-0',
      )}
      lang="en"
      suppressHydrationWarning
    >
      <body>
        <PostHogProvider>
          <NuqsAdapter>
            <NextTopLoader color="#3982e8" showSpinner={false} />
            <AdminBar
              adminBarProps={{
                preview: isEnabled,
              }}
            />
            {children}
          </NuqsAdapter>
        </PostHogProvider>
      </body>
    </html>
  )
}

export const metadata: Metadata = {
  title: 'Avy',
  description: 'The homepage for Avy avalanche center websites.',
  metadataBase: new URL(getURL()),
  openGraph: mergeOpenGraph({
    description: 'Avy avalanche center websites.',
    images: [
      {
        url: `${getURL()}/assets/avy-web-og-image.webp`,
      },
    ],
  }),
  twitter: {
    card: 'summary_large_image',
  },
  icons: {
    icon: '/assets/favicon.ico',
  },
}
