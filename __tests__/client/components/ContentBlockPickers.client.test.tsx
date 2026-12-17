import { ColumnLayoutManager } from '@/blocks/Content/components/ColumnLayoutManager'
import { ColorPicker } from '@/components/ColorPicker'
import { ColumnLayoutPicker } from '@/components/ColumnLayoutPicker'
import { LayoutSummaryLabel } from '@/components/LayoutSummaryLabel'
import { VerticalAlignmentPicker } from '@/components/VerticalAlignmentPicker'
import type { TenantOption } from '@/providers/TenantSelectionProvider/index.client'
import '@testing-library/jest-dom'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ClientField, SelectFieldClientProps, TextFieldClientProps } from 'payload'

const mockSetValue = jest.fn()
const mockDispatchFields = jest.fn()
const mockForm = {
  addFieldRow: jest.fn(),
  dispatchFields: mockDispatchFields,
  setModified: jest.fn(),
  disabled: false,
}
const mockFieldValues = new Map<string, unknown>()
const mockTenantSelection: { selectedTenantSlug: string | undefined; options: TenantOption[] } = {
  selectedTenantSlug: 'nwac',
  options: [
    { id: 1, label: 'NWAC', value: 'nwac' },
    { id: 2, label: 'SAC', value: 'sac' },
  ],
}
// `data` is the saved document: null until a new document's first save
const mockDocumentInfo: { data: { tenant: unknown } | null } = { data: null }

jest.mock('@payloadcms/ui', () => ({
  useField: ({ path }: { path: string }) => ({
    value: mockFieldValues.get(path),
    setValue: mockSetValue,
    showError: false,
    errorMessage: undefined,
  }),
  useForm: () => mockForm,
  useFormFields: <T,>(selector: (context: [Record<string, { value: unknown }>]) => T) =>
    selector([Object.fromEntries([...mockFieldValues].map(([path, value]) => [path, { value }]))]),
  useDocumentInfo: () => mockDocumentInfo,
  FieldLabel: ({ label }: { label: string }) => <span>{label}</span>,
}))

jest.mock('@payloadcms/ui/shared', () => ({
  mergeFieldStyles: () => ({}),
}))

jest.mock('../../../src/providers/TenantSelectionProvider/index.client', () => ({
  useTenantSelection: () => mockTenantSelection,
}))

const layoutProps: SelectFieldClientProps = {
  path: 'layout.0.layout',
  field: { name: 'layout', label: 'Column layout', type: 'select', options: [], required: true },
}

const alignmentProps: SelectFieldClientProps = {
  path: 'layout.0.verticalAlignment',
  field: {
    name: 'verticalAlignment',
    label: 'Vertical alignment',
    type: 'select',
    options: [],
    required: true,
  },
}

const colorProps: TextFieldClientProps = {
  path: 'layout.0.backgroundColor',
  field: { name: 'backgroundColor', label: 'Background color', type: 'text', required: true },
}

beforeEach(() => {
  jest.clearAllMocks()
  mockForm.disabled = false
  mockFieldValues.clear()
  mockTenantSelection.selectedTenantSlug = 'nwac'
  mockDocumentInfo.data = null
})

describe('ColumnLayoutManager', () => {
  const renderAdder = () =>
    render(
      <ColumnLayoutManager
        path="layout.0.columnLayoutManager"
        schemaPath="pages.layout.content.columnLayoutManager"
        field={{ name: 'columnLayoutManager', type: 'ui', admin: {} }}
      />,
    )

  it.each([
    ['a column was added', 2, '1_1', '2_11'],
    ['a column was removed', 1, '2_21', '1_1'],
    ['the layout is missing', 3, null, '3_111'],
  ])('picks a matching layout when %s', (_, columns, layout, expected) => {
    mockFieldValues.set('layout.0.columns', columns)
    mockFieldValues.set('layout.0.layout', layout)
    renderAdder()

    expect(mockDispatchFields).toHaveBeenCalledWith(
      expect.objectContaining({ path: 'layout.0.layout', value: expected, valid: true }),
    )
  })

  it('keeps a layout that matches the column count', () => {
    mockFieldValues.set('layout.0.columns', 2)
    mockFieldValues.set('layout.0.layout', '2_12')
    renderAdder()

    expect(mockDispatchFields).not.toHaveBeenCalled()
  })

  it('leaves a read-only form alone', () => {
    mockForm.disabled = true
    mockFieldValues.set('layout.0.columns', 2)
    mockFieldValues.set('layout.0.layout', '1_1')
    renderAdder()

    expect(mockDispatchFields).not.toHaveBeenCalled()
  })
})

describe('ColumnLayoutPicker', () => {
  it('labels each layout by its desktop widths', () => {
    mockFieldValues.set('layout.0.columns', 2)
    mockFieldValues.set('layout.0.layout', '2_11')
    render(<ColumnLayoutPicker {...layoutProps} />)

    expect(screen.getAllByRole('radio').map((el) => el.textContent)).toEqual(['1:1', '2:1', '1:2'])
  })

  it('stores the value whose digits match the chosen widths', () => {
    mockFieldValues.set('layout.0.columns', 2)
    mockFieldValues.set('layout.0.layout', '2_11')
    render(<ColumnLayoutPicker {...layoutProps} />)

    fireEvent.click(screen.getByRole('radio', { name: '2:1 column widths' }))
    expect(mockSetValue).toHaveBeenCalledWith('2_21')
  })

  it('renders nothing for a single column', () => {
    mockFieldValues.set('layout.0.columns', 1)
    mockFieldValues.set('layout.0.layout', '1_1')
    const { container } = render(<ColumnLayoutPicker {...layoutProps} />)

    expect(container).toBeEmptyDOMElement()
  })
})

describe('VerticalAlignmentPicker', () => {
  it('sets the chosen alignment', () => {
    mockFieldValues.set('layout.0.columns', 2)
    mockFieldValues.set('layout.0.verticalAlignment', 'top')
    render(<VerticalAlignmentPicker {...alignmentProps} />)

    expect(screen.getByRole('radio', { name: 'Align top' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Align middle' }))
    expect(mockSetValue).toHaveBeenCalledWith('middle')
  })

  it('renders nothing for a single column', () => {
    mockFieldValues.set('layout.0.columns', 1)
    const { container } = render(<VerticalAlignmentPicker {...alignmentProps} />)

    expect(container).toBeEmptyDOMElement()
  })
})

describe('read-only pickers', () => {
  it('disables every control', () => {
    mockFieldValues.set('layout.0.columns', 2)
    mockFieldValues.set('layout.0.layout', '2_11')
    render(
      <>
        <ColumnLayoutPicker {...layoutProps} readOnly />
        <VerticalAlignmentPicker {...alignmentProps} readOnly />
        <ColorPicker {...colorProps} readOnly />
      </>,
    )

    const controls = [...screen.getAllByRole('radio'), ...screen.getAllByRole('button')]
    expect(controls).toHaveLength(8)
    controls.forEach((control) => expect(control).toBeDisabled())
  })
})

describe('ColorPicker', () => {
  it('moves between swatches with the arrow keys', async () => {
    mockFieldValues.set('layout.0.backgroundColor', 'brand-300')
    render(<ColorPicker {...colorProps} />)
    fireEvent.click(screen.getByRole('button', { name: /Brand 300/ }))

    const current = await screen.findByRole('radio', { name: 'Brand 300' })
    current.focus()
    fireEvent.keyDown(current, { key: 'ArrowRight' })
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Brand 400' })).toHaveFocus())
  })

  it('shows the current color and picks a new one from the dropdown', async () => {
    mockFieldValues.set('layout.0.backgroundColor', 'brand-300')
    render(<ColorPicker {...colorProps} />)

    const trigger = screen.getByRole('button', { name: /Brand 300/ })
    fireEvent.click(trigger)

    const option = await screen.findByRole('radio', { name: 'Brand 500' })
    expect(screen.getByRole('radio', { name: 'Brand 300' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(option)
    expect(mockSetValue).toHaveBeenCalledWith('brand-500')
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  })

  it('closes on Escape', async () => {
    render(<ColorPicker {...colorProps} />)

    fireEvent.click(screen.getByRole('button', { name: /Transparent/ }))
    await screen.findByRole('radiogroup')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  })

  it("opens with the selected center's shades on a document that was never saved", async () => {
    mockTenantSelection.selectedTenantSlug = 'sac'
    render(<ColorPicker {...colorProps} />)

    const trigger = screen.getByRole('button', { name: /Transparent/ })
    expect(trigger.querySelector('span.shrink-0')).toBeInTheDocument()
    fireEvent.click(trigger)

    // The popover portals to body, so it carries the center's class itself
    const panel = await screen.findByRole('radiogroup')
    expect(panel.closest('.sac')).toBeInTheDocument()
  })

  it.each([
    ['its id', 2],
    ['the populated center', { id: 2, slug: 'sac' }],
  ])(
    "uses a saved document's own center, read from %s, before the selector catches up",
    async (_, tenant) => {
      mockDocumentInfo.data = { tenant }
      const { container } = render(<ColorPicker {...colorProps} />)

      expect(container.querySelector('.sac button')).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: /Transparent/ }))

      const panel = await screen.findByRole('radiogroup')
      expect(panel.closest('.sac')).toBeInTheDocument()
      expect(panel.closest('.nwac')).not.toBeInTheDocument()
    },
  )

  it("falls back to the selected center when the saved one isn't among the options", () => {
    mockDocumentInfo.data = { tenant: 99 }
    const { container } = render(<ColorPicker {...colorProps} />)

    expect(container.querySelector('.nwac button')).toBeInTheDocument()
  })

  it('stays closed, with no swatch, while no center is selected', () => {
    mockTenantSelection.selectedTenantSlug = undefined
    render(<ColorPicker {...colorProps} />)

    const trigger = screen.getByRole('button', { name: /Transparent/ })
    expect(trigger.querySelector('span.shrink-0')).not.toBeInTheDocument()
    fireEvent.click(trigger)

    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument()
  })
})

describe('LayoutSummaryLabel', () => {
  const contentFields: ClientField[] = [
    {
      type: 'row',
      fields: [
        { name: 'backgroundColor', type: 'text' },
        {
          name: 'layout',
          type: 'select',
          options: [
            { label: 'full', value: '1_1' },
            { label: '2:1', value: '2_21' },
          ],
        },
        {
          name: 'verticalAlignment',
          type: 'select',
          options: [
            { label: 'Top', value: 'top' },
            { label: 'Middle', value: 'middle' },
          ],
        },
      ],
    },
  ]
  const imageTextFields: ClientField[] = [
    { name: 'backgroundColor', type: 'text' },
    {
      name: 'imageLayout',
      type: 'radio',
      options: [
        { label: 'Image left, text right', value: 'left' },
        { label: 'Text left, Image right', value: 'right' },
      ],
    },
    { name: 'textWrap', type: 'checkbox' },
  ]
  const galleryFields: ClientField[] = [
    {
      type: 'row',
      fields: [
        {
          name: 'layout',
          type: 'select',
          options: [
            { label: 'Grid', value: 'grid' },
            { label: 'Masonry', value: 'masonry' },
          ],
        },
        { name: 'columns', type: 'select', options: [{ label: '3', value: '3' }] },
      ],
    },
  ]

  const renderLabel = (fields: ClientField[]) =>
    render(
      <LayoutSummaryLabel
        path="layout.0._index-2"
        field={{ type: 'collapsible', label: 'Layout', fields }}
      />,
    )

  it('summarizes the Content block in field order', () => {
    mockFieldValues.set('layout.0.backgroundColor', 'brand-500')
    mockFieldValues.set('layout.0.layout', '2_21')
    mockFieldValues.set('layout.0.verticalAlignment', 'middle')
    renderLabel(contentFields)

    expect(screen.getByText('· Brand 500 · 2:1 · Middle aligned')).toBeInTheDocument()
  })

  it('shows each setting as a chip with its swatch or icon', () => {
    mockFieldValues.set('layout.0.backgroundColor', 'brand-500')
    mockFieldValues.set('layout.0.layout', '2_21')
    mockFieldValues.set('layout.0.verticalAlignment', 'middle')
    const { container } = renderLabel(contentFields)

    expect(screen.getByText('Brand 500')).toBeInTheDocument()
    expect(screen.getByText('2:1')).toBeInTheDocument()
    expect(screen.getByText('Middle aligned')).toBeInTheDocument()
    expect(container.querySelector('.nwac .bg-brand-500')).toBeInTheDocument()
    expect(container.querySelectorAll('svg')).toHaveLength(3)
  })

  it("scopes the color swatch to a saved document's own center", () => {
    mockDocumentInfo.data = { tenant: 2 }
    mockFieldValues.set('layout.0.backgroundColor', 'brand-500')
    const { container } = renderLabel(contentFields)

    expect(container.querySelector('.sac .bg-brand-500')).toBeInTheDocument()
    expect(container.querySelector('.nwac')).not.toBeInTheDocument()
  })

  it('leaves out the color swatch while no center is selected', () => {
    mockTenantSelection.selectedTenantSlug = undefined
    mockFieldValues.set('layout.0.backgroundColor', 'brand-500')
    const { container } = renderLabel(contentFields)

    expect(screen.getByText('Brand 500')).toBeInTheDocument()
    expect(container.querySelector('.bg-brand-500')).not.toBeInTheDocument()
  })

  it('leaves out vertical alignment for a single column', () => {
    mockFieldValues.set('layout.0.backgroundColor', 'transparent')
    mockFieldValues.set('layout.0.layout', '1_1')
    mockFieldValues.set('layout.0.verticalAlignment', 'top')
    renderLabel(contentFields)

    expect(screen.getByText('· Transparent · 1 column')).toBeInTheDocument()
  })

  it("shows each of a block's own options", () => {
    mockFieldValues.set('layout.0.backgroundColor', 'white')
    mockFieldValues.set('layout.0.imageLayout', 'right')
    mockFieldValues.set('layout.0.textWrap', true)
    renderLabel(imageTextFields)

    expect(screen.getByText('· White · Image right · Text wraps')).toBeInTheDocument()
  })

  it('names option values for fields without a custom summary', () => {
    mockFieldValues.set('layout.0.layout', 'masonry')
    mockFieldValues.set('layout.0.columns', '3')
    renderLabel(galleryFields)

    expect(screen.getByText('· Masonry · 3 columns')).toBeInTheDocument()
  })

  it("shows a Header's full-width color only when it's ticked", () => {
    const headerFields: ClientField[] = [
      { name: 'backgroundColor', type: 'text' },
      { name: 'fullWidthColor', type: 'checkbox' },
    ]
    mockFieldValues.set('layout.0.backgroundColor', 'brand-200')
    mockFieldValues.set('layout.0.fullWidthColor', true)
    const { unmount } = renderLabel(headerFields)
    expect(screen.getByText('· Brand 200 · Full width')).toBeInTheDocument()
    unmount()

    mockFieldValues.set('layout.0.fullWidthColor', false)
    renderLabel(headerFields)
    expect(screen.getByText('· Brand 200')).toBeInTheDocument()
  })

  it('shows just the title when nothing is set', () => {
    renderLabel(galleryFields)

    expect(screen.getByText('Layout')).toBeInTheDocument()
    expect(screen.queryByText(/·/)).not.toBeInTheDocument()
  })
})
