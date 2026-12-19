import { useState } from 'react'
import { Box, Card, CardContent, Chip, Pagination, Rating, Stack, Typography } from '@mui/material'
import { api } from '../../api'
import { goVehicleLabels, money, type GoEarnings, type GoOrder } from '../../go'
import { formatDateTime } from '../../utils'
import { EmptyState, ErrorState, LoadingBlock, useAsync } from '../../ui'

type PageResult = { content: GoOrder[]; totalPages: number; totalElements: number; number: number; size: number }

export default function TripsTab({ token }: { token: string }) {
  const [page, setPage] = useState(0)
  const earnings = useAsync(() => api.raw<GoEarnings>('GET', '/go/driver/earnings', undefined, token), [token])
  const trips = useAsync(() => api.raw<PageResult>('GET', '/go/driver/trips?page=' + page + '&size=20', undefined, token), [token, page])
  if (trips.error && !trips.data) return <ErrorState message={trips.error} onRetry={trips.reload} />
  if (!trips.data) return <LoadingBlock label="Loading trips…" />
  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {earnings.data?.trips ?? trips.data.totalElements} deliveries completed · {trips.data.totalElements} in history.
      </Typography>
      {trips.data.content.length === 0 && <EmptyState title="No deliveries yet" hint="Go online on Home to get your first request." />}
      {trips.data.content.map((o) => (
        <Card key={o.id} variant="outlined" sx={{ mb: 1.5, borderRadius: 3 }}><CardContent>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 800 }}>{money(o.fare)} <Typography component="span" variant="body2" color="text.secondary">· #{o.id}</Typography></Typography>
            <Chip size="small" label={goVehicleLabels[o.vehicleType] ?? o.vehicleType} />
          </Stack>
          <Typography variant="caption" color="text.secondary">{formatDateTime(o.deliveredAt ?? o.createdAt)} · {o.distanceKm} km</Typography>
          <Typography variant="body2" noWrap sx={{ mt: 0.5 }}>● {o.pickupAddress}</Typography>
          {(o.stops ?? []).map((stop, index) => <Typography key={index} variant="body2" noWrap>↳ Stop {index + 1}: {stop.address}</Typography>)}
          <Typography variant="body2" noWrap>▪ {o.dropAddress}</Typography>
          <Stack direction="row" spacing={2} sx={{ mt: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2">Customer rated you: {o.rating ? o.rating + '★' : '–'}</Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
              <Typography variant="body2">Rate customer</Typography>
              <Rating size="small" value={o.customerRating ?? null} readOnly={!!o.customerRating} onChange={(_, v) => { if (v) void api.raw('POST', '/go/driver/jobs/' + o.id + '/rate-customer', { rating: v }, token).then(trips.reload).catch(() => undefined) }} />
            </Stack>
          </Stack>
        </CardContent></Card>
      ))}
      {trips.data.totalPages > 1 && <Pagination count={trips.data.totalPages} page={page + 1} onChange={(_, value) => setPage(value - 1)} sx={{ display: 'flex', justifyContent: 'center', mt: 2 }} />}
    </Box>
  )
}
