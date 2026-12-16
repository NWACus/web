import Link from 'next/link'

import type { Provider } from '@/payload-types'

import { courseTypesData } from '@/constants/courseTypes'
import { curriculaData } from '@/constants/curricula'
import { isValidFullUrl } from '@/utilities/validateUrl'
import { ExternalLink, Mail, Phone } from 'lucide-react'
import { AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion'

// Expands inline rather than in a modal: a fixed-position dialog centers on the whole
// auto-height embed iframe, which can land off-screen in the host page (#1162).
export const ProviderPreview = (props: { doc?: Provider }) => {
  const { doc } = props

  if (!doc) return null

  const { id, name, details, website, email, phone, courseTypes, curriculum } = doc

  const courseTypeLabels = courseTypes
    ?.map((ct) => courseTypesData.find((ctd) => ctd.value === ct)?.label)
    .filter(Boolean)

  const curriculumLabels = curriculum
    ?.map((c) => curriculaData.find((cd) => cd.value === c)?.label)
    .filter(Boolean)

  const validWebsite = website && isValidFullUrl(website) ? website : null

  return (
    <AccordionItem value={String(id)} className="border-none">
      <AccordionTrigger
        className="font-a3-body text-base font-normal justify-start gap-2 py-0.5 [&[data-state=open]>svg]:rotate-45"
        chevronClassName="h-3.5 w-3.5"
        icon="plus"
        iconPosition="left"
      >
        {name}
      </AccordionTrigger>
      <AccordionContent className="ml-1.5 mt-1 mb-2 pb-0 border-l pl-3.5 flex flex-col gap-2">
        {courseTypeLabels && courseTypeLabels.length > 0 && (
          <p>
            <span className="font-semibold">Offers:</span> {courseTypeLabels.join(', ')}
          </p>
        )}
        {curriculumLabels && curriculumLabels.length > 0 && (
          <p>
            <span className="font-semibold">Curriculum:</span> {curriculumLabels.join(', ')}
          </p>
        )}
        {details && <p className="leading-tight">{details}</p>}
        <div className="space-y-1">
          {email && (
            <a href={`mailto:${email}`} className="flex gap-1">
              <Mail className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
              <span className="break-all">{email}</span>
            </a>
          )}
          {phone && (
            <a href={`tel:${phone}`} className="flex gap-1">
              <Phone className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
              <span>{phone}</span>
            </a>
          )}
          {validWebsite && (
            <Link
              href={validWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="flex gap-1 text-blue-600 hover:text-blue-800 hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
              <span>Website</span>
            </Link>
          )}
        </div>
      </AccordionContent>
    </AccordionItem>
  )
}
