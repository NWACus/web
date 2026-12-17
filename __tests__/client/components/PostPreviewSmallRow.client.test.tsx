import '@testing-library/jest-dom'
import { act } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'

// The real image component pulls in the Payload config, which jsdom can't load.
jest.mock('../../../src/components/Media/ImageMedia', () => ({ ImageMedia: () => null }))

import { PostPreviewSmallRow } from '@/components/PostPreviewSmallRow'
import { RenderedAtProvider } from '@/providers/RenderedAtProvider'

const DAY_MS = 24 * 60 * 60 * 1000
const BUILT_AT = new Date('2026-12-04T12:00:00.000Z').getTime()

const post = {
  title: 'Storm cycle recap',
  slug: 'storm-cycle-recap',
  featuredImage: null,
  publishedAt: new Date(BUILT_AT - 2.5 * DAY_MS).toISOString(),
}

const row = (
  <RenderedAtProvider renderedAt={BUILT_AT}>
    <PostPreviewSmallRow doc={post} />
  </RenderedAtProvider>
)

afterEach(() => jest.restoreAllMocks())

describe('PostPreviewSmallRow', () => {
  it('hydrates a day-old relative date without a mismatch, then corrects it', async () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(row)
    expect(container).toHaveTextContent('2 days ago')

    jest.spyOn(Date, 'now').mockReturnValue(BUILT_AT + 0.75 * DAY_MS)
    const onRecoverableError = jest.fn()
    await act(async () => {
      hydrateRoot(container, row, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(container).toHaveTextContent('3 days ago')
  })
})
