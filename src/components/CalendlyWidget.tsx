import {
  useState,
  useEffect,
  useRef,
  type ReactNode,
  type FormEvent,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  X,
  Calendar,
  Mail,
  ArrowRight,
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { COMPANY } from '../constants';
import { CalendlyContext } from '../context/CalendlyContext';
import Button from './ui/Button';

declare global {
  interface Window {
    Calendly?: {
      initInlineWidget: (options: {
        url: string;
        parentElement: HTMLElement;
      }) => void;
    };
  }
}

const TIME_SLOTS = [
  '10:00 AM',
  '11:30 AM',
  '02:00 PM',
  '03:30 PM',
  '05:00 PM',
] as const;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function getNextBusinessDay(from: Date): Date {
  const candidate = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  while (candidate.getDay() === 0 || candidate.getDay() === 6) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

function formatDateLabel(date: Date): string {
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function loadCalendlyAssets(): Promise<void> {
  return new Promise((resolve) => {
    if (window.Calendly) {
      resolve();
      return;
    }

    const existingCss = document.querySelector('link[data-calendly-css]');
    if (!existingCss) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://assets.calendly.com/assets/external/widget.css';
      link.dataset.calendlyCss = 'true';
      document.head.appendChild(link);
    }

    const existingScript = document.querySelector<HTMLScriptElement>('script[data-calendly-js]');
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://assets.calendly.com/assets/external/widget.js';
    script.async = true;
    script.dataset.calendlyJs = 'true';
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.body.appendChild(script);
  });
}

interface CalendlyWidgetProps {
  heightClass?: string;
  onAction?: () => void;
}

export function CalendlyEmbed({ heightClass = 'h-145', onAction }: CalendlyWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const hasUrl = Boolean(COMPANY.calendlyUrl.trim());

  const [todayMidnight] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  });

  const [viewMonth, setViewMonth] = useState(() => {
    const nextBiz = getNextBusinessDay(todayMidnight);
    return new Date(nextBiz.getFullYear(), nextBiz.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState<Date>(() => getNextBusinessDay(todayMidnight));
  const [selectedSlot, setSelectedSlot] = useState<string>(TIME_SLOTS[0]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [bookingStatus, setBookingStatus] = useState<'idle' | 'submitting' | 'confirmed' | 'error'>('idle');

  const timeZone =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time'
      : 'Local Time';

  useEffect(() => {
    if (!hasUrl || !containerRef.current) return;

    let cancelled = false;
    const container = containerRef.current;
    container.innerHTML = '';

    loadCalendlyAssets().then(() => {
      if (cancelled || !container || !window.Calendly) return;
      window.Calendly.initInlineWidget({
        url: COMPANY.calendlyUrl,
        parentElement: container,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [hasUrl]);

  if (hasUrl) {
    return (
      <div className="rounded-xs border border-border-dark border-t-2 border-t-accent bg-white p-4 shadow-[5px_5px_0px_#16A36A] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-light pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xs border border-primary-dark bg-primary text-white">
              <Calendar className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-dark">Book a Discovery Consultation</h3>
              <p className="text-xs text-text-secondary">
                Select a date and time directly on our Calendly calendar.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xs border border-accent/30 bg-accent-light px-2.5 py-1 text-xs font-semibold text-accent-dark">
            <Clock className="h-3.5 w-3.5" />
            30-Minute Strategy Call
          </div>
        </div>
        <div
          ref={containerRef}
          className={`w-full min-w-0 overflow-hidden rounded-xs bg-white ${heightClass}`}
        />
      </div>
    );
  }

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = viewMonth.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
  const canGoPrev =
    year > todayMidnight.getFullYear() ||
    (year === todayMidnight.getFullYear() && month > todayMidnight.getMonth());

  const handleBookingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (bookingStatus === 'submitting') return;

    if (!name.trim()) {
      setFormError('Please enter your name.');
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please enter a valid business email.');
      return;
    }

    setFormError('');
    setBookingStatus('submitting');

    try {
      const response = await fetch(COMPANY.formspreeEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          service: 'Partner with Us - Meeting Request',
          preferredDate: formatDateLabel(selectedDate),
          preferredTime: `${selectedSlot} (${timeZone})`,
          message: notes.trim() || 'Discovery consultation request via calendar scheduler.',
        }),
      });

      if (response.ok) {
        setBookingStatus('confirmed');
        setName('');
        setEmail('');
        setNotes('');
      } else {
        setBookingStatus('error');
      }
    } catch {
      setBookingStatus('error');
    }
  };

  return (
    <div className="rounded-xs border border-border-dark border-t-2 border-t-accent bg-white p-5 shadow-[5px_5px_0px_#16A36A] sm:p-7">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-light pb-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xs border border-primary-dark bg-primary text-white">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-dark">Book a Discovery Consultation</h3>
              <p className="mt-1 text-sm leading-relaxed text-text-secondary">
                Select a preferred date and time slot to partner with our team.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xs border border-accent/30 bg-accent-light px-3 py-1 text-xs font-semibold text-accent-dark">
            <Clock className="h-3.5 w-3.5" />
            30-Minute Strategy Call
          </div>
        </div>

        {bookingStatus === 'confirmed' ? (
          <div role="status" className="rounded-xs border border-accent/30 bg-accent-light/50 p-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xs border border-accent bg-accent text-white">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h4 className="mt-3 text-base font-bold text-dark">Consultation Request Sent</h4>
            <p className="mt-1.5 text-sm text-text-secondary">
              Requested for <span className="font-semibold text-dark">{formatDateLabel(selectedDate)}</span> at{' '}
              <span className="font-semibold text-dark">{selectedSlot}</span> ({timeZone}). We will confirm by email shortly.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setBookingStatus('idle')}
            >
              Pick Another Slot
            </Button>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2">
            {/* Interactive Month Calendar */}
            <div className="rounded-xs border border-border-light bg-bg-light p-3.5 sm:p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-bold text-dark">{monthLabel}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canGoPrev}
                    onClick={() => setViewMonth(new Date(year, month - 1, 1))}
                    aria-label="Previous month"
                    className={`flex h-7 w-7 items-center justify-center rounded-xs border border-border-dark bg-white text-dark transition-colors ${
                      canGoPrev
                        ? 'cursor-pointer hover:border-primary hover:text-primary'
                        : 'cursor-not-allowed opacity-40'
                    }`}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMonth(new Date(year, month + 1, 1))}
                    aria-label="Next month"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-xs border border-border-dark bg-white text-dark transition-colors hover:border-primary hover:text-primary"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {WEEKDAYS.map((day) => (
                  <span key={day} className="py-1 text-[10px] font-bold uppercase text-text-secondary">
                    {day}
                  </span>
                ))}
                {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
                  <span key={`empty-${idx}`} />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const cellDate = new Date(year, month, dayNum);
                  const isPast = cellDate < todayMidnight;
                  const isWeekend = cellDate.getDay() === 0 || cellDate.getDay() === 6;
                  const isDisabled = isPast || isWeekend;
                  const isSelected =
                    cellDate.getFullYear() === selectedDate.getFullYear() &&
                    cellDate.getMonth() === selectedDate.getMonth() &&
                    cellDate.getDate() === selectedDate.getDate();

                  return (
                    <button
                      key={dayNum}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => setSelectedDate(cellDate)}
                      className={`h-8 rounded-xs text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'bg-primary text-white shadow-xs'
                          : isDisabled
                            ? 'cursor-not-allowed text-text-tertiary/60'
                            : 'cursor-pointer bg-white text-dark hover:border hover:border-primary hover:text-primary'
                      }`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-border-light pt-2.5 text-[11px] text-text-secondary">
                <span>Selected: <strong className="text-dark">{formatDateLabel(selectedDate)}</strong></span>
                <span className="truncate pl-2 text-[10px] text-accent-dark">{timeZone}</span>
              </div>
            </div>

            {/* Time Slots + Quick Details */}
            <form onSubmit={handleBookingSubmit} className="flex flex-col justify-between gap-3">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-text-secondary">
                  Select Time Slot
                </p>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-2">
                  {TIME_SLOTS.map((slot) => {
                    const active = selectedSlot === slot;
                    return (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`cursor-pointer rounded-xs border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-accent bg-accent text-white'
                            : 'border-border-dark bg-white text-dark hover:border-primary hover:text-primary'
                        }`}
                      >
                        {slot}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <input
                  type="text"
                  placeholder="Your full name *"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className="w-full rounded-xs border border-border-dark bg-white px-3 py-2 text-base text-dark placeholder:opacity-65 focus:outline-none focus:ring-2 focus:ring-primary/40 sm:text-sm"
                />
                <input
                  type="email"
                  placeholder="Business email *"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (formError) setFormError('');
                  }}
                  className="w-full rounded-xs border border-border-dark bg-white px-3 py-2 text-base text-dark placeholder:opacity-65 focus:outline-none focus:ring-2 focus:ring-primary/40 sm:text-sm"
                />
                <input
                  type="text"
                  placeholder="Topic or target market (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xs border border-border-dark bg-white px-3 py-2 text-base text-dark placeholder:opacity-65 focus:outline-none focus:ring-2 focus:ring-primary/40 sm:text-sm"
                />
              </div>

              {(formError || bookingStatus === 'error') && (
                <div className="flex items-center gap-2 rounded-xs border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {formError || 'Unable to submit request right now. Please try emailing us directly.'}
                  </span>
                </div>
              )}

              <Button
                type="submit"
                variant="accent"
                size="md"
                className="w-full"
                disabled={bookingStatus === 'submitting'}
              >
                {bookingStatus === 'submitting' ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Confirming Slot...
                  </>
                ) : (
                  <>
                    <Calendar className="h-4 w-4" />
                    Request {selectedSlot} Slot
                  </>
                )}
              </Button>
            </form>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-border-light pt-4 sm:flex-row sm:items-center sm:justify-between">
          <a
            href={`mailto:${COMPANY.email}?subject=Partnership%20Meeting%20Request%20-%20The%20Softnest%20Technologies`}
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            <Mail className="h-4 w-4 shrink-0" />
            <span className="break-all">{COMPANY.email}</span>
          </a>
          {pathname === '/contact' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                onAction?.();
                const el = document.getElementById('contact-form');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              Send Inquiry Instead
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              as={Link}
              to="/contact"
              variant="outline"
              size="sm"
              onClick={onAction}
            >
              Open Contact Page
              <ArrowRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

export function CalendlyProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <CalendlyContext.Provider
      value={{
        isOpen,
        openCalendly: () => setIsOpen(true),
        closeCalendly: () => setIsOpen(false),
      }}
    >
      {children}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-dark/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="calendly-modal-title"
          onClick={() => setIsOpen(false)}
        >
          <div
            className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[3px] border border-dark bg-white shadow-[8px_8px_0px_#155EEF]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-light px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xs border border-primary/25 bg-primary-light text-primary">
                  <Calendar className="h-4 w-4" />
                </div>
                <h2 id="calendly-modal-title" className="text-base font-semibold text-dark">
                  Partner with Us
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="cursor-pointer rounded-xs border border-transparent p-1.5 text-text-secondary transition-colors hover:border-border-light hover:bg-bg-light hover:text-dark"
                aria-label="Close scheduling dialog"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <CalendlyEmbed heightClass="h-110 sm:h-130" onAction={() => setIsOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </CalendlyContext.Provider>
  );
}
