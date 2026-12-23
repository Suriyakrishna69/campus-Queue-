export type UserRole = 'student' | 'admin';

export type TokenStatus = 'waiting' | 'serving' | 'completed' | 'skipped' | 'cancelled';

export interface AdminRecord {
  id: string;
  email: string;
  displayName?: string;
  addedBy: string;
  addedAt: unknown;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  role: UserRole;
  createdAt: unknown;
  lastLoginAt: unknown;
}

export interface ServiceRecord {
  id: string;
  name: string;
  code: string;
  description: string;
  avgServiceMinutes: number;
  isActive: boolean;
  sortOrder: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface CounterRecord {
  id: string;
  serviceId: string;
  serviceName: string;
  serviceCode: string;
  name: string;
  number: number;
  isOpen: boolean;
  currentTokenId: string | null;
  currentTokenCode: string | null;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface QueueStatsRecord {
  serviceId: string;
  serviceName: string;
  serviceCode: string;
  lastIssuedDate: string;
  lastIssuedNumber: number;
  lastCalledNumber: number;
  waitingCount: number;
  waitingNumbers: number[];
  openCounterCount: number;
  avgServiceMinutes: number;
  recentServiceDurations?: number[];
  updatedAt: unknown;
}

export interface HourlyStatsRecord {
  serviceId: string;
  totalTokens: number;
  counts: Record<string, number>;
  updatedAt: unknown;
}

export interface TokenRecord {
  tokenId: string;
  serviceId: string;
  serviceName: string;
  serviceCode: string;
  dateKey: string;
  number: number;
  code: string;
  studentUid: string;
  studentName: string;
  status: TokenStatus;
  counterId: string | null;
  counterName: string | null;
  counterNumber: number | null;
  waitingMinutes: number | null;
  hourOfDay: number;
  createdAt: unknown;
  calledAt: unknown;
  completedAt: unknown;
  rating?: number;
  ratedAt?: unknown;
}

export interface ActiveLockRecord {
  studentUid: string;
  serviceId: string;
  tokenId: string;
  tokenCode: string;
  status: 'waiting' | 'serving';
  updatedAt: unknown;
}

export interface InAppNotification {
  id: string;
  tokenId: string;
  tokenCode: string;
  serviceName: string;
  kind: 'near' | 'called';
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
}

export type AppView = 'services' | 'live' | 'history' | 'admin' | 'display';
export type AdminTab = 'queue' | 'manage' | 'analytics';
