import crypto from 'node:crypto';
import { config } from '../config.js';

export const STATUS_LABELS = {
  submitted: 'Application submitted',
  under_verification: 'Documents under verification',
  verified: 'Verification completed',
  approved: 'Approved',
  rejected: 'Rejected',
};

export const TRANSITIONS = {
  submitted: ['under_verification', 'rejected'],
  under_verification: ['verified', 'rejected'],
  verified: ['approved', 'rejected'],
  approved: [],
  rejected: [],
};

export const DOC_TYPES = {
  invoice: { label: 'Purchase invoice', required: true },
  identity: { label: 'Identity proof', required: true },
  address: { label: 'Address proof', required: true },
  photo: { label: 'Motorcycle photograph', required: true },
  insurance: { label: 'Insurance document', required: true },
  other: { label: 'Other document', required: false, max: 3 },
};

export const FUEL_TYPES = ['Petrol', 'Electric', 'Hybrid', 'CNG'];
export const REGISTRATION_TYPES = { new: 'New registration', transfer: 'Ownership transfer', renewal: 'Renewal', temporary: 'Temporary registration' };

const ALPHABET = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
export function newApplicationNo() {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return `${config.appNumberPrefix}-${new Date().getFullYear()}-${s}`;
}

export function serializeApp(a) {
  return {
    id: a.id,
    applicationNo: a.application_no,
    applicantName: a.applicant_name,
    email: a.email,
    contactNumber: a.contact_number,
    address: a.address,
    brand: a.brand,
    model: a.model,
    variant: a.variant,
    manufacturingYear: a.manufacturing_year,
    engineCc: a.engine_cc,
    fuelType: a.fuel_type,
    colour: a.colour,
    chassisNumber: a.chassis_number,
    engineNumber: a.engine_number,
    registrationType: a.registration_type,
    status: a.status,
    statusLabel: STATUS_LABELS[a.status],
    remarks: a.remarks,
    registrationNumber: a.registration_number,
    decidedAt: a.decided_at,
    createdAt: a.created_at,
    updatedAt: a.updated_at,
    documentCount: a.document_count != null ? Number(a.document_count) : undefined,
    userId: a.user_id,
    userName: a.user_name,
  };
}

export function serializeDoc(d) {
  return {
    id: d.id,
    docType: d.doc_type,
    label: DOC_TYPES[d.doc_type]?.label,
    originalName: d.original_name,
    mimeType: d.mime_type,
    sizeBytes: d.size_bytes,
    verification: d.verification,
    note: d.note,
    verifiedAt: d.verified_at,
    createdAt: d.created_at,
  };
}
