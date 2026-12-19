export type GoStatus = 'REQUESTED' | 'ASSIGNED' | 'PICKED_UP' | 'DELIVERED' | 'CANCELLED'

export interface GoOrder {
  id: number
  scheduledFor?: string | null
  discount?: number
  status: GoStatus
  vehicleType: string
  pickupAddress: string
  pickupLat: number
  pickupLng: number
  dropAddress: string
  dropLat: number
  dropLng: number
  stops?: { address: string; latitude: number; longitude: number }[]
  itemDescription?: string | null
  receiverName: string
  receiverPhone: string
  distanceKm: number
  fare: number
  paymentMode: string
  deliveryCode?: string | null
  customerPhone: string
  driverName?: string | null
  driverPhone?: string | null
  driverLat?: number | null
  driverLng?: number | null
  driverLocationAt?: string | null
  createdAt: string
  assignedAt?: string | null
  pickedUpAt?: string | null
  deliveredAt?: string | null
  cancelReason?: string | null
  rating?: number | null
  vehicleNumber?: string | null
  driverRating?: number | null
  driverRatingCount?: number | null
  customerRating?: number | null
}

export interface GoSettlement { id: number; amount: number; reference?: string | null; note?: string | null; createdAt: string }
export interface GoEarnings {
  today: number; week: number; month: number; total: number; trips: number; averageRating?: number | null; ratings: number; recent: GoOrder[]
  commission: number; net: number; settled: number; due: number; settlements: GoSettlement[]
}

export interface GoQuoteLine { vehicleType: string; distanceKm: number; fare: number; surge: number }
export interface GoFare { vehicleType: string; baseFare: number; perKm: number; minFare: number }
export interface GoDriverOption { id: number; name: string; phoneNumber: string; company: string }

export const goStatusLabels: Record<GoStatus, string> = {
  REQUESTED: 'Finding a driver',
  ASSIGNED: 'Driver on the way to pickup',
  PICKED_UP: 'On the way to drop',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

export const goVehicleLabels: Record<string, string> = { BIKE: 'Bike', AUTO: 'Auto', MINI_TRUCK: 'Mini truck' }
export const money = (value: number) => `₹${Number(value).toFixed(0)}`

export interface GoPlace { id: number; label: string; address: string; lat: number; lng: number }
export interface GoProfile {
  phoneNumber: string; email?: string | null; fullName?: string | null; photoUrl?: string | null
  emergencyName?: string | null; emergencyPhone?: string | null; complete: boolean; places: GoPlace[]
}

export type AvailableJob = {
  id: number; vehicleType: string; pickupAddress: string; pickupLat: number; pickupLng: number
  dropAddress: string; dropLat: number; dropLng: number; itemDescription: string | null
  distanceKm: number; fare: number; youEarn: number; pickupDistanceKm: number | null
  paymentMode: string; createdAt: string
}

export type DriverProfile = {
  id: number; name: string; phone: string; email: string | null; vehicleType: string | null
  vehicleNumber: string | null; independent: boolean; online: boolean
  rating: number | null; ratingCount: number; trips: number
}
