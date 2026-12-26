import { useState } from 'react'
import { cn } from '../../lib/utils'

interface BrandLogoProps {
  compact?: boolean
  className?: string
  inverted?: boolean
}

export function BrandLogo({ compact = false, className, inverted = false }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <div className={cn('flex items-center gap-2.5 min-w-0', className)}>
      {!imgFailed ? (
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg overflow-hidden border',
            inverted
              ? 'bg-white border-white/20'
              : 'bg-white border-slate-200 dark:border-slate-700'
          )}
        >
          <img
            src="https://www.legendaryone.in/logo.png"
            alt="Legendary One"
            className="h-6 w-6 object-contain"
            onError={() => setImgFailed(true)}
          />
        </div>
      ) : (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-cobalt-600 to-labteal-600 text-xs font-bold tracking-tight text-white shadow-sm">
          LO
        </div>
      )}
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div
            className={cn(
              'truncate text-sm font-bold tracking-tight',
              inverted ? 'text-white' : 'text-slate-900 dark:text-slate-100'
            )}
          >
            LEO TestLab
          </div>
          <div
            className={cn(
              'truncate text-[10px] font-medium tracking-wide uppercase',
              inverted ? 'text-slate-300' : 'text-labteal-700 dark:text-labteal-400'
            )}
          >
            Material Testing Admin
          </div>
        </div>
      )}
    </div>
  )
}
