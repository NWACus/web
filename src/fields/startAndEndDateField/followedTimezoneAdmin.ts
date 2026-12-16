import type { DateField } from 'payload'

/** Admin config for a date whose timezone always matches the start date's, so it shows the zone instead of a picker. */
export const followedTimezoneAdmin = {
  className: 'followed-timezone-field',
  components: {
    afterInput: ['@/fields/startAndEndDateField/components/FollowedTimezone#FollowedTimezone'],
  },
} satisfies DateField['admin']
