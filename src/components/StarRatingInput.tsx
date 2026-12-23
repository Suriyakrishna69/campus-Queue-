import { useState } from 'react';
import { Star } from 'lucide-react';
import { sanitizeErrorMessage } from '../utils/queueLogic';

interface StarRatingInputProps {
  tokenCode: string;
  rating?: number;
  disabled?: boolean;
  onSubmit: (stars: number) => Promise<void>;
}

export function StarRatingInput({ tokenCode, rating, disabled, onSubmit }: StarRatingInputProps) {
  const [hovered, setHovered] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (typeof rating === 'number' && rating >= 1 && rating <= 5) {
    return (
      <div className="inline-flex items-center gap-1" aria-label={`Rated ${rating} out of 5`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={`w-4 h-4 ${
              star <= rating ? 'fill-amber-400 text-amber-600' : 'text-slate-300'
            }`}
            aria-hidden="true"
          />
        ))}
        <span className="font-mono text-[13px] font-semibold text-slate-800 ml-1 tabular-nums">
          {rating}/5
        </span>
      </div>
    );
  }

  const handleRate = async (stars: number) => {
    if (submitting || disabled) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(stars);
    } catch (err) {
      setError(sanitizeErrorMessage(err, 'Unable to save rating.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <div
        className="inline-flex items-center gap-0.5"
        role="group"
        aria-label={`Rate service for token ${tokenCode}`}
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const active = star <= hovered;
          return (
            <button
              key={star}
              type="button"
              disabled={submitting || disabled}
              onMouseEnter={() => setHovered(star)}
              onFocus={() => setHovered(star)}
              onBlur={() => setHovered(0)}
              onClick={() => void handleRate(star)}
              aria-label={`Rate ${star} out of 5`}
              className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-lg hover:bg-amber-50 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <Star
                className={`w-5 h-5 transition-colors ${
                  active ? 'fill-amber-400 text-amber-600' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
            </button>
          );
        })}
      </div>
      {error && <span className="text-[13px] font-medium text-rose-700">{error}</span>}
    </div>
  );
}
