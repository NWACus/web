import { courseTypesData } from '@/constants/courseTypes'
import { affinityGroupOptions } from '@/fields/affinityGroupField'
import colorPickerField from '@/fields/color'
import { layoutField } from '@/fields/layout'
import { stateOptionsWIntl } from '@/fields/location/states'
import { modeOfTravelOptions } from '@/fields/modeOfTravelField'
import type { Block } from 'payload'

const courseTypeOptions = courseTypesData.map(({ label, value }) => ({ label, value }))

export const CoursesBlock: Block = {
  slug: 'courses',
  interfaceName: 'CoursesBlock',
  labels: {
    singular: 'A3 Courses',
    plural: 'A3 Courses',
  },
  fields: [
    layoutField([colorPickerField('Background color')]),
    { name: 'heading', type: 'text' },
    {
      name: 'showFilters',
      type: 'checkbox',
      defaultValue: true,
      admin: {
        description: 'Let readers search and filter the courses.',
      },
    },
    {
      type: 'collapsible',
      label: 'Limit courses to',
      admin: {
        description:
          'Only courses matching these are listed. Readers can narrow within them but never see others. Leave a field empty to not limit by it.',
      },
      fields: [
        {
          type: 'row',
          fields: [
            { name: 'types', type: 'select', hasMany: true, options: courseTypeOptions },
            { name: 'states', type: 'select', hasMany: true, options: stateOptionsWIntl },
          ],
        },
        {
          name: 'providers',
          type: 'relationship',
          relationTo: 'providers',
          hasMany: true,
          // Providers have no tenant, so a page duplicated to another center keeps the scope
          custom: { tenantScoped: false },
        },
        {
          type: 'row',
          fields: [
            {
              name: 'affinityGroups',
              type: 'select',
              hasMany: true,
              options: affinityGroupOptions,
            },
            {
              name: 'modesOfTravel',
              label: 'Modes of travel',
              type: 'select',
              hasMany: true,
              options: modeOfTravelOptions,
            },
          ],
        },
      ],
    },
    {
      // Set on save by assignCoursesParamPrefixes
      name: 'paramPrefix',
      type: 'text',
      admin: { hidden: true },
    },
  ],
}
