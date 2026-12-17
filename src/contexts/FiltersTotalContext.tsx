'use client'

import { createContext, useContext, useState } from 'react'

/** Which search `total` counts results for, and whether the refetch for it failed. */
export type TotalCounts = { search: string; failed: boolean }

type FiltersTotalContextType = {
  total: number
  setTotal: (total: number) => void
  /** True while the list refetches for changed filters, so `total` still counts the old ones. */
  isUpdating: boolean
  setIsUpdating: (isUpdating: boolean) => void
  totalCounts: TotalCounts
  setTotalCounts: (totalCounts: TotalCounts) => void
}

const FiltersTotalContext = createContext<FiltersTotalContextType | undefined>(undefined)

type FiltersTotalProviderProps = {
  initialTotal: number
  /** The normalized search the server counted `initialTotal` for. */
  initialSearch?: string
  children: React.ReactNode
}

export const FiltersTotalProvider = ({
  initialTotal,
  initialSearch = '',
  children,
}: FiltersTotalProviderProps) => {
  const [total, setTotal] = useState(initialTotal)
  const [isUpdating, setIsUpdating] = useState(false)
  const [totalCounts, setTotalCounts] = useState<TotalCounts>({
    search: initialSearch,
    failed: false,
  })

  return (
    <FiltersTotalContext.Provider
      value={{ total, setTotal, isUpdating, setIsUpdating, totalCounts, setTotalCounts }}
    >
      {children}
    </FiltersTotalContext.Provider>
  )
}

export const useFiltersTotalContext = () => {
  const context = useContext(FiltersTotalContext)
  if (context === undefined) {
    throw new Error('useFiltersTotalContext must be used within a FiltersTotalProvider')
  }
  return context
}
