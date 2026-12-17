import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material'

/** Always-visible "I'm a customer / I'm a driver" switch on the signed-out screens. */
export default function RoleSwitch({ driver, onChange }: { driver: boolean; onChange: (driver: boolean) => void }) {
  return (
    <Box sx={{ position: 'fixed', top: 10, left: 0, right: 0, display: 'flex', justifyContent: 'center', zIndex: 1300, pointerEvents: 'none' }}>
      <ToggleButtonGroup exclusive size="small" value={driver ? 'driver' : 'customer'} onChange={(_, v) => v && onChange(v === 'driver')} sx={{ bgcolor: 'background.paper', pointerEvents: 'auto', boxShadow: 2 }}>
        <ToggleButton value="customer" sx={{ px: 2.5 }}>I'm a customer</ToggleButton>
        <ToggleButton value="driver" sx={{ px: 2.5 }}>I'm a driver</ToggleButton>
      </ToggleButtonGroup>
    </Box>
  )
}
