import {
  BookOpen,
  Briefcase,
  Building2,
  Compass,
  FlaskConical,
  Layers,
  Ticket,
  UtensilsCrossed,
} from 'lucide-react';
import type { ServiceAccentTheme } from '../utils/serviceTheme';

interface ServiceIconProps {
  iconName: ServiceAccentTheme['iconName'];
  className?: string;
}

export function ServiceIcon({ iconName, className = 'w-6 h-6' }: ServiceIconProps) {
  switch (iconName) {
    case 'office':
      return <Building2 className={className} aria-hidden="true" />;
    case 'library':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'lab':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'cafe':
      return <UtensilsCrossed className={className} aria-hidden="true" />;
    case 'landmark':
      return <Briefcase className={className} aria-hidden="true" />;
    case 'compass':
      return <Compass className={className} aria-hidden="true" />;
    case 'layers':
      return <Layers className={className} aria-hidden="true" />;
    case 'ticket':
    default:
      return <Ticket className={className} aria-hidden="true" />;
  }
}
