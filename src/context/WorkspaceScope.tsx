import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

export type WorkspaceOption = {
  value: string
  label: string
}

export const kitchenOptions: WorkspaceOption[] = [
  { value: 'all', label: 'All kitchens' },
  { value: 'main', label: 'Main Kitchen' },
  { value: 'annex', label: 'Annex Kitchen' },
]

type WorkspaceScopeValue = {
  kitchen: string
  setKitchen: (value: string) => void
  kitchenLabel: string
  kitchenOptions: WorkspaceOption[]
}

const WorkspaceScopeContext = createContext<WorkspaceScopeValue | null>(null)

export function WorkspaceScopeProvider({ children }: { children: ReactNode }) {
  const [kitchen, setKitchen] = useState('main')

  const value = useMemo<WorkspaceScopeValue>(() => {
    const kitchenLabel =
      kitchenOptions.find((item) => item.value === kitchen)?.label ?? 'Kitchen'

    return {
      kitchen,
      setKitchen,
      kitchenLabel,
      kitchenOptions,
    }
  }, [kitchen])

  return (
    <WorkspaceScopeContext.Provider value={value}>
      {children}
    </WorkspaceScopeContext.Provider>
  )
}

export function useWorkspaceScope() {
  const context = useContext(WorkspaceScopeContext)
  if (!context) {
    throw new Error('useWorkspaceScope must be used within WorkspaceScopeProvider')
  }
  return context
}
