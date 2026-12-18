import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { fetchMe, type MeUser } from '../api/me'

type MeContextValue = {
  me: MeUser | null
  loading: boolean
  hasPermission: (key: string) => boolean
  /** True when the user has any one of the keys. */
  hasAnyPermission: (keys: string | string[]) => boolean
  /** System admin: skips every permission check and alone hands out Admin roles. */
  isSystemAdmin: boolean
  canAccessAdminPortal: boolean
  refresh: () => Promise<void>
}

const MeContext = createContext<MeContextValue | null>(null)

export function MeProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<MeUser | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      setMe(await fetchMe())
    } catch {
      setMe(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo<MeContextValue>(() => {
    const keys = new Set(me?.permission_keys ?? [])
    const isSystemAdmin = Boolean(me?.is_system_admin)
    const hasPermission = (key: string) => isSystemAdmin || keys.has(key)
    return {
      me,
      loading,
      hasPermission,
      hasAnyPermission: (wanted: string | string[]) =>
        (Array.isArray(wanted) ? wanted : [wanted]).some(hasPermission),
      isSystemAdmin,
      canAccessAdminPortal: Boolean(me?.can_access_admin_portal),
      refresh,
    }
  }, [me, loading, refresh])

  return <MeContext.Provider value={value}>{children}</MeContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- hook lives beside its provider
export function useMe() {
  const value = useContext(MeContext)
  if (!value) {
    throw new Error('useMe must be used within MeProvider')
  }
  return value
}
