import type { CollectionBeforeChangeHook } from 'payload'

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Every Courses block in document order: layout blocks and the ones inside rich text alike. */
function* coursesBlocks(value: unknown): Generator<Fields> {
  if (Array.isArray(value)) {
    for (const item of value) yield* coursesBlocks(item)
  } else if (isFields(value)) {
    if (value.blockType === 'courses') yield value
    for (const child of Object.values(value)) yield* coursesBlocks(child)
  }
}

/**
 * Gives each filterable Courses block on the page its own URL param prefix: none for the first, so
 * its links match the courses embed's, then `courses2-`, `courses3-` and so on.
 */
export function assignParamPrefixes(layout: unknown) {
  let filterable = 0
  for (const block of coursesBlocks(layout)) {
    if (!block.showFilters) {
      block.paramPrefix = ''
      continue
    }
    filterable++
    block.paramPrefix = filterable === 1 ? '' : `courses${filterable}-`
  }
}

export const assignCoursesParamPrefixes: CollectionBeforeChangeHook = ({ data }) => {
  assignParamPrefixes(data.layout)
  return data
}
