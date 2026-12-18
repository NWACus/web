import type { Metadata, ResolvedMetadata } from 'next/types'

import { Breadcrumbs } from '@/components/Breadcrumbs/Breadcrumbs'
import { WidgetRouterHandler } from '@/components/NACWidget/WidgetRouterHandler.client'
import { getAvalancheCenterPlatforms } from '@/services/nac/nac'
import { isObservationId } from '@/utilities/isObservationId'
import { notFound } from 'next/navigation'
import NestedPage, { generateMetadata as nestedPageMetadata } from '../../[...segments]/page'
import SingleObservationPage from '../SingleObservationPage'

// Same caching as `[...segments]`, because this route also serves CMS pages
export const dynamic = 'force-static'
export const revalidate = 86400 // 24 hours. Next.js requires a static literal here

type Args = {
  params: Promise<PathArgs>
}

type PathArgs = {
  center: string
  id: string
}

// A page under the Observations nav tab lands here: Next.js prefers `[id]` over `[...segments]`
const nestedPageParams = ({ center, id }: PathArgs) =>
  Promise.resolve({ center, segments: ['observations', id] })

export default async function Page({ params }: Args) {
  const { center, id } = await params

  if (!isObservationId(id)) {
    return <NestedPage params={nestedPageParams({ center, id })} />
  }

  const avalancheCenterPlatforms = await getAvalancheCenterPlatforms(center)

  if (!avalancheCenterPlatforms.obs) {
    notFound()
  }

  return (
    <>
      <WidgetRouterHandler initialPath={`/observation/${id}`} widgetPageKey="single-observation" />
      <Breadcrumbs center={center} path={`/observations/${id}`} title="Field Observation" />
      <SingleObservationPage title="Field Observation" center={center} />
    </>
  )
}

export async function generateMetadata(
  { params }: Args,
  parent: Promise<ResolvedMetadata>,
): Promise<Metadata> {
  const { center, id } = await params

  if (!isObservationId(id)) {
    return nestedPageMetadata({ params: nestedPageParams({ center, id }) }, parent)
  }

  const parentMeta = await parent

  const parentTitle =
    parentMeta.title && typeof parentMeta.title !== 'string' && 'absolute' in parentMeta.title
      ? parentMeta.title.absolute
      : parentMeta.title

  const parentOg = parentMeta.openGraph

  return {
    title: `Field Observation | ${parentTitle}`,
    alternates: {
      canonical: `/observations/${id}`,
    },
    openGraph: {
      ...parentOg,
      title: `Field Observation | ${parentTitle}`,
      url: `/observations/${id}`,
    },
  }
}
