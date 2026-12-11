import { cn } from '../lib/utils'

export type IconName =
  | 'grid' | 'clock' | 'folder' | 'star' | 'trash' | 'plus' | 'search' | 'chevron'
  | 'x' | 'upload' | 'check' | 'left' | 'right' | 'open' | 'inbox' | 'tag' | 'pencil' | 'cloud'

export function Icon({ name, className = 'i' }: { name: IconName; className?: string }) {
  return (
    <svg className={cn('i', className)} viewBox="0 0 20 20" aria-hidden="true">
      <use href={'#i-' + name} />
    </svg>
  )
}
