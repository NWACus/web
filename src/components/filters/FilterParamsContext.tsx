'use client'

import { createContext, useCallback, useContext } from 'react'

const FilterParamsContext = createContext('')

/**
 * Prefixes the URL params of the filters and list inside it, so two filterable lists on one page
 * don't share `types`, `startDate` and the rest. The list endpoint still gets the plain names.
 */
export const FilterParamsProvider = ({
  prefix,
  children,
}: {
  prefix: string
  children: React.ReactNode
}) => <FilterParamsContext.Provider value={prefix}>{children}</FilterParamsContext.Provider>

/** The URL param a filter writes for `key`: `key` itself unless a provider sets a prefix. */
export const useFilterParamKey = () => {
  const prefix = useContext(FilterParamsContext)
  return useCallback((key: string) => `${prefix}${key}`, [prefix])
}
