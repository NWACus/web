import { accessByTenantRole } from '@/access/byTenantRole'
import { filterByTenant } from '@/access/filterByTenant'
import { BlogListBlock } from '@/blocks/BlogList/config'
import { DocumentBlock } from '@/blocks/Document/config'
import { EventListBlock } from '@/blocks/EventList/config'
import { EventTableBlock } from '@/blocks/EventTable/config'
import { FormEmbedBlock } from '@/blocks/FormEmbed/config'
import { GenericEmbedBlock } from '@/blocks/GenericEmbed/config'
import { HeaderLexicalBlock } from '@/blocks/Header/config'
import { MediaBlock } from '@/blocks/Media/config'
import { SingleBlogPostBlock } from '@/blocks/SingleBlogPost/config'
import { SingleEventBlock } from '@/blocks/SingleEvent/config'
import { SponsorsBlock } from '@/blocks/Sponsors/config'
import { VideoEmbedBlock } from '@/blocks/VideoEmbed/config'
import { DEFAULT_INLINE_BLOCKS } from '@/constants/defaultInlineBlocks'
import { eventTypesData } from '@/constants/eventTypes'
import { contentHashField } from '@/fields/contentHashField'
import { documentReferencesField } from '@/fields/documentReferencesField'
import { locationField } from '@/fields/location'
import { modeOfTravelField } from '@/fields/modeOfTravelField'
import { skillLevelField } from '@/fields/skillLevel'
import { slugField } from '@/fields/slug'
import { startAndEndDateField } from '@/fields/startAndEndDateField'
import { followedTimezoneAdmin } from '@/fields/startAndEndDateField/followedTimezoneAdmin'
import { tenantField } from '@/fields/tenantField'
import { titleField } from '@/fields/title'
import { populateDocumentReferences } from '@/hooks/populateDocumentReferences'
import { populatePublishedAt } from '@/hooks/populatePublishedAt'
import { syncReferenceCounts, syncReferenceCountsOnDelete } from '@/hooks/syncReferenceCounts'
import { validateEventDates } from '@/hooks/validateEventDates'
import { Course } from '@/payload-types'
import { getImageTypeFilter, getTenantFilter } from '@/utilities/collectionFilters'
import { TIMEZONE_OPTIONS } from '@/utilities/timezones'
import { validateExternalUrl } from '@/utilities/validateUrl'
import { MetaImageField } from '@payloadcms/plugin-seo/fields'
import {
  BlocksFeature,
  HorizontalRuleFeature,
  InlineToolbarFeature,
  lexicalEditor,
} from '@payloadcms/richtext-lexical'
import { CollectionConfig, DateField, ValidateOptions } from 'payload'
import { date } from 'payload/shared'
import { geocode } from './endpoints/geocode'
import { revalidateEvent, revalidateEventDelete } from './hooks/revalidateEvent'

export const Events: CollectionConfig = {
  slug: 'events',
  access: accessByTenantRole('events'),
  admin: {
    baseListFilter: filterByTenant,
    group: 'Events',
    defaultColumns: ['title', 'subtitle', 'featuredImage', 'startDate', 'updatedAt'],
    useAsTitle: 'title',
  },
  endpoints: [{ path: '/geocode', method: 'get', handler: geocode }],
  fields: [
    titleField(),
    {
      name: 'subtitle',
      type: 'text',
      admin: {
        description: 'Optional subtitle/tagline for the event',
      },
    },
    {
      name: 'description',
      type: 'textarea',
      maxLength: 200,
      admin: {
        description: 'Short description/summary for event previews.',
        components: {
          Description: '@/components/DescriptionWithCharCount#DescriptionWithCharCount',
        },
      },
    },
    startAndEndDateField({ defaultToCenterTimezone: true }),
    locationField(),
    MetaImageField({
      hasGenerateFn: true,
      relationTo: 'media',
      overrides: {
        admin: {
          allowCreate: true,
          description:
            'A large banner image displayed behind the event details at the top of the page',
        },
        name: 'featuredImage',
        label: 'Featured image',
      },
    }),
    {
      name: 'thumbnailImage',
      type: 'upload',
      relationTo: 'media',
      filterOptions: getImageTypeFilter,
    },
    {
      name: 'registrationUrl',
      type: 'text',
      admin: {
        description: 'External registration link',
      },
      validate: validateExternalUrl,
    },
    {
      name: 'externalEventUrl',
      type: 'text',
      admin: {
        description: 'Optional external landing page (takes precedence over event page)',
      },
      validate: validateExternalUrl,
    },
    {
      type: 'row',
      fields: [
        {
          name: 'registrationDeadline',
          type: 'date',
          timezone: {
            supportedTimezones: TIMEZONE_OPTIONS,
          },
          admin: {
            ...followedTimezoneAdmin,
            date: {
              pickerAppearance: 'dayAndTime',
            },
            description:
              'Registration cutoff. Timezone will always be set to the Start Date timezone.',
          },
          validate: (
            value,
            args: ValidateOptions<unknown, unknown, DateField, Date> & {
              siblingData: Partial<Course>
            },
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
      ],
    },
    skillLevelField(),
    {
      type: 'group',
      label: 'Landing Page Content',
      admin: {
        description:
          "Create page content for this event's landing page. This landing page will only be displayed if there is not an External Event URL.",
      },
      fields: [
        {
          name: 'content',
          label: '',
          type: 'richText',
          editor: lexicalEditor({
            features: ({ rootFeatures }) => {
              return [
                ...rootFeatures,
                BlocksFeature({
                  blocks: [
                    BlogListBlock,
                    DocumentBlock,
                    EventListBlock,
                    EventTableBlock,
                    GenericEmbedBlock,
                    FormEmbedBlock,
                    VideoEmbedBlock,
                    HeaderLexicalBlock,
                    MediaBlock,
                    SingleBlogPostBlock,
                    SingleEventBlock,
                    SponsorsBlock,
                  ],
                  inlineBlocks: DEFAULT_INLINE_BLOCKS,
                }),
                HorizontalRuleFeature(),
                InlineToolbarFeature(),
              ]
            },
          }),
        },
      ],
    },

    // Sidebar
    slugField('title', { autoGenerateFromDateField: 'startDate' }),
    {
      name: 'type',
      type: 'select',
      required: true,
      admin: {
        position: 'sidebar',
      },
      options: eventTypesData.map((eventType) => ({
        label: eventType.label,
        value: eventType.value,
      })),
    },
    {
      name: 'eventGroups',
      type: 'relationship',
      relationTo: 'eventGroups',
      hasMany: true,
      admin: {
        position: 'sidebar',
      },
      filterOptions: getTenantFilter,
    },
    {
      name: 'eventTags',
      type: 'relationship',
      relationTo: 'eventTags',
      hasMany: true,
      admin: {
        position: 'sidebar',
      },
      filterOptions: getTenantFilter,
    },
    modeOfTravelField(),
    tenantField(),
    documentReferencesField(),
    contentHashField(),
  ],
  hooks: {
    beforeValidate: [validateEventDates],
    beforeChange: [populatePublishedAt, populateDocumentReferences],
    afterChange: [revalidateEvent, syncReferenceCounts],
    afterDelete: [revalidateEventDelete, syncReferenceCountsOnDelete],
  },
  versions: {
    drafts: true,
    maxPerDoc: 10,
  },
}
