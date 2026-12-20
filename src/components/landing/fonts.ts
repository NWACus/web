import localFont from 'next/font/local'

/** Display weights used exclusively on the root avy-fx.org landing page (not preloaded site-wide). */
export const latoDisplay = localFont({
  src: [
    {
      path: '../../app/(frontend)/fonts/LatoLatin-Light.woff2',
      weight: '300',
      style: 'normal',
    },
    {
      path: '../../app/(frontend)/fonts/LatoLatin-Black.woff2',
      weight: '900',
      style: 'normal',
    },
  ],
  display: 'swap',
  preload: false,
})
