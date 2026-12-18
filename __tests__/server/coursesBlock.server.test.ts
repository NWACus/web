import { assignParamPrefixes } from '@/blocks/Courses/hooks/assignCoursesParamPrefixes'
import { scopedFilters } from '@/components/courses/courseScope'

const option = (value: string) => ({ label: value, value })

describe('scopedFilters', () => {
  const scope = { states: [option('CA'), option('NV')], types: [option('rec-1')] }

  it('sends the whole scope when the reader picked nothing', () => {
    expect(scopedFilters(scope)).toEqual({ states: 'CA,NV', types: 'rec-1' })
  })

  it("narrows to the reader's picks inside the scope and ignores the ones outside it", () => {
    const picks: Record<string, string> = { states: 'CA,OR', types: 'pro-1' }
    expect(scopedFilters(scope, (facet) => picks[facet] ?? null)).toEqual({
      states: 'CA',
      types: 'rec-1',
    })
  })
})

describe('assignParamPrefixes', () => {
  it('numbers the filterable Courses blocks in document order, rich text included', () => {
    const inRichText = { blockType: 'courses', showFilters: true }
    const layout = [
      { blockType: 'courses', showFilters: true },
      { blockType: 'courses', showFilters: false },
      {
        blockType: 'content',
        columns: [{ richText: { root: { children: [{ type: 'block', fields: inRichText }] } } }],
      },
    ]
    assignParamPrefixes(layout)

    expect(layout[0]).toMatchObject({ paramPrefix: '' })
    expect(layout[1]).toMatchObject({ paramPrefix: '' })
    expect(inRichText).toMatchObject({ paramPrefix: 'courses2-' })
  })
})
