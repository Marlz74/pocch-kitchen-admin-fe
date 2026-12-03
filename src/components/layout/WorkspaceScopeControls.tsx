import { Select } from '../ui/Select'
import { useWorkspaceScope } from '../../context/WorkspaceScope'
import { cn } from '../../lib/cn'

export function WorkspaceScopeControls({
  className,
}: {
  className?: string
}) {
  const {
    branch,
    kitchen,
    setBranch,
    setKitchen,
    branchOptions,
    kitchenOptions,
  } = useWorkspaceScope()

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <Select
        label="Branch"
        value={branch}
        options={branchOptions}
        onChange={setBranch}
      />
      <Select
        label="Kitchen"
        value={kitchen}
        options={kitchenOptions}
        onChange={setKitchen}
      />
    </div>
  )
}
