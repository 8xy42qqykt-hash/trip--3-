import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Cloud, CloudRain, CloudSun, Lightning, Snowflake, Sun } from '@phosphor-icons/react';
import { useLanguage } from '../../context/LanguageContext';
import { ForecastDay, useTripWeather, weatherDescription } from './useTripWeather';

const weatherIcon = (code: number) => {
  if (code === 0) return Sun;
  if (code <= 3) return CloudSun;
  if (code <= 48) return Cloud;
  if (code <= 67) return CloudRain;
  if (code <= 77) return Snowflake;
  if (code <= 82) return CloudRain;
  if (code <= 86) return Snowflake;
  if (code <= 99) return Lightning;
  return CloudSun;
};

interface WeatherMenuPosition {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

export const TripWeatherControl: React.FC = () => {
  const { t, language } = useLanguage();
  const { weather, error, isLoading, hasSharedLocation } = useTripWeather();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [position, setPosition] = useState<WeatherMenuPosition | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const selectedForecast = useMemo(
    () => weather?.days.find((day) => day.date === selectedDate) || weather?.days[0] || null,
    [selectedDate, weather],
  );
  const conditionCode = weather?.currentCode ?? selectedForecast?.code ?? 3;
  const ConditionIcon = weatherIcon(conditionCode);
  const isCompact = Boolean(position && position.width < 320);

  useEffect(() => {
    if (weather?.days.length && !weather.days.some((day) => day.date === selectedDate)) {
      setSelectedDate(weather.days[0].date);
    }
  }, [selectedDate, weather]);

  const updatePosition = () => {
    const button = buttonRef.current;
    if (!button) return;
    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const rect = button.getBoundingClientRect();
    const width = Math.min(340, Math.max(0, viewportWidth - 32));
    const left = viewportWidth <= 480
      ? viewportLeft + (viewportWidth - width) / 2
      : Math.max(viewportLeft + 8, Math.min(rect.right - width, viewportLeft + viewportWidth - width - 8));
    const top = rect.bottom + 8;
    setPosition({
      left,
      top,
      width,
      maxHeight: Math.max(0, Math.min(viewportHeight - 16, viewportTop + viewportHeight - top - 8)),
    });
  };

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    window.visualViewport?.addEventListener('scroll', updatePosition);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  const formatDate = (date: string, style: 'full' | 'short' | 'weekday') => {
    const locale = language === 'fi' ? 'fi-FI' : 'en-US';
    const options: Intl.DateTimeFormatOptions = style === 'full'
      ? { dateStyle: 'full' }
      : style === 'weekday' ? { weekday: 'short' } : { month: 'short', day: 'numeric' };
    return new Date(`${date}T12:00:00`).toLocaleDateString(locale, options);
  };

  const renderForecast = (day: ForecastDay) => {
    const DayIcon = weatherIcon(day.code);
    return (
      <>
        <div className="flex items-center gap-3">
          <DayIcon size={isCompact ? 30 : 34} weight="regular" className="shrink-0 text-white" />
          <div className="min-w-0">
            <p className={`${isCompact ? 'text-xs' : 'text-sm'} font-semibold text-slate-300`}>{t(weatherDescription(day.code))}</p>
            <p className={`mt-0.5 ${isCompact ? 'text-2xl' : 'text-3xl'} font-bold tracking-tight text-white`}>{day.maximum}° <span className="font-normal text-white/55">/ {day.minimum}°</span></p>
          </div>
        </div>
        <div className={`mt-4 grid grid-cols-4 gap-y-3 border-t border-white/10 pt-3 ${isCompact ? 'gap-x-1' : 'gap-x-2'}`}>
          {day.hours.map((hour) => (
            <div key={hour.time} className="min-w-0 text-center">
              <span className={`block ${isCompact ? 'text-[10px]' : 'text-[11px]'} text-slate-400`}>{hour.time}</span>
              <span className={`mt-0.5 block ${isCompact ? 'text-xs' : 'text-sm'} font-semibold text-slate-100`}>{hour.temperature}°</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-xs font-medium text-slate-400">{formatDate(day.date, 'full')}</p>
      </>
    );
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${t('Weather')}: ${weather ? `${weather.currentTemperature}°, ${t(weatherDescription(weather.currentCode))}` : t(isLoading ? 'Loading forecast…' : 'Weather')}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 active:bg-white/15"
      >
        <ConditionIcon
          size={19}
          weight="regular"
          className={conditionCode <= 3 ? 'text-[#FFD60A]' : 'text-white'}
        />
        <span className="tabular-nums">{weather ? `${weather.currentTemperature}°` : '—°'}</span>
      </button>
      {createPortal(
        <AnimatePresence>
          {isOpen && position && (
            <>
              <motion.button
                type="button"
                aria-label={t('Close weather')}
                onClick={() => setIsOpen(false)}
                className="fixed inset-0 z-[10998] cursor-default"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              />
              <motion.div
                role="dialog"
                aria-label={t('Weather')}
                initial={{ opacity: 0, y: -8, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.96 }}
                transition={{
                  y: { type: 'spring', stiffness: 250, damping: 18, mass: 0.75 },
                  scale: { type: 'spring', stiffness: 250, damping: 18, mass: 0.75 },
                  opacity: { duration: 0.18, ease: 'easeOut' },
                }}
                className={`fixed z-[10999] overflow-y-auto overscroll-contain rounded-3xl border border-white/10 bg-[#202024] shadow-[0_16px_40px_rgba(0,0,0,0.65)] ${
                  position.width < 340 ? 'p-3' : 'p-4'
                }`}
                style={{
                  left: position.left,
                  top: position.top,
                  width: position.width,
                  maxHeight: position.maxHeight,
                  transformOrigin: 'top right',
                }}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className={`${isCompact ? 'text-sm' : 'text-base'} font-bold text-white`}>{t('Weather')}</h2>
                  {weather && <span className={`${isCompact ? 'text-[11px]' : 'text-xs'} text-slate-400`}>{weather.currentTemperature}° · {t(weatherDescription(weather.currentCode))}</span>}
                </div>
                {weather?.days.length ? (
                  <>
                    {selectedForecast && <div className="pb-3">{renderForecast(selectedForecast)}</div>}
                    <div className="flex gap-1 border-t border-white/10 pt-2">
                      {weather.days.map((day) => (
                        <button
                          key={day.date}
                          type="button"
                          aria-label={formatDate(day.date, 'short')}
                          aria-pressed={selectedForecast?.date === day.date}
                          onClick={() => setSelectedDate(day.date)}
                          className={`flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center rounded-xl text-center transition-colors ${
                            selectedForecast?.date === day.date ? 'bg-white/10 text-white' : 'text-slate-400 hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className={`${isCompact ? 'text-[10px]' : 'text-[11px]'} uppercase`}>{formatDate(day.date, 'weekday')}</span>
                          <span className={`mt-0.5 ${isCompact ? 'text-xs' : 'text-sm'} font-semibold`}>{new Date(`${day.date}T12:00:00`).getDate()}</span>
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <p role={error ? 'alert' : 'status'} className={`rounded-2xl bg-[#2b2b30] p-3 ${isCompact ? 'text-xs' : 'text-sm'} ${error ? 'text-red-200' : 'text-slate-300'}`}>
                    {error
                      ? t(error)
                      : isLoading
                        ? t('Loading forecast…')
                        : hasSharedLocation
                          ? t('Could not load the five-day forecast.')
                          : t('A trip member must enable location sharing in Settings to show local weather.')}
                  </p>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
};
