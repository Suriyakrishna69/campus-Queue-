import type { ServiceRecord } from '../types';

export interface ServiceAccentTheme {
  id: string;
  label: string;
  /** Accessible dark/rich header background paired with #FFFFFF text (WCAG AA >= 4.5:1) */
  headerBg: string;
  /** Primary button/highlight colour */
  buttonBg: string;
  buttonHoverBg: string;
  /** Dark ink accent used on light paper surfaces (WCAG AA >= 4.5:1) */
  inkText: string;
  /** Subtle tinted paper wash */
  softBg: string;
  /** Border matching the service colour */
  borderColor: string;
  /** Icon identifier resolved by ServiceIcon component */
  iconName: 'office' | 'library' | 'lab' | 'cafe' | 'landmark' | 'compass' | 'layers' | 'ticket';
}

export const SERVICE_ACCENT_PALETTE: ServiceAccentTheme[] = [
  {
    id: 'violet',
    label: 'Violet',
    headerBg: '#6D28D9',
    buttonBg: '#6D28D9',
    buttonHoverBg: '#5B21B6',
    inkText: '#4C1D95',
    softBg: '#F4EEFF',
    borderColor: '#C4B5FD',
    iconName: 'office',
  },
  {
    id: 'teal',
    label: 'Teal',
    headerBg: '#0F766E',
    buttonBg: '#0F766E',
    buttonHoverBg: '#115E59',
    inkText: '#115E59',
    softBg: '#E7F6F4',
    borderColor: '#99DFD7',
    iconName: 'library',
  },
  {
    id: 'orange',
    label: 'Orange',
    headerBg: '#C2410C',
    buttonBg: '#C2410C',
    buttonHoverBg: '#9A3412',
    inkText: '#9A3412',
    softBg: '#FFF1E7',
    borderColor: '#FDBA74',
    iconName: 'lab',
  },
  {
    id: 'coral',
    label: 'Coral',
    headerBg: '#C5384B',
    buttonBg: '#C5384B',
    buttonHoverBg: '#A62839',
    inkText: '#931F30',
    softBg: '#FFF0F1',
    borderColor: '#F4A3AE',
    iconName: 'cafe',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    headerBg: '#3730A3',
    buttonBg: '#3730A3',
    buttonHoverBg: '#312E81',
    inkText: '#312E81',
    softBg: '#EEF0FF',
    borderColor: '#A5B4FC',
    iconName: 'landmark',
  },
  {
    id: 'forest',
    label: 'Forest',
    headerBg: '#166534',
    buttonBg: '#166534',
    buttonHoverBg: '#14532D',
    inkText: '#14532D',
    softBg: '#EAF7EE',
    borderColor: '#86EFAC',
    iconName: 'compass',
  },
  {
    id: 'plum',
    label: 'Plum',
    headerBg: '#86198F',
    buttonBg: '#86198F',
    buttonHoverBg: '#701A75',
    inkText: '#701A75',
    softBg: '#FCEEFF',
    borderColor: '#E9A5F1',
    iconName: 'layers',
  },
  {
    id: 'cobalt',
    label: 'Cobalt',
    headerBg: '#1E40AF',
    buttonBg: '#1E40AF',
    buttonHoverBg: '#1E3A8A',
    inkText: '#1E3A8A',
    softBg: '#ECF2FF',
    borderColor: '#93C5FD',
    iconName: 'ticket',
  },
];

function matchBuiltInServiceIndex(service: Pick<ServiceRecord, 'id' | 'code' | 'name'>): number | null {
  const id = service.id.toLowerCase();
  const code = service.code.toUpperCase();
  const name = service.name.toLowerCase();

  if (id === 'admin_office' || code === 'ADM' || name.includes('admin')) return 0;
  if (id === 'library' || code === 'LIB' || name.includes('library')) return 1;
  if (id === 'laboratory' || code === 'LAB' || name.includes('lab')) return 2;
  if (id === 'cafeteria' || code === 'CAF' || name.includes('cafeter') || name.includes('cafe')) return 3;
  return null;
}

/**
 * Resolves a deterministic accent theme per service:
 * Admin Office = violet, Library = teal, Laboratory = orange, Cafeteria = coral.
 * Any additional service cycles cleanly through the remaining palette colours.
 */
export function getServiceTheme(
  service: Pick<ServiceRecord, 'id' | 'code' | 'name'>,
  fallbackIndex = 0
): ServiceAccentTheme {
  const builtIn = matchBuiltInServiceIndex(service);
  if (builtIn !== null) {
    return SERVICE_ACCENT_PALETTE[builtIn];
  }

  const extraPool = SERVICE_ACCENT_PALETTE.slice(4);
  const safeIdx =
    fallbackIndex >= 0
      ? fallbackIndex % extraPool.length
      : (() => {
          let hash = 0;
          for (let i = 0; i < service.id.length; i += 1) {
            hash = (hash * 31 + service.id.charCodeAt(i)) >>> 0;
          }
          return hash % extraPool.length;
        })();

  return extraPool[safeIdx];
}

export type CrowdLevel = 'closed' | 'low' | 'medium' | 'busy';

export interface CrowdMeterInfo {
  level: CrowdLevel;
  label: string;
  /** Filled bars out of 3 */
  bars: 0 | 1 | 2 | 3;
  color: string;
  textColor: string;
  trackBg: string;
}

export function getCrowdMeter(waitingCount: number, openCounterCount: number): CrowdMeterInfo {
  if (!Number.isFinite(openCounterCount) || openCounterCount <= 0) {
    return {
      level: 'closed',
      label: 'Closed',
      bars: 0,
      color: '#6B6B84',
      textColor: '#4A4A68',
      trackBg: '#EAE2D2',
    };
  }

  const loadPerCounter = Math.max(0, waitingCount) / openCounterCount;

  if (loadPerCounter <= 2) {
    return {
      level: 'low',
      label: 'Low crowd',
      bars: 1,
      color: '#15803D',
      textColor: '#14532D',
      trackBg: '#E6F4E9',
    };
  }

  if (loadPerCounter <= 5) {
    return {
      level: 'medium',
      label: 'Medium crowd',
      bars: 2,
      color: '#B45309',
      textColor: '#78350F',
      trackBg: '#FEF3D6',
    };
  }

  return {
    level: 'busy',
    label: 'Busy',
    bars: 3,
    color: '#B91C1C',
    textColor: '#7F1D1D',
    trackBg: '#FDE8E8',
  };
}
