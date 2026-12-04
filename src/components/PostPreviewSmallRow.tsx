'use client'

import { cn } from '@/utilities/ui'
import Link from 'next/link'

import type { Post } from '@/payload-types'

export type PostPreviewSmallRowData = Pick<Post, 'featuredImage' | 'publishedAt' | 'slug' | 'title'>

import { useNow } from '@/providers/RenderedAtProvider'
import { getRelativeTime } from '@/utilities/getRelativeTime'
import { BookText } from 'lucide-react'
import { ImageMedia } from './Media/ImageMedia'

export const PostPreviewSmallRow = (props: {
  className?: string
  doc?: PostPreviewSmallRowData
}) => {
  const { className, doc } = props
  const now = useNow()

  if (!doc) return null

  const { featuredImage, publishedAt, slug, title } = doc

  const relativePublishedAt =
    publishedAt && now !== undefined ? getRelativeTime(publishedAt, now) : null

  return (
    <Link href={`/blog/${slug}`} className={cn('group', className)}>
      <article className={cn('flex gap-3', className)}>
        <div className="flex-shrink-0 overflow-hidden">
          {featuredImage && typeof featuredImage !== 'number' ? (
            <ImageMedia
              imgClassName="w-28 max-h-28 object-cover transition-all duration-200"
              resource={featuredImage}
              pictureClassName="w-28 max-h-28 overflow-hidden rounded aspect-square"
              sizes="112px"
            />
          ) : (
            <div className="w-28 h-20 bg-muted text-muted-foreground flex justify-center items-center">
              <BookText />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 flex-1">
          <h3 className="text-lg leading-tight group-hover:underline">{title}</h3>
          {relativePublishedAt && (
            <p className="text-sm text-muted-foreground capitalize">{relativePublishedAt}</p>
          )}
        </div>
      </article>
    </Link>
  )
}
