import type { CourseScope, FilterOption } from '@/components/courses/courseScope'
import { courseTypesData } from '@/constants/courseTypes'
import { affinityGroupOptions } from '@/fields/affinityGroupField'
import { stateOptionsWIntl } from '@/fields/location/states'
import { modeOfTravelOptions } from '@/fields/modeOfTravelField'
import type { CoursesBlock } from '@/payload-types'
import config from '@/payload.config'
import { relationshipID } from '@/utilities/relationships'
import { getPayload } from 'payload'

const pick = (all: FilterOption[], values: string[] | null | undefined) =>
  values?.length ? all.filter((option) => values.includes(option.value)) : undefined

async function providerOptions(providers: CoursesBlock['providers']) {
  const ids = (providers ?? []).map(relationshipID).filter((id) => id !== undefined)
  if (ids.length === 0) return undefined
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'providers',
    where: { and: [{ id: { in: ids } }, { _status: { equals: 'published' } }] },
    select: { name: true, slug: true },
    sort: 'name',
    pagination: false,
  })
  return docs.map((doc) => ({ label: doc.name, value: doc.slug }))
}

/**
 * The options a block limits each facet to, or null when it limits one to options that no longer
 * exist (every chosen provider unpublished or deleted), so it lists nothing rather than everything.
 */
export async function resolveCourseScope(block: CoursesBlock): Promise<CourseScope | null> {
  const scope: CourseScope = {
    types: pick(courseTypesData, block.types),
    providers: await providerOptions(block.providers),
    states: pick(stateOptionsWIntl, block.states),
    affinityGroups: pick(affinityGroupOptions, block.affinityGroups),
    modesOfTravel: pick(modeOfTravelOptions, block.modesOfTravel),
  }
  const emptied = Object.values(scope).some((options) => options && options.length === 0)
  return emptied ? null : scope
}
