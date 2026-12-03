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

export const branchOptions: WorkspaceOption[] = [
  { value: 'ph', label: 'Port Harcourt' },
  { value: 'abj', label: 'Abuja' },
]

export const kitchenOptions: WorkspaceOption[] = [
  { value: 'all', label: 'All kitchens' },
  { value: 'main', label: 'Main Kitchen' },
  { value: 'annex', label: 'Annex Kitchen' },
]

type WorkspaceScopeValue = {
  branch: string
  kitchen: string
  setBranch: (value: string) => void
  setKitchen: (value: string) => void
  branchLabel: string
  kitchenLabel: string
  branchOptions: WorkspaceOption[]
  kitchenOptions: WorkspaceOption[]
}

const WorkspaceScopeContext = createContext<WorkspaceScopeValue | null>(null)

export function WorkspaceScopeProvider({ children }: { children: ReactNode }) {
  const [branch, setBranch] = useState('ph')
  const [kitchen, setKitchen] = useState('main')

  const value = useMemo<WorkspaceScopeValue>(() => {
    const branchLabel =
      branchOptions.find((item) => item.value === branch)?.label ?? 'Branch'
    const kitchenLabel =
      kitchenOptions.find((item) => item.value === kitchen)?.label ?? 'Kitchen'

    return {
      branch,
      kitchen,
      setBranch,
      setKitchen,
      branchLabel,
      kitchenLabel,
      branchOptions,
      kitchenOptions,
    }
  }, [branch, kitchen])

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
