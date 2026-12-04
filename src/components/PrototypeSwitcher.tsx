'use client'

// PROTOTYPE tooling: the floating bar a UI prototype's variants are flipped with. Not rendered in
// production builds, so a stray prototype merge can't ship it.
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect } from 'react'

export type PrototypeVariant = { key: string; name: string }

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
}

export function PrototypeSwitcher({
  variants,
  current,
}: {
  variants: PrototypeVariant[]
  current: string
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current),
  )

  const go = useCallback(
    (step: number) => {
      const next = variants[(index + step + variants.length) % variants.length]
      const params = new URLSearchParams(searchParams.toString())
      params.set('variant', next.key)
      router.replace(`${pathname}?${params.toString()}`, { scroll: false })
    },
    [index, pathname, router, searchParams, variants],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'ArrowLeft') go(-1)
      if (event.key === 'ArrowRight') go(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  if (process.env.NODE_ENV === 'production') return null
  const variant = variants[index]

  return (
    <div className="fixed bottom-4 left-1/2 z-[1000] flex -translate-x-1/2 items-center gap-1 rounded-full bg-black px-2 py-1.5 font-mono text-sm text-white shadow-2xl ring-2 ring-yellow-400">
      <button
        type="button"
        aria-label="Previous variant"
        onClick={() => go(-1)}
        className="rounded-full px-3 py-1 hover:bg-white hover:text-black"
      >
        ←
      </button>
      <span className="whitespace-nowrap px-2">
        <span className="text-yellow-400">PROTOTYPE</span> {variant.key} ({variant.name})
      </span>
      <button
        type="button"
        aria-label="Next variant"
        onClick={() => go(1)}
        className="rounded-full px-3 py-1 hover:bg-white hover:text-black"
      >
        →
      </button>
    </div>
  )
}
