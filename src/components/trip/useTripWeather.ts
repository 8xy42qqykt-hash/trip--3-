import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTrip } from '../../context/TripContext';
import { useTripLocations } from './useTripLocations';

export type ForecastHour = { time: string; temperature: number };
export type ForecastDay = {
  date: string;
  maximum: number;
  minimum: number;
  average: number;
  code: number;
  hours: ForecastHour[];
};

type TripWeather = {
  days: ForecastDay[];
  currentTemperature: number;
  currentCode: number;
};

const forecastCache = new Map<string, TripWeather>();

export const weatherDescription = (code: number) => {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Fog';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain showers';
  if (code <= 86) return 'Snow showers';
  if (code <= 99) return 'Thunderstorm';
  return 'Weather';
};

export function useTripWeather() {
  const { currentTrip } = useTrip();
  const { user } = useAuth();
  const locations = useTripLocations(currentTrip?.id);
  const location = useMemo(
    () => locations.find((item) => item.user_id === user?.id && item.latitude !== null && item.longitude !== null)
      || locations.find((item) => item.latitude !== null && item.longitude !== null),
    [locations, user?.id],
  );
  const latitude = location?.latitude ?? null;
  const longitude = location?.longitude ?? null;
  const coordinateKey = latitude === null || longitude === null
    ? ''
    : `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const [weather, setWeather] = useState<TripWeather | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!coordinateKey || latitude === null || longitude === null) {
      setWeather(null);
      setError('');
      setIsLoading(false);
      return;
    }

    let active = true;
    const cached = forecastCache.get(coordinateKey);
    setWeather(cached || null);
    setIsLoading(!cached);
    setError('');

    const controller = new AbortController();
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      daily: 'temperature_2m_max,temperature_2m_min,weather_code',
      current: 'temperature_2m,weather_code',
      hourly: 'temperature_2m',
      forecast_days: '5',
      timezone: 'auto',
    });

    void (async () => {
      try {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Weather request failed (${response.status}).`);
        const result = await response.json() as {
          daily: { time: string[]; temperature_2m_max: number[]; temperature_2m_min: number[]; weather_code: number[] };
          current: { temperature_2m: number; weather_code: number };
          hourly: { time: string[]; temperature_2m: number[] };
        };
        const days = result.daily.time.map((date, index) => {
          const hours = result.hourly.time.flatMap((time, hourIndex) => (
            time.startsWith(date) && hourIndex % 3 === 0
              ? [{ time: time.slice(11, 16), temperature: Math.round(result.hourly.temperature_2m[hourIndex]) }]
              : []
          ));
          const maximum = Math.round(result.daily.temperature_2m_max[index]);
          const minimum = Math.round(result.daily.temperature_2m_min[index]);
          return {
            date,
            maximum,
            minimum,
            average: Math.round((maximum + minimum) / 2),
            code: result.daily.weather_code[index],
            hours,
          };
        });
        const nextWeather = {
          days,
          currentTemperature: Math.round(result.current.temperature_2m),
          currentCode: result.current.weather_code,
        };
        forecastCache.set(coordinateKey, nextWeather);
        if (active) {
          setWeather(nextWeather);
          setError('');
        }
      } catch (fetchError) {
        if (controller.signal.aborted) return;
        console.error('Could not load trip weather:', fetchError);
        if (active) setError('Could not load the five-day forecast.');
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [coordinateKey, latitude, longitude]);

  return {
    weather,
    error,
    isLoading,
    hasSharedLocation: Boolean(coordinateKey),
  };
}
