export const API_VERSION = 'v1' as const;

export const USER_ROLES = [
  'OWNER',
  'BROKER',
  'PROSPECTIVE_TENANT',
  'ACTIVE_TENANT',
  'FACILITY_MANAGER',
  'ADMIN',
] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const UNIT_STATUSES = ['AVAILABLE', 'RESERVED', 'OCCUPIED', 'MAINTENANCE'] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const LISTING_STATUSES = ['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const INQUIRY_STATUSES = ['OPEN', 'RESPONDED', 'CLOSED'] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const VISIT_STATUSES = ['SCHEDULED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const APPLICATION_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const LEASE_STATUSES = [
  'DRAFT',
  'PENDING_SIGNATURE',
  'ACTIVE',
  'RENEWED',
  'EXPIRED',
  'TERMINATED',
] as const;
export type LeaseStatus = (typeof LEASE_STATUSES)[number];

export const RENT_STATUSES = ['DUE', 'PARTIAL', 'PAID', 'OVERDUE', 'WAIVED'] as const;
export type RentStatus = (typeof RENT_STATUSES)[number];

export const DEPOSIT_STATUSES = [
  'HELD',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
  'FORFEITED',
] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const MAINTENANCE_STATUSES = [
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'CANCELLED',
] as const;
export type MaintenanceStatus = (typeof MAINTENANCE_STATUSES)[number];

export const MAINTENANCE_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'EMERGENCY'] as const;
export type MaintenancePriority = (typeof MAINTENANCE_PRIORITIES)[number];

export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  BAD_REQUEST: 'BAD_REQUEST',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

export interface ApiErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
    requestId?: string;
    details?: unknown;
  };
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationMeta;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}
