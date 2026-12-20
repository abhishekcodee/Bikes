export type Role = 'user' | 'admin'
export type Status = 'submitted' | 'under_verification' | 'verified' | 'approved' | 'rejected'
export type DocType = 'invoice' | 'identity' | 'address' | 'photo' | 'insurance' | 'other'
export type BodyStyle = 'naked' | 'sport' | 'adventure' | 'cruiser'

export interface User {
  id: string
  fullName: string
  email: string
  mobile: string
  dateOfBirth: string
  address: string
  city: string
  state: string
  pinCode: string
  role: Role
  emailVerified: boolean
  mobileVerified: boolean
  isActive: boolean
  createdAt: string
  lastLoginAt: string | null
  applicationCount?: number
}

export interface BikeColor { name: string; hex: string }

export interface Motorcycle {
  id: string
  slug: string
  brand: string
  name: string
  category: string
  bodyStyle: BodyStyle
  engineCc: number
  engineType: string | null
  power: string | null
  torque: string | null
  weight: string | null
  fuelType: string
  tagline: string | null
  description: string | null
  colors: BikeColor[]
  modelUrl: string | null
  imageUrl: string | null
  imageCredit: string | null
  isFeatured: boolean
  isActive: boolean
  sortOrder: number
}

export interface Application {
  id: string
  applicationNo: string
  applicantName: string
  email: string
  contactNumber: string
  address: string
  brand: string
  model: string
  variant: string | null
  manufacturingYear: number
  engineCc: number
  fuelType: string
  colour: string
  chassisNumber: string
  engineNumber: string
  registrationType: 'new' | 'transfer' | 'renewal' | 'temporary'
  status: Status
  statusLabel: string
  remarks: string | null
  registrationNumber: string | null
  decidedAt: string | null
  createdAt: string
  updatedAt: string
  documentCount?: number
  userId?: string
  userName?: string
}

export interface AppDocument {
  id: string
  docType: DocType
  label: string
  originalName: string
  mimeType: string
  sizeBytes: number
  verification: 'pending' | 'verified' | 'rejected'
  note: string | null
  verifiedAt: string | null
  createdAt: string
}

export interface AppEvent { status: Status; label: string; note: string | null; createdAt: string; by: string }

export interface Notification { id: string; title: string; body: string; link: string | null; read_at: string | null; created_at: string }

export interface PublicConfig {
  features: { email: boolean; sms: boolean }
  statuses: Record<Status, string>
  documentTypes: Record<DocType, { label: string; required: boolean; max?: number }>
  fuelTypes: string[]
  registrationTypes: Record<string, string>
}
