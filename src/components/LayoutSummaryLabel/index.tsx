'use client'

import { colorName, swatchFill } from '@/components/ColorPicker'
import { ColumnsIcon } from '@/components/ColumnLayoutPicker/icons'
import { layoutOptions } from '@/components/ColumnLayoutPicker/layouts'
import { alignmentOptions } from '@/components/VerticalAlignmentPicker'
import { useTenantSelection } from '@/providers/TenantSelectionProvider/index.client'
import { cn } from '@/utilities/ui'
import { useFormFields } from '@payloadcms/ui'
import { AlignCenter, AlignLeft, AlignRight, SlidersHorizontal } from 'lucide-react'
import type { ClientField, CollapsibleFieldLabelClientComponent } from 'payload'
import type { ReactNode } from 'react'

type NamedField = Extract<ClientField, { name: string }>
type Summarize = (value: unknown, field: NamedField, values: Record<string, unknown>) => unknown
type Part = { name: string; value: string; text: string }

// Content block column layouts look like `2_21`; Gallery uses `layout` for grid or masonry
const isColumnLayout = (value: unknown): value is string =>
  typeof value === 'string' && /^\d_\d+$/.test(value)

const layoutName = (layout: string) => {
  const parts = layout.split('_')[1]
  return parts === '1' ? '1 column' : parts.split('').join(':')
}

const optionLabel = (field: NamedField, value: unknown) => {
  if (!('options' in field)) return undefined
  const option = field.options.find((opt) =>
    typeof opt === 'string' ? opt === value : opt.value === value,
  )
  if (typeof option === 'string') return option
  return typeof option?.label === 'string' ? option.label : undefined
}

// Fields whose option labels would be vague on their own; anything else shows its option label
const summaries: Record<string, Summarize> = {
  backgroundColor: (value) => colorName(typeof value === 'string' && value ? value : 'transparent'),
  layout: (value, field) => (isColumnLayout(value) ? layoutName(value) : optionLabel(field, value)),
  verticalAlignment: (value, field, values) =>
    isColumnLayout(values.layout) &&
    !values.layout.startsWith('1_') &&
    (value === 'equal-height' ? 'Equal height' : `${optionLabel(field, value) ?? 'Top'} aligned`),
  alignContent: (value) => typeof value === 'string' && `Aligned ${value}`,
  fullWidthColor: (value) => value === true && 'Full width',
  imageLayout: (value) => typeof value === 'string' && `Image ${value}`,
  textWrap: (value) => value === true && 'Text wraps',
  columns: (value) => value && `${value} columns`,
}

const contentAlignIcons: Record<string, typeof AlignLeft> = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
}

const partIcon = ({ name, value }: Part, tenantSlug: string | undefined): ReactNode => {
  if (name === 'backgroundColor') {
    // Brand shades need the tenant's class, so skip the swatch until it's known
    if (!tenantSlug) return null
    const color = value || 'transparent'
    return (
      <span
        className={cn('size-3 rounded-sm border border-solid border-gray-500', swatchFill(color))}
      />
    )
  }
  if (name === 'layout') {
    const layout = layoutOptions.find((opt) => opt.value === value)
    return layout && <ColumnsIcon parts={layout.parts} className="size-4" />
  }
  if (name === 'verticalAlignment') {
    const Icon = alignmentOptions.find((opt) => opt.value === (value || 'top'))?.icon
    return Icon && <Icon className="size-3.5" aria-hidden="true" />
  }
  if (name === 'alignContent') {
    const Icon = contentAlignIcons[value]
    return Icon && <Icon className="size-3.5" aria-hidden="true" />
  }
  return null
}

// Separators no option value or label contains, so the selector can return one string
const FIELD_SEP = '\u001f'
const PART_SEP = '\u001e'

const namedFields = (fields: ClientField[]): NamedField[] =>
  fields.flatMap((field) => {
    if ('name' in field) return [field]
    return field.type === 'row' ? namedFields(field.fields) : []
  })

// Shows the group's settings, in field order, as chips that read as controls
export const LayoutSummaryLabel: CollapsibleFieldLabelClientComponent = ({ field, path }) => {
  // The collapsible's own path ends in an `_index-N` segment; its fields live on the block
  const blockPath = path?.split('.').slice(0, -1).join('.')
  const fieldPath = (name: string) => (blockPath ? `${blockPath}.${name}` : name)
  const fields = namedFields(field?.fields ?? [])
  const { selectedTenantSlug: tenantSlug } = useTenantSelection()

  // Selecting a string keeps unrelated form changes from re-rendering every block's label
  const encoded = useFormFields(([formFields]) => {
    const state = Object.fromEntries(fields.map((f) => [f.name, formFields[fieldPath(f.name)]]))
    const values = Object.fromEntries(fields.map((f) => [f.name, state[f.name]?.value]))

    return fields
      .filter((f) => state[f.name] && state[f.name].passesCondition !== false)
      .flatMap((f) => {
        const raw = values[f.name]
        const text = (summaries[f.name] ?? ((value) => optionLabel(f, value)))(raw, f, values)
        if (typeof text !== 'string' || text === '') return []
        return [[f.name, typeof raw === 'string' ? raw : '', text].join(FIELD_SEP)]
      })
      .join(PART_SEP)
  })

  const parts: Part[] = encoded
    ? encoded.split(PART_SEP).map((part) => {
        const [name = '', value = '', text = ''] = part.split(FIELD_SEP)
        return { name, value, text }
      })
    : []

  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', tenantSlug)}>
      <SlidersHorizontal className="size-4" aria-hidden="true" />
      <span className="mr-1">Layout</span>
      {parts.length > 0 && (
        <span className="sr-only"> · {parts.map((part) => part.text).join(' · ')}</span>
      )}
      {parts.map((part) => (
        <span
          key={part.name}
          aria-hidden="true"
          className="inline-flex items-center gap-1 h-6 px-2 rounded-full border border-solid border-[var(--theme-elevation-250)] bg-[var(--theme-elevation-0)] text-xs text-[var(--theme-text)]"
        >
          {partIcon(part, tenantSlug)}
          {part.text}
        </span>
      ))}
    </span>
  )
}
