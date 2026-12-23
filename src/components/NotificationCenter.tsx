import { Bell, Check, Volume2, X } from 'lucide-react';
import type { InAppNotification } from '../types';

interface NotificationToastStackProps {
  notifications: InAppNotification[];
  onDismiss: (id: string) => void;
  onOpenLive: () => void;
}

export function NotificationToastStack({
  notifications,
  onDismiss,
  onOpenLive,
}: NotificationToastStackProps) {
  const visible = notifications.filter((n) => !n.read).slice(0, 3);
  if (visible.length === 0) return null;

  return (
    <div
      className="fixed top-16 right-4 left-4 md:left-auto md:w-96 z-50 flex flex-col gap-2.5"
      role="status"
      aria-live="assertive"
    >
      {visible.map((note) => {
        const isCalled = note.kind === 'called';
        return (
          <div
            key={note.id}
            className={`rounded-2xl border p-4 shadow-lg flex items-start gap-3 ${
              isCalled
                ? 'bg-[#065F46] border-[#047857] text-white'
                : 'bg-[#FFFCF5] border-[#D4C4A5] text-[#14142B]'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isCalled ? 'bg-[#047857] text-white' : 'bg-[#FEF3D6] text-[#92400E]'
              }`}
            >
              {isCalled ? (
                <Volume2 className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Bell className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold leading-snug">{note.title}</p>
              <p className={`text-[13px] mt-0.5 leading-relaxed ${isCalled ? 'text-emerald-50' : 'text-[#4A4A68]'}`}>
                {note.message}
              </p>
              <div className="flex flex-wrap items-center gap-3 mt-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onOpenLive();
                    onDismiss(note.id);
                  }}
                  className={`text-[13px] font-semibold underline underline-offset-2 cursor-pointer ${
                    isCalled ? 'text-white hover:text-emerald-100' : 'text-[#14142B] hover:text-[#0F766E]'
                  }`}
                >
                  View live token
                </button>
                <button
                  type="button"
                  onClick={() => onDismiss(note.id)}
                  className={`inline-flex items-center gap-1 text-[13px] font-medium cursor-pointer ${
                    isCalled ? 'text-emerald-100 hover:text-white' : 'text-[#4A4A68] hover:text-[#14142B]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Dismiss
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(note.id)}
              aria-label={`Dismiss notification for ${note.tokenCode}`}
              className={`min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                isCalled ? 'hover:bg-[#047857] text-emerald-100' : 'hover:bg-[#F3E9D7] text-[#4A4A68]'
              }`}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
