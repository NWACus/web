'use client'

import { createContext, use, useEffect, useState } from 'react'

const RenderedAtContext = createContext<number | undefined>(undefined)

export const RenderedAtProvider = ({
  renderedAt,
  children,
}: {
  /** The server's clock when it rendered, which on a cached page can be a day behind the reader's */
  renderedAt: number
  children: React.ReactNode
}) => <RenderedAtContext value={renderedAt}>{children}</RenderedAtContext>

/**
 * The reader's clock once mounted, and the server's until then so cached HTML hydrates as built.
 * Undefined before mount outside the provider. Never read `Date.now()` during a client render.
 */
export function useNow(): number | undefined {
  const [now, setNow] = useState(use(RenderedAtContext))
  useEffect(() => setNow(Date.now()), [])
  return now
}
