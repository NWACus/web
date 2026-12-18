import { BuiltInPage, Course, Page, Post, StationPage, Tenant } from '@/payload-types'

/**
 * Factory helpers that provide defaults for all required fields,
 * so tests only specify the fields they care about.
 */

export function buildBuiltInPage(fields: Partial<BuiltInPage>): BuiltInPage {
  return { id: 0, title: '', url: '', tenant: 0, updatedAt: '', createdAt: '', ...fields }
}

export function buildPage(fields: Partial<Page>): Page {
  return {
    id: 0,
    title: '',
    layout: [],
    slug: '',
    tenant: 0,
    updatedAt: '',
    createdAt: '',
    ...fields,
  }
}

export function buildTenant(fields: Partial<Tenant>): Tenant {
  return {
    id: 0,
    name: '',
    slug: 'dvac',
    provisioning: { status: 'complete', lastRunAt: '' },
    updatedAt: '',
    createdAt: '',
    ...fields,
  }
}

export function buildPost(fields: Partial<Post>): Post {
  return {
    id: 0,
    tenant: 0,
    title: '',
    content: {
      root: { type: 'root', children: [], direction: null, format: '', indent: 0, version: 1 },
    },
    slug: '',
    updatedAt: '',
    createdAt: '',
    ...fields,
  }
}

export function buildStationPage(fields: Partial<StationPage>): StationPage {
  return {
    id: 0,
    tenant: 0,
    displayName: '',
    slug: '',
    updatedAt: '',
    createdAt: '',
    ...fields,
  }
}

export function buildCourse(fields: Partial<Course>): Course {
  return {
    id: 0,
    title: '',
    startDate: '',
    startDate_tz: 'America/Los_Angeles',
    endDate_tz: 'America/Los_Angeles',
    registrationDeadline_tz: 'America/Los_Angeles',
    location: { placeName: '', state: 'WA' },
    courseType: 'rec-1',
    provider: 0,
    updatedAt: '',
    createdAt: '',
    ...fields,
  }
}
