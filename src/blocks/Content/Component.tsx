import { CoursesBlockComponent } from '@/blocks/Courses/Component'
import { blockSpacing } from '@/components/BackgroundColorWrapper'
import RichText, { jsxConverters, type RichTextNodeTypes } from '@/components/RichText'
import type {
  ContentBlock as ContentBlockProps,
  CoursesBlock as CoursesBlockProps,
} from '@/payload-types'
import getTextColorFromBgColor from '@/utilities/getTextColorFromBgColor'
import { cn } from '@/utilities/ui'
import type { SerializedBlockNode } from '@payloadcms/richtext-lexical'
import type { JSXConvertersFunction } from '@payloadcms/richtext-lexical/react'

// The Courses block is a server component, so only this server-rendered caller can convert it
const contentConverters: JSXConvertersFunction<
  RichTextNodeTypes | SerializedBlockNode<CoursesBlockProps>
> = (args) => {
  const converters = jsxConverters(args)
  return {
    ...converters,
    blocks: {
      ...converters.blocks,
      courses: ({ node }) => <CoursesBlockComponent {...node.fields} isLayoutBlock={false} />,
    },
  }
}

export const ContentBlockComponent = (props: ContentBlockProps) => {
  const { columns, backgroundColor, layout, verticalAlignment } = props
  const layoutCols = layout ? layout.split('_')[1] : '1'

  const textColor = getTextColorFromBgColor(backgroundColor)

  const colsClasses: { [key: string]: string[] } = {
    '1': ['lg:col-span-12'],
    '11': ['md:col-span-3 lg:col-span-6', 'md:col-span-3 lg:col-span-6'],
    '21': ['md:col-span-4 lg:col-span-8', 'md:col-span-2 lg:col-span-4'],
    '12': ['md:col-span-2 lg:col-span-4', 'md:col-span-4 lg:col-span-8'],
    '111': [
      'sm:col-span-2 lg:col-span-4',
      'sm:col-span-2 lg:col-span-4',
      'sm:col-span-2 lg:col-span-4',
    ],
    '211': [
      'md:col-span-6 lg:col-span-6',
      'md:col-span-3 lg:col-span-3',
      'md:col-span-3 lg:col-span-3',
    ],
    '121': ['lg:col-span-3', 'lg:col-span-6', 'lg:col-span-3'],
    '112': [
      'md:col-span-3 lg:col-span-3',
      'md:col-span-3 lg:col-span-3',
      'md:col-span-6 lg:col-span-6',
    ],
    '1111': [
      'sm:col-span-3 lg:col-span-3',
      'sm:col-span-3 lg:col-span-3',
      'sm:col-span-3 lg:col-span-3',
      'sm:col-span-3 lg:col-span-3',
    ],
  }
  const colsSpanClass = colsClasses[layoutCols]
  const spacing = blockSpacing(backgroundColor, true)

  const alignClasses: Record<string, string> = {
    top: 'items-start',
    middle: 'items-center',
    bottom: 'items-end',
    'equal-height': 'items-stretch',
  }
  const alignClass = alignClasses[verticalAlignment ?? 'top']
  const isEqualHeight = verticalAlignment === 'equal-height'

  return (
    <div className={cn(spacing.outer, spacing.bg)}>
      <div className={cn('container', spacing.inner)}>
        <div className={cn('grid grid-cols-6 lg:grid-cols-12 gap-y-6 gap-x-10', alignClass)}>
          {columns?.map((col, index) => {
            const { richText } = col
            return (
              <div
                className={cn('col-span-6', colsSpanClass[index], textColor, {
                  'flex flex-col': isEqualHeight,
                })}
                key={index}
              >
                {richText && (
                  <RichText
                    data={richText}
                    converters={contentConverters}
                    enableGutter={false}
                    // Blocks render as divs and text as p, so the last block (not Lexical's trailing
                    // empty paragraph) grows to make side-by-side callouts end flush
                    className={cn({
                      'flex-1 flex flex-col [&>div:last-of-type]:flex-1': isEqualHeight,
                    })}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
