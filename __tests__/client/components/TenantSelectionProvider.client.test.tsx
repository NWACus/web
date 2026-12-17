/**
 * A host with a parent domain, so a test can set a copy of the cookie on it.
 * @jest-environment-options {"url": "http://www.example.org/"}
 */
import {
  TenantSelectionProviderClient,
  useTenantSelection,
} from '@/providers/TenantSelectionProvider/index.client'
import { act, render } from '@testing-library/react'

const mockRouter = { refresh: jest.fn() }
jest.mock('next/navigation.js', () => ({ useRouter: () => mockRouter }))

let mockUser: { id: number } | null = null
const mockConfig = { serverURL: '', routes: { api: '/api' } }
jest.mock('@payloadcms/ui', () => ({
  toast: { error: jest.fn() },
  useAuth: () => ({ user: mockUser }),
  useConfig: () => ({ config: mockConfig }),
}))

const nwac = { id: 1, label: 'NWAC', value: 'nwac' }
const sac = { id: 2, label: 'SAC', value: 'sac' }

const originalFetch = global.fetch
const mockFetch = jest.fn()

const respondWith = (...options: { id: number; label: string; value: string }[]) =>
  mockFetch.mockImplementation(async () => ({
    json: async () => ({
      docs: options.map(({ id, label, value }) => ({ id, name: label, slug: value })),
    }),
  }))

const setCookie = (slug: string) => {
  document.cookie = `payload-tenant=${slug}; path=/`
}

const tenantCookies = () =>
  document.cookie
    .split('; ')
    .filter((pair) => pair.startsWith('payload-tenant='))
    .map((pair) => pair.slice('payload-tenant='.length))

const clearAllTenantCookies = () => {
  for (const attributes of ['path=/', 'path=/admin', 'path=/; domain=example.org']) {
    document.cookie = `payload-tenant=; ${attributes}; max-age=0`
  }
}

// Several separate flushes, so a fetch that schedules another fetch would keep counting up.
const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5))
    })
  }
}

const Options = () => (
  <p>
    {useTenantSelection()
      .options.map((o) => o.value)
      .join(',')}
  </p>
)

const tree = (initialValue: string | undefined, options = [nwac, sac]) => (
  <TenantSelectionProviderClient
    initialTenantOptions={options}
    initialValue={initialValue}
    tenantsCollectionSlug="tenants"
  >
    <Options />
  </TenantSelectionProviderClient>
)

describe('TenantSelectionProviderClient', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/')
    clearAllTenantCookies()
    mockUser = { id: 1 }
    mockRouter.refresh.mockReset()
    mockFetch.mockReset()
    respondWith(nwac, sac)
    global.fetch = mockFetch
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  it('does not fetch when the cookie matches', async () => {
    setCookie('nwac')
    render(tree('nwac'))
    await settle()

    expect(mockFetch).not.toHaveBeenCalled()
  })

  it.each([
    ['differs', 'sac'],
    ['is missing', ''],
  ])('fetches once when the cookie %s', async (_name, cookie) => {
    if (cookie) setCookie(cookie)
    render(tree('nwac'))
    await settle()

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(mockRouter.refresh).not.toHaveBeenCalled()
  })

  it('sets the cookie when the user has a single center', async () => {
    respondWith(nwac)
    render(tree('nwac', [nwac]))
    await settle()

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(document.cookie).toContain('payload-tenant=nwac')
  })

  it('fetches once on login, even with a mismatched cookie', async () => {
    mockUser = null
    setCookie('nwac')
    const { rerender, container } = render(tree('nwac', []))
    await settle()
    expect(mockFetch).not.toHaveBeenCalled()

    mockUser = { id: 1 }
    setCookie('sac')
    rerender(tree('nwac', []))
    await settle()

    expect(mockFetch).toHaveBeenCalledTimes(1)
    expect(container.querySelector('p')?.textContent).toBe('nwac,sac')
  })

  it('clears the options and cookie and refreshes once on logout', async () => {
    setCookie('nwac')
    const { rerender, container } = render(tree('nwac'))
    await settle()

    mockUser = null
    rerender(tree('nwac'))
    await settle()

    expect(container.querySelector('p')?.textContent).toBe('')
    expect(document.cookie).not.toContain('payload-tenant')
    expect(mockRouter.refresh).toHaveBeenCalledTimes(1)
    expect(mockFetch).not.toHaveBeenCalled()
  })

  describe('center ids', () => {
    let selection: ReturnType<typeof useTenantSelection> | undefined
    const Probe = () => {
      selection = useTenantSelection()
      return null
    }
    const probeTree = (options: (typeof nwac)[]) => (
      <TenantSelectionProviderClient
        initialTenantOptions={options}
        initialValue="nwac"
        tenantsCollectionSlug="tenants"
      >
        <Probe />
      </TenantSelectionProviderClient>
    )

    it('are kept when the options are fetched again', async () => {
      setCookie('nwac')
      render(probeTree([]))
      await act(async () => selection?.syncTenants())

      expect(selection?.options).toEqual([nwac, sac])
    })

    it('survive a rename', async () => {
      // Never resolves, so the options are the renamed ones and not a fresh fetch
      mockFetch.mockImplementation(() => new Promise(() => {}))
      setCookie('nwac')
      render(probeTree([nwac, sac]))
      act(() => selection?.updateTenants({ slug: 'sac', label: 'Sierra' }))

      expect(selection?.options).toEqual([nwac, { id: 2, label: 'Sierra', value: 'sac' }])
    })
  })

  describe('with two copies of the cookie', () => {
    it.each([
      ['at a longer path', 'path=/admin'],
      ['on the parent domain', 'path=/; domain=example.org'],
    ])('expires a copy %s and keeps the server value', async (_name, attributes) => {
      window.history.pushState({}, '', '/admin/analytics')
      document.cookie = `payload-tenant=sac; ${attributes}`
      setCookie('nwac')
      expect(tenantCookies()).toHaveLength(2)

      render(tree('nwac'))
      await settle()

      expect(tenantCookies()).toEqual(['nwac'])
      expect(mockFetch).not.toHaveBeenCalled()
      expect(mockRouter.refresh).not.toHaveBeenCalled()
    })

    it('expires both and refreshes when the server kept neither', async () => {
      window.history.pushState({}, '', '/admin/analytics')
      document.cookie = 'payload-tenant=gone; path=/admin'
      setCookie('also-gone')

      render(tree(undefined))
      await settle()

      expect(tenantCookies()).toEqual([])
      expect(mockRouter.refresh).toHaveBeenCalledTimes(1)
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })
})
