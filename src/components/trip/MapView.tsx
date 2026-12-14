import React, { useCallback, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTrip } from '../../context/TripContext';
import { MemberProfileSheet } from '../common/MemberProfileSheet';
import { Profile } from '../../types';
import { useTripLocations, type SharedTripLocation } from './useTripLocations';
import { useLanguage } from '../../context/LanguageContext';

const timeAgo = (timestamp: string) => {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 60_000));
  if (minutes < 1) return 'now';
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
};

const mapMarker = (profile: Profile, updatedAt: string) => {
  const marker = document.createElement('div');
  marker.className = 'trip-location-marker';
  marker.title = profile.display_name;
  const avatar = document.createElement('div');
  avatar.className = 'trip-location-marker-avatar';
  if (profile.avatar_url) {
    const image = document.createElement('img');
    image.src = profile.avatar_url;
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    avatar.append(image);
  } else {
    avatar.textContent = (profile.display_name || 'U').charAt(0).toUpperCase();
    avatar.style.backgroundColor = profile.color || '#0A84FF';
  }
  const updated = document.createElement('span');
  updated.className = 'trip-location-marker-time';
  updated.textContent = timeAgo(updatedAt);
  marker.append(avatar, updated);
  return L.divIcon({ className: '', html: marker, iconSize: [52, 58], iconAnchor: [26, 29] });
};

const TripMembersMap: React.FC<{
  'aria-label': string;
  locations: SharedTripLocation[];
  members: ReturnType<typeof useTrip>['tripMembers'];
  onMemberClick: (userId: string) => void;
}> = ({ 'aria-label': ariaLabel, locations, members, onMemberClick }) => {
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const element = mapElementRef.current;
    if (!element) return;
    const map = L.map(element, { zoomControl: false, preferCanvas: true }).setView([20, 0], 2);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    map.attributionControl.setPosition('topleft');
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resizeObserver.observe(element);
    const frame = window.requestAnimationFrame(() => map.invalidateSize({ pan: false }));
    const resizeTimer = window.setTimeout(() => map.invalidateSize({ pan: false }), 350);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(resizeTimer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  const fitLocations = useCallback(() => {
    const map = mapRef.current;
    const markers = markersRef.current;
    if (!map || !markers) return;
    markers.clearLayers();
    const points: L.LatLngExpression[] = [];
    for (const location of locations) {
      if (location.latitude === null || location.longitude === null) continue;
      const profile = members.find((member) => member.user_id === location.user_id)?.profile;
      if (!profile) continue;
      const point: L.LatLngExpression = [location.latitude, location.longitude];
      points.push(point);
      L.marker(point, { icon: mapMarker(profile, location.updated_at) })
        .on('click', () => onMemberClick(profile.id))
        .addTo(markers);
    }
    if (points.length === 1) map.setView(points[0], 14);
    if (points.length > 1) map.fitBounds(L.latLngBounds(points).pad(0.12), { maxZoom: 15 });
  }, [locations, members, onMemberClick]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      mapRef.current?.invalidateSize({ pan: false });
      fitLocations();
    });
    const resizeTimer = window.setTimeout(() => {
      mapRef.current?.invalidateSize({ pan: false });
      fitLocations();
    }, 250);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(resizeTimer);
    };
  }, [fitLocations]);

  return (
    <div
      ref={mapElementRef}
      role="region"
      aria-label={ariaLabel}
      className="map-view-leaflet absolute inset-0 z-0 isolate h-full w-full overflow-hidden bg-[#101116]"
    />
  );
};

export const MapView: React.FC = () => {
  const { t } = useLanguage();
  const { currentTrip, tripMembers } = useTrip();
  const locations = useTripLocations(currentTrip?.id);
  const [selectedProfileId, setSelectedProfileId] = React.useState<string | null>(null);
  const handleMemberClick = useCallback((userId: string) => setSelectedProfileId(userId), []);

  if (!currentTrip) return null;

  return (
    <main data-no-edge-swipe className="relative h-full w-full overflow-hidden bg-[#101116]">
      <TripMembersMap
        aria-label={t('Trip members map')}
        locations={locations}
        members={tripMembers}
        onMemberClick={handleMemberClick}
      />
      <MemberProfileSheet
        profile={tripMembers.find((member) => member.user_id === selectedProfileId)?.profile || null}
        location={locations.find((location) => location.user_id === selectedProfileId)}
        onClose={() => setSelectedProfileId(null)}
      />
    </main>
  );
};
