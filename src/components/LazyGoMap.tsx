import { lazy, Suspense } from 'react'
import { Box, Skeleton } from '@mui/material'
import type { ComponentProps } from 'react'

const GoMapInner = lazy(() => import('./GoMap'))

/** Loads the map library only on screens that show a map. */
export default function LazyGoMap(props: ComponentProps<typeof GoMapInner>) {
  return (
    <Suspense fallback={<Box sx={{ height: props.height ?? 340 }}><Skeleton variant="rectangular" width="100%" height="100%" /></Box>}>
      <GoMapInner {...props} />
    </Suspense>
  )
}
