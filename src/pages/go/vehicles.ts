import type { SvgIconComponent } from '@mui/icons-material'
import TwoWheelerRoundedIcon from '@mui/icons-material/TwoWheelerRounded'
import ElectricRickshawRoundedIcon from '@mui/icons-material/ElectricRickshawRounded'
import LocalShippingRoundedIcon from '@mui/icons-material/LocalShippingRounded'

export const vehicleInfo: Record<string, { label: string; blurb: string; kmh: number; Icon: SvgIconComponent }> = {
  BIKE: { label: 'Bike', blurb: 'Documents and small parcels', kmh: 25, Icon: TwoWheelerRoundedIcon },
  AUTO: { label: 'Auto', blurb: 'Boxes and medium loads', kmh: 20, Icon: ElectricRickshawRoundedIcon },
  MINI_TRUCK: { label: 'Mini truck', blurb: 'Furniture and bulk loads', kmh: 18, Icon: LocalShippingRoundedIcon },
}

/** Rough trip time: travel time at an average city speed plus a few minutes for the driver to reach pickup. */
export function etaMinutes(vehicleType: string, km: number) {
  const speed = vehicleInfo[vehicleType]?.kmh ?? 22
  return Math.max(8, Math.round((km / speed) * 60) + 8)
}

export function splitAddress(address: string) {
  const parts = address.split(',').map((part) => part.trim()).filter(Boolean)
  return { title: parts.slice(0, 2).join(', ') || address, sub: parts.slice(2, 5).join(', ') }
}

export function initials(name?: string | null) {
  return (name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('') || '?'
}
