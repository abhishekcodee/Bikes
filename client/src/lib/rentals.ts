export type RentalCategory = 'sports' | 'cruiser' | 'adventure' | 'scooter' | 'commuter'
export type BookingStatus = 'requested' | 'accepted' | 'confirmed' | 'active' | 'completed' | 'rejected' | 'cancelled' | 'expired'

export const CATEGORY_LABEL: Record<RentalCategory, string> = {
  sports: 'Sports', cruiser: 'Cruiser', adventure: 'Adventure', scooter: 'Scooter', commuter: 'Commuter',
}

export interface RentalImage { id: string; url: string }
export interface RentalHost {
  name: string | null; type: 'individual' | 'business' | null; about: string | null; since: string
  emailVerified: boolean; mobileVerified: boolean; completedRentals: number; listings: number
}
export interface RentalBike {
  id: string; brand: string; model: string; year: number; category: RentalCategory; categoryLabel: string
  engineCc: number; fuelType: string; transmission: 'manual' | 'automatic'; power: string | null
  mileageKmpl: number | null; odometerKm: number | null; helmetsIncluded: number; features: string[]; description: string | null
  city: string; area: string; priceHour: number; priceDay: number; priceWeek: number; deposit: number
  kmLimitDay: number | null; extraKmCharge: number | null; minHours: number
  availableFrom: string; availableUntil: string | null; status: 'pending' | 'approved' | 'rejected'; isPaused: boolean
  images: RentalImage[]; catalogueSlug: string | null; registryVerified: boolean; availableNow: boolean; busyUntil: string | null
  host: RentalHost; createdAt: string
  // owner / admin only
  ownerId?: string; registrationNumber?: string; pickupAddress?: string; pinCode?: string; modelId?: string | null
  applicationId?: string | null; adminRemarks?: string | null; reviewedAt?: string | null
  openRequests?: number; completedRentals?: number; owner?: { name: string; email: string }
}

export interface Quote {
  actualHours: number; billedHours: number; minHoursApplied: boolean; lines: { label: string; amount: number }[]
  rental: number; serviceFee: number; serviceFeePct: number; deposit: number; total: number
}

export interface Booking {
  id: string; bookingNo: string; status: BookingStatus; statusLabel: string; startsAt: string; endsAt: string
  paymentMode: 'online' | 'at_pickup' | null; billedHours: number; rentalAmount: number; serviceFee: number; deposit: number; totalAmount: number
  pricing: Quote; customerNote: string | null; hostNote: string | null; depositDeduction: number; deductionReason: string | null
  paymentDueAt: string | null; acceptedAt: string | null; confirmedAt: string | null; startedAt: string | null; completedAt: string | null
  cancelledAt: string | null; createdAt: string; paidAmount: number; refundedAmount: number; openDisputes: number; commission?: number
  role: 'customer' | 'owner' | 'admin'
  bike: { id: string; brand: string; model: string; year: number; city: string; area: string; category: RentalCategory; engineCc: number; cover: string | null
    kmLimitDay: number | null; extraKmCharge: number | null; priceHour: number; pickupAddress?: string; pinCode?: string; registrationNumber?: string }
  host: { name: string; fullName?: string; mobile?: string; email?: string }
  customer: { name?: string; mobile?: string; licenceNumber?: string; email?: string }
  events?: { status: BookingStatus | null; note: string | null; at: string }[]
  payments?: { id: string; provider: 'razorpay' | 'offline'; amount: number; status: string; method: string | null; paidAt: string | null; createdAt: string }[]
  refunds?: { id: string; amount: number; reason: string; status: string; note: string | null; createdAt: string }[]
  disputes?: { id: string; subject: string; message: string; status: string; resolution: string | null; createdAt: string; resolvedAt: string | null; raisedBy: string }[]
  policy?: { freeCancelHours: number; paymentsEnabled: boolean }
}

export interface RentalMeta {
  paymentsEnabled: boolean; serviceFeePct: number; commissionPct: number; freeCancelHours: number; paymentWindowHours: number
  leadMinutes: number; maxDays: number; cities: { city: string; n: number }[]; brands: { brand: string; n: number }[]
  priceRange: { min: number | null; max: number | null; total: number }
}

export const inr = (n: number | null | undefined) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN')}`)

/** `<input type="datetime-local">` value (local time) ↔ ISO string. */
export function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '')

/** Default window: tomorrow 10:00 → 18:00 local. */
export function defaultWindow() {
  const s = new Date(); s.setDate(s.getDate() + 1); s.setHours(10, 0, 0, 0)
  const e = new Date(s); e.setHours(18)
  return { start: toLocalInput(s), end: toLocalInput(e) }
}

export const fmtWhen = (s: string) => new Date(s).toLocaleString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
export const fmtSpan = (a: string, b: string) => {
  const h = Math.ceil((+new Date(b) - +new Date(a)) / 3_600_000)
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} d${h % 24 ? ` ${h % 24} h` : ''}`
}

export const STATUS_TONE: Record<BookingStatus, string> = {
  requested: 'text-info border-info/40', accepted: 'text-warn border-warn/40', confirmed: 'text-ok border-ok/40', active: 'text-signal border-signal/50',
  completed: 'text-fg border-fg/40', rejected: 'text-bad border-bad/40', cancelled: 'text-mute border-line-strong', expired: 'text-dim border-line-strong',
}
export const STATUS_LABEL: Record<BookingStatus, string> = {
  requested: 'Requested', accepted: 'Awaiting payment', confirmed: 'Confirmed', active: 'On ride', completed: 'Completed',
  rejected: 'Declined', cancelled: 'Cancelled', expired: 'Expired',
}

/** Same rule as the server: leftover hours capped at a day, leftover days capped at a week. */
export function estimateRental(ph: number, pd: number, pw: number, hours: number) {
  const weeks = Math.floor(hours / 168); const rem = hours - weeks * 168
  const days = Math.floor(rem / 24); const hrs = rem % 24
  return weeks * pw + Math.min(days * pd + Math.min(hrs * ph, pd), pw)
}
