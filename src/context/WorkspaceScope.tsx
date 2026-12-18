import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { fetchAllActiveKitchens, type Kitchen } from '../api/organisation'

export type WorkspaceOption = {
  value: string
  label: string
}

type WorkspaceScopeValue = {
  kitchen: string
  setKitchen: (value: string) => void
  kitchenLabel: string
  kitchenOptions: WorkspaceOption[]
  kitchenUuid: string | null
  /** Every active kitchen (loaded once for the whole app). */
  kitchens: Kitchen[]
  /** False until the kitchen list has been asked for once. */
  kitchensReady: boolean
  refreshKitchens: () => Promise<void>
}

const WorkspaceScopeContext = createContext<WorkspaceScopeValue | null>(null)

export function WorkspaceScopeProvider({ children }: { children: ReactNode }) {
  const [kitchen, setKitchen] = useState('all')
  const [kitchenOptions, setKitchenOptions] = useState<WorkspaceOption[]>([
    { value: 'all', label: 'All kitchens' },
  ])
  const [uuidByCode, setUuidByCode] = useState<Record<string, string>>({})
  const [kitchens, setKitchens] = useState<Kitchen[]>([])
  const [kitchensReady, setKitchensReady] = useState(false)

  const refreshKitchens = useCallback(async () => {
    try {
      const rows = await fetchAllActiveKitchens()
      const map: Record<string, string> = {}
      const options: WorkspaceOption[] = [
        { value: 'all', label: 'All kitchens' },
        ...rows.map((row) => {
          const code = row.code.toLowerCase()
          map[code] = row.id
          map[row.id] = row.id
          return { value: code, label: row.name }
        }),
      ]
      setUuidByCode(map)
      setKitchens(rows)
      setKitchenOptions(options)
      setKitchen((current) => {
        if (current === 'all') {
          return rows[0]?.code.toLowerCase() ?? 'all'
        }
        const stillActive = rows.some(
          (row) => row.code.toLowerCase() === current || row.id === current,
        )
        if (stillActive) return current
        return rows[0]?.code.toLowerCase() ?? 'all'
      })
    } catch {
      /* keep last good list */
    } finally {
      setKitchensReady(true)
    }
  }, [])

  useEffect(() => {
    void refreshKitchens()
  }, [refreshKitchens])

  const value = useMemo<WorkspaceScopeValue>(() => {
    const kitchenLabel =
      kitchenOptions.find((item) => item.value === kitchen)?.label ?? 'Kitchen'

    return {
      kitchen,
      setKitchen,
      kitchenLabel,
      kitchenOptions,
      kitchenUuid:
        kitchen === 'all' ? null : (uuidByCode[kitchen] ?? null),
      kitchens,
      kitchensReady,
      refreshKitchens,
    }
  }, [kitchen, kitchenOptions, uuidByCode, kitchens, kitchensReady, refreshKitchens])

  return (
    <WorkspaceScopeContext.Provider value={value}>
      {children}
    </WorkspaceScopeContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- hook lives beside its provider
export function useWorkspaceScope() {
  const context = useContext(WorkspaceScopeContext)
  if (!context) {
    throw new Error('useWorkspaceScope must be used within WorkspaceScopeProvider')
  }
  return context
}
