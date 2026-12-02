'use client'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { BRAND_SHADES } from '@/fields/color'
import { getSlugFromTenantId } from '@/utilities/getSlugFromTenantId'
import { cn } from '@/utilities/ui'
import { FieldLabel, useDocumentInfo, useField } from '@payloadcms/ui'
import { mergeFieldStyles } from '@payloadcms/ui/shared'
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group'
import { ChevronDown } from 'lucide-react'
import { TextFieldClientProps } from 'payload'
import { ReactNode, useEffect, useState } from 'react'

const baseColors = ['transparent', 'white']
const brandColors = BRAND_SHADES.map((n) => `brand-${n}`)

export const colorName = (color: string) => {
  if (color === 'transparent') return 'Transparent'
  if (color === 'white') return 'White'
  return `Brand ${color.replace('brand-', '')}`
}

const checkerboard =
  'bg-center bg-[length:10px_10px] bg-[image:repeating-conic-gradient(#ddd_0%_25%,white_0%_50%)]'

export const swatchFill = (color: string) =>
  color === 'transparent' ? checkerboard : `bg-${color}`

export const ColorPicker = (props: TextFieldClientProps) => {
  const { path, field, readOnly } = props
  const { value, setValue, disabled } = useField<string>({ path })
  const tenantSlug = useTenantSlug()
  const [open, setOpen] = useState(false)

  const selected = value || 'transparent'

  return (
    <div className={cn('flex flex-col mb-6', tenantSlug)} style={mergeFieldStyles(field)}>
      <FieldLabel htmlFor={path} label={field.label} required={field.required} />
      <Popover open={open && Boolean(tenantSlug)} onOpenChange={setOpen}>
        <ColorTrigger
          id={path}
          selected={selected}
          showSwatch={Boolean(tenantSlug)}
          disabled={Boolean(readOnly || disabled)}
        />
        {/* Content portals to body, so it needs the tenant class again for the brand shades */}
        <PopoverContent
          align="start"
          className={cn(
            'w-auto p-3 rounded border-solid border-[var(--theme-elevation-250)] bg-[var(--theme-elevation-50)] text-[var(--theme-text)]',
            tenantSlug,
          )}
        >
          <SwatchPanel
            label={typeof field.label === 'string' ? field.label : 'Background color'}
            selected={selected}
            onPick={(color) => {
              setValue(color)
              setOpen(false)
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}

const ColorTrigger = ({
  id,
  selected,
  showSwatch,
  disabled,
}: {
  id: string
  selected: string
  showSwatch: boolean
  disabled: boolean
}) => (
  <PopoverTrigger
    id={id}
    type="button"
    disabled={disabled}
    className="flex items-center gap-2 w-44 max-w-full h-9 px-2.5 rounded border border-solid border-[var(--theme-elevation-250)] bg-[var(--theme-elevation-50)] text-[var(--theme-text)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
  >
    {showSwatch && (
      <span
        className={cn(
          'size-5 shrink-0 rounded border border-solid border-gray-500',
          swatchFill(selected),
        )}
      />
    )}
    <span className="flex-1 text-left">{colorName(selected)}</span>
    <ChevronDown className="size-4" aria-hidden="true" />
  </PopoverTrigger>
)

// Every block's picker and Layout header asks, so share one lookup per tenant
const tenantSlugs = new Map<number, Promise<string | null>>()

// Brand shades are CSS variables scoped to the tenant's class
export const useTenantSlug = () => {
  const { data } = useDocumentInfo()
  const tenantId: unknown = data?.tenant
  const [tenantSlug, setTenantSlug] = useState<string | null>(null)

  useEffect(() => {
    if (typeof tenantId !== 'number') return
    const lookup = tenantSlugs.get(tenantId) ?? getSlugFromTenantId(tenantId)
    tenantSlugs.set(tenantId, lookup)
    lookup.then(setTenantSlug)
  }, [tenantId])

  return tenantSlug
}

const SwatchPanel = ({
  label,
  selected,
  onPick,
}: {
  label: string
  selected: string
  onPick: (color: string) => void
}) => (
  <ToggleGroupPrimitive.Root
    type="single"
    role="radiogroup"
    aria-label={label}
    value={selected}
    // Radix sends '' when the selected swatch is clicked again
    onValueChange={(color) => onPick(color || selected)}
    className="flex items-start gap-3"
  >
    {baseColors.map((color) => (
      <div key={color} className="group flex flex-col items-center gap-1.5">
        <Swatch
          color={color}
          selected={color === selected}
          className="size-8 rounded border border-solid border-gray-500"
        />
        <SwatchLabel selected={color === selected}>{colorName(color)}</SwatchLabel>
      </div>
    ))}
    <div className="flex">
      {brandColors.map((color, index) => (
        <div key={color} className="group flex flex-col items-center gap-1.5">
          <Swatch
            color={color}
            selected={color === selected}
            className={cn('w-9 h-8 border-y border-x-0 border-solid border-gray-500', {
              'rounded-l border-l': index === 0,
              'rounded-r border-r': index === brandColors.length - 1,
            })}
          />
          <SwatchLabel selected={color === selected} className="w-9">
            {color.replace('brand-', '')}
          </SwatchLabel>
        </div>
      ))}
    </div>
  </ToggleGroupPrimitive.Root>
)

const Swatch = ({
  color,
  selected,
  className,
}: {
  color: string
  selected: boolean
  className: string
}) => (
  <ToggleGroupPrimitive.Item
    value={color}
    aria-label={colorName(color)}
    title={colorName(color)}
    // Box shadows, not ring-*: the admin has no Tailwind preflight, so ring utilities render nothing
    className={cn(
      'p-0 cursor-pointer outline-none focus-visible:relative focus-visible:z-10 focus-visible:shadow-[0_0_0_2px_var(--theme-elevation-50),0_0_0_4px_var(--theme-elevation-500)]',
      className,
      swatchFill(color),
      selected &&
        'relative z-10 shadow-[0_0_0_2px_var(--theme-elevation-50),0_0_0_4px_var(--theme-text)] focus-visible:shadow-[0_0_0_2px_var(--theme-elevation-50),0_0_0_4px_var(--theme-text)]',
    )}
  />
)

const SwatchLabel = ({
  selected,
  className,
  children,
}: {
  selected: boolean
  className?: string
  children: ReactNode
}) => (
  <span
    className={cn(
      'text-center text-xs',
      selected
        ? 'font-semibold text-[var(--theme-text)]'
        : 'text-[var(--theme-elevation-500)] group-hover:text-[var(--theme-text)] group-has-[:focus-visible]:text-[var(--theme-text)]',
      className,
    )}
  >
    {children}
  </span>
)
