import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

export type SkeletonProps = HTMLAttributes<HTMLDivElement> & {
  rounded?: 'md' | 'lg' | 'xl' | 'full'
}

const radii = {
  md: 'rounded-md',
  lg: 'rounded-lg',
  xl: 'rounded-xl',
  full: 'rounded-full',
}

export function Skeleton({
  className,
  rounded = 'md',
  ...props
}: SkeletonProps) {
  return (
    <div
      aria-hidden
      className={cn('animate-shimmer', radii[rounded], className)}
      {...props}
    />
  )
}
