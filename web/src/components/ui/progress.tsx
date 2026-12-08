import * as React from 'react'
import * as ProgressPrimitive from '@radix-ui/react-progress'

export function Progress({ value = 0 }: { value?: number }) {
  return (
    <ProgressPrimitive.Root className="bar" value={value}>
      <ProgressPrimitive.Indicator
        style={{ width: value + '%', height: '100%', background: 'var(--ink)', borderRadius: 99, transition: 'width .25s ease' }}
      />
    </ProgressPrimitive.Root>
  )
}
