import { courseTypesData } from '@/constants/courseTypes'
import { affinityGroupField } from '@/fields/affinityGroupField'
import { contentHashField } from '@/fields/contentHashField'
import { stateOptionsWIntl } from '@/fields/location/states'
import { modeOfTravelField } from '@/fields/modeOfTravelField'
import { slugField } from '@/fields/slug'
import { startAndEndDateField } from '@/fields/startAndEndDateField'
import { titleField } from '@/fields/title'
import { populatePublishedAt } from '@/hooks/populatePublishedAt'
import { validateEventDates } from '@/hooks/validateEventDates'
import { Course } from '@/payload-types'
import { isUser } from '@/utilities/isUser'
import { COURSE_TIMEZONE_OPTIONS } from '@/utilities/timezones'
import { validateExternalUrl } from '@/utilities/validateUrl'
import { validateZipCode } from '@/utilities/validateZipCode'
import { CollectionConfig, DateField, ValidateOptions } from 'payload'
import { date } from 'payload/shared'
import { accessByProviderOrProviderManager } from './access/byProviderOrProviderManager'
import { revalidateCourses, revalidateCoursesDelete } from './hooks/revalidateCourses'

export const Courses: CollectionConfig = {
  slug: 'courses',
  access: accessByProviderOrProviderManager,
  admin: {
    group: 'Courses',
    defaultColumns: ['title', 'subtitle', 'featuredImage', 'startDate', 'updatedAt'],
    useAsTitle: 'title',
  },
  fields: [
    titleField(),
    {
      name: 'subtitle',
      type: 'text',
      maxLength: 150,
      admin: {
        description:
          'Use this field as a short description of your course that will appear below the auto-populated course name',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      admin: {
        description: 'Short description/summary for event previews',
      },
    },
    startAndEndDateField({ timezones: COURSE_TIMEZONE_OPTIONS }),
    {
      name: 'location',
      type: 'group',
      fields: [
        {
          name: 'placeName',
          type: 'text',
          label: 'Place Name',
          required: true,
        },
        {
          name: 'address',
          type: 'text',
          label: 'Street Address',
        },
        {
          type: 'row',
          fields: [
            {
              name: 'city',
              type: 'text',
              label: 'City',
            },
            {
              name: 'state',
              type: 'select',
              label: 'State',
              options: stateOptionsWIntl,
              required: true,
            },
            {
              name: 'zip',
              type: 'text',
              label: 'ZIP Code',
              validate: validateZipCode,
            },
          ],
        },
        {
          name: 'country',
          type: 'select',
          options: [{ label: 'United States - US', value: 'US' }],
          label: 'Country',
          defaultValue: 'US',
          admin: {
            readOnly: true,
          },
        },
      ],
    },
    {
      name: 'courseUrl',
      type: 'text',
      admin: {
        description: 'External registration link or landing page link',
      },
      validate: validateExternalUrl,
    },
    {
      name: 'registrationDeadline',
      type: 'date',
      timezone: {
        supportedTimezones: COURSE_TIMEZONE_OPTIONS,
        required: true,
      },
      admin: {
        date: {
          pickerAppearance: 'dayAndTime',
        },
        description: 'Registration cutoff. Timezone will always be set to the startDate timezone.',
      },
      validate: (
        value,
        args: ValidateOptions<unknown, unknown, DateField, Date> & { siblingData: Partial<Course> },
      ) => {
        const { siblingData: data } = args
        if (value && data?.startDate) {
          const registrationDeadline = new Date(value)
          const startDate = new Date(data.startDate)

          if (registrationDeadline >= startDate) {
            return 'Registration deadline must be before start date.'
          }
        }
        return date(value, args)
      },
    },
    // Sidebar
    slugField('title', {
      autoGenerateFromDateField: 'startDate',
      prefixFromRelationship: { field: 'provider', collection: 'providers' },
    }),
    {
      name: 'courseType',
      type: 'select',
      required: true,
      admin: {
        position: 'sidebar',
        components: {
          Field: '@/collections/Courses/components/CourseTypeField#CourseTypeField',
        },
      },
      options: courseTypesData.map((courseType) => ({
        label: courseType.label,
        value: courseType.value,
      })),
    },
    modeOfTravelField(),
    affinityGroupField(),
    {
      name: 'provider',
      type: 'relationship',
      defaultValue: ({ user }) => {
        // Set provider to their first provider if a provider user
        if (isUser(user) && user.providers && Array.isArray(user.providers)) {
          const providerId =
            typeof user.providers[0] === 'number' ? user.providers[0] : user.providers[0]?.id
          return providerId
        }
        return undefined
      },
      admin: {
        allowCreate: false,
        allowEdit: false,
        position: 'sidebar',
      },
      hasMany: false,
      index: true,
      required: true,
      relationTo: 'providers',
      filterOptions: ({ user }) => {
        // If user has provider relationships, only show those providers
        if (
          isUser(user) &&
          user.providers &&
          Array.isArray(user.providers) &&
          user.providers.length > 0
        ) {
          const providerIds = user.providers
            .map((provider) => (typeof provider === 'number' ? provider : provider?.id))
            .filter((id): id is number => typeof id === 'number')

          if (providerIds.length > 0) {
            return {
              id: {
                in: providerIds,
              },
            }
          }
        }

        // Otherwise, show all providers (for users with global roles)
        return true
      },
    },
    contentHashField(),
  ],
  hooks: {
    beforeValidate: [validateEventDates],
    beforeChange: [populatePublishedAt],
    afterChange: [revalidateCourses],
    afterDelete: [revalidateCoursesDelete],
  },
  versions: {
    drafts: true,
    maxPerDoc: 10,
  },
}
