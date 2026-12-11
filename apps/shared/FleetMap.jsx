import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { mountVehicle3D } from './vehicle3d.js';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coords = p => {
  if (!p) return false;
  const parseCoordinate = value => {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    if (typeof value !== 'string' || value.trim() === '') return NaN;
    return Number(value.trim());
  };
  const latitude = parseCoordinate(p.latitude);
  const longitude = parseCoordinate(p.longitude);
  return Number.isFinite(latitude) && Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180;
};
const vehicleSvg = (type, color) => {
  const paint = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#f47b43';
  const kind = String(type || '4 Wheeler').toLowerCase();
  const two = /2\s*-?wheeler|two|bike|scooter|motorcycle/.test(kind);
  const three = /3\s*-?wheeler|three|auto|rickshaw/.test(kind);
  if (two) return '<svg class="model-svg two-wheeler-model" viewBox="0 0 82 58" role="img" aria-label="Two wheeler"><defs><linearGradient id="bikePaint" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".35" stop-color="' + paint + '"/><stop offset="1" stop-color="#713d2b"/></linearGradient></defs><ellipse cx="41" cy="49" rx="34" ry="4" fill="#152b3b" opacity=".2"/><circle cx="18" cy="40" r="10" fill="#18232c"/><circle cx="18" cy="40" r="5" fill="#c3cdd2"/><circle cx="64" cy="40" r="10" fill="#18232c"/><circle cx="64" cy="40" r="5" fill="#c3cdd2"/><path d="M18 39L31 23L48 23L64 39M31 23L40 39H64M42 23L48 16L57 16" fill="none" stroke="#35434c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 23Q34 12 46 15L54 22L46 29H31Z" fill="url(#bikePaint)" stroke="#82452e" stroke-width="1.2"/><path d="M34 13L45 12L50 15" fill="none" stroke="#293640" stroke-width="3" stroke-linecap="round"/><path d="M56 17L64 18" stroke="#293640" stroke-width="2.5" stroke-linecap="round"/><circle cx="67" cy="26" r="3" fill="#fff2be"/></svg>';
  if (three) return '<svg class="model-svg three-wheeler-model" viewBox="0 0 82 58" role="img" aria-label="Three wheeler auto rickshaw"><defs><linearGradient id="autoPaint" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".3" stop-color="' + paint + '"/><stop offset="1" stop-color="#75422c"/></linearGradient><linearGradient id="autoGlass"><stop stop-color="#e9fbff"/><stop offset="1" stop-color="#6394a8"/></linearGradient></defs><ellipse cx="41" cy="49" rx="34" ry="4" fill="#152b3b" opacity=".2"/><path d="M15 20Q15 13 23 12H49Q57 13 60 24L67 37H13Z" fill="url(#autoPaint)" stroke="#7d482e" stroke-width="1.2"/><path d="M25 15H47L52 27H22Z" fill="url(#autoGlass)" stroke="#fff" stroke-width="1.2"/><path d="M12 29H69V38H12Z" fill="#343e43" opacity=".28"/><circle cx="23" cy="40" r="8" fill="#17232d"/><circle cx="23" cy="40" r="3.5" fill="#c2cbd0"/><circle cx="61" cy="40" r="8" fill="#17232d"/><circle cx="61" cy="40" r="3.5" fill="#c2cbd0"/><path d="M14 35H69" stroke="#fff" stroke-width="2" opacity=".8"/><path d="M61 29L68 31" stroke="#fff2be" stroke-width="3" stroke-linecap="round"/></svg>';
  return '<svg class="model-svg four-wheeler-model" viewBox="0 0 82 58" role="img" aria-label="Four wheeler"><defs><linearGradient id="carPaint" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".3" stop-color="' + paint + '"/><stop offset="1" stop-color="#75422c"/></linearGradient><linearGradient id="carGlass"><stop stop-color="#eafaff"/><stop offset="1" stop-color="#6394a8"/></linearGradient></defs><ellipse cx="41" cy="49" rx="34" ry="4" fill="#152b3b" opacity=".2"/><path d="M9 29L16 24L25 13Q28 10 34 10H52Q58 10 62 17L70 27L74 30V40H8V32Z" fill="url(#carPaint)" stroke="#81452d" stroke-width="1.2"/><path d="M27 15H50Q54 15 57 20L61 26H20L25 17Q26 15 27 15Z" fill="url(#carGlass)" stroke="#fff" stroke-width="1.1"/><path d="M41 15V26" stroke="#fff" stroke-width="1.2" opacity=".8"/><path d="M10 31H72V36H10Z" fill="#713a29" opacity=".28"/><circle cx="22" cy="39" r="8" fill="#17232d"/><circle cx="22" cy="39" r="3.5" fill="#c2cbd0"/><circle cx="61" cy="39" r="8" fill="#17232d"/><circle cx="61" cy="39" r="3.5" fill="#c2cbd0"/><path d="M10 30H15V34H10ZM68 30H73V34H68Z" fill="#fff2be"/></svg>';
};
const safePhoto = value => { const url = String(value || ''); return url.startsWith('https://') || url.startsWith('http://') ? url : ''; };
const finiteMetric = value => value !== null && value !== undefined && !(typeof value === 'string' && value.trim() === '') && Number.isFinite(Number(value));
const gpsAgeLabel = value => { if (!finiteMetric(value)) return ''; const seconds = Math.max(0, Math.floor(Number(value))); return seconds < 60 ? seconds + 's ago' : seconds < 3600 ? Math.floor(seconds / 60) + 'm ago' : Math.floor(seconds / 3600) + 'h ago'; };
const personVisual = (photo, initials) => photo
  ? '<img class="profile-photo" src="' + escapeHtml(photo) + '" alt="" referrerpolicy="no-referrer"/>'
  : '<span class="profile-initials">' + escapeHtml(initials || 'DR') + '</span>';
export default function FleetMap({ points = [], height = 390, emptyText = 'Waiting for verified GPS coordinates' }) {
  const element = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  const markers = useRef(new Map());
  const modelCleanups = useRef(new Map());
  const hasAutoFit = useRef(false);
  useEffect(() => {
    if (!element.current || map.current) return;
    map.current = L.map(element.current, { zoomControl: true, scrollWheelZoom: true }).setView([20.5937, 78.9629], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    const resize = () => {
      if (map.current && element.current?.isConnected) map.current.invalidateSize({ pan: false, debounceMoveend: true });
    };
    const resizeId = setTimeout(resize, 120);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    observer?.observe(element.current);
    window.addEventListener('resize', resize, { passive: true });
    return () => {
      clearTimeout(resizeId);
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      modelCleanups.current.forEach(clean => clean());
      modelCleanups.current.clear();
      markers.current.clear();
      hasAutoFit.current = false;
      map.current?.remove();
      map.current = null;
      layer.current = null;
    };
  }, []);
  useEffect(() => {
    if (!map.current || !layer.current) return;
    const valid = points.filter(coords);
    if (valid.length === 0) hasAutoFit.current = false;
    const seen = new Set();
    valid.forEach(p => {
      const key = String(p.id ?? (String(p.latitude) + ',' + String(p.longitude)));
      seen.add(key);
      const person = p.kind === 'person';
      const status = String(p.status || 'Unknown').toLowerCase();
      const name = escapeHtml(p.name || (person ? 'Driver' : 'Vehicle'));
      const sub = escapeHtml(p.subtitle || '');
      const speed = finiteMetric(p.speedKmh) ? Math.round(Number(p.speedKmh)) + ' km/h' : '—';
      const visual = person ? personVisual(safePhoto(p.photoURL), p.initials) : '<span class="vehicle-svg-fallback">' + vehicleSvg(p.vehicleType, p.vehicleColor) + '</span><canvas class="vehicle-3d-canvas" width="88" height="62" aria-label="3D vehicle model"></canvas>';
      const model = '<div class="float-marker ' + (person ? 'person-marker' : 'vehicle-marker') + ' ' + escapeHtml(status) + '">' +
        '<div class="float-shadow"></div><div class="float-model">' + visual + '</div>' +
        '<div class="float-label"><b>' + name + '</b><span>' + sub + '</span><em class="float-status-label">' + escapeHtml(p.status || 'Unknown') + (gpsAgeLabel(p.gpsAgeSeconds) ? ' · ' + gpsAgeLabel(p.gpsAgeSeconds) : '') + '</em></div></div>';
      const icon = L.divIcon({ className: 'fleet-div-icon', html: model, iconSize: [164, 82], iconAnchor: [82, 73] });
      const popup = '<div class="fleet-popup"><b>' + name + '</b><span>' + sub + '</span><small>Status: ' + escapeHtml(p.status || 'Unknown') + (gpsAgeLabel(p.gpsAgeSeconds) ? ' · GPS fix ' + gpsAgeLabel(p.gpsAgeSeconds) : '') + ' · Speed: ' + speed + '</small>' +
        (finiteMetric(p.accuracy) ? '<small>GPS accuracy: ' + Math.round(Number(p.accuracy)) + ' m</small>' : '') +
        (p.registration ? '<small>Registration: ' + escapeHtml(p.registration) + '</small>' : '') + '</div>';
      const visualSignature = [person ? 'person' : 'vehicle', person ? safePhoto(p.photoURL) : p.vehicleType, person ? p.initials : p.vehicleColor, p.vehicleBodyStyle].join('|');
      let entry = markers.current.get(key);
      if (!entry) {
        const marker = L.marker([Number(p.latitude), Number(p.longitude)], { icon }).addTo(layer.current);
        marker.bindPopup(popup);
        entry = { marker, signature: visualSignature };
        markers.current.set(key, entry);
        if (!person) {
          const canvas = marker.getElement()?.querySelector('.vehicle-3d-canvas');
          if (canvas) modelCleanups.current.set(key, mountVehicle3D(canvas, p.vehicleType, p.vehicleColor, p.vehicleBodyStyle));
        }
      } else {
        entry.marker.setLatLng([Number(p.latitude), Number(p.longitude)]);
        entry.marker.setPopupContent(popup);
        if (entry.signature !== visualSignature) {
          const clean = modelCleanups.current.get(key);
          if (clean) clean();
          modelCleanups.current.delete(key);
          entry.marker.setIcon(icon);
          entry.signature = visualSignature;
          if (!person) {
            const canvas = entry.marker.getElement()?.querySelector('.vehicle-3d-canvas');
            if (canvas) modelCleanups.current.set(key, mountVehicle3D(canvas, p.vehicleType, p.vehicleColor, p.vehicleBodyStyle));
          }
        } else {
          const root = entry.marker.getElement()?.querySelector('.float-marker');
          if (root) {
            root.className = 'float-marker ' + (person ? 'person-marker' : 'vehicle-marker') + ' ' + status;
            const label = root.querySelector('.float-label');
            if (label) {
              const title = label.querySelector('b');
              const detail = label.querySelector('span');
              const freshness = label.querySelector('.float-status-label');
              if (title) title.textContent = p.name || (person ? 'Driver' : 'Vehicle');
              if (detail) detail.textContent = p.subtitle || '';
              if (freshness) freshness.textContent = (p.status || 'Unknown') + (gpsAgeLabel(p.gpsAgeSeconds) ? ' · ' + gpsAgeLabel(p.gpsAgeSeconds) : '');
            }
          }
        }
      }
    });
    for (const [key, entry] of markers.current) {
      if (!seen.has(key)) {
        const clean = modelCleanups.current.get(key);
        if (clean) clean();
        modelCleanups.current.delete(key);
        layer.current.removeLayer(entry.marker);
        markers.current.delete(key);
      }
    }
    if (!hasAutoFit.current && valid.length === 1) {
      map.current.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 15);
      hasAutoFit.current = true;
    } else if (!hasAutoFit.current && valid.length > 1) {
      map.current.fitBounds(L.latLngBounds(valid.map(p => [Number(p.latitude), Number(p.longitude)])), { padding: [42, 42], maxZoom: 15 });
      hasAutoFit.current = true;
    }
  }, [points]);
  return <div className="fleet-map-wrap" style={{ height }}>
    <div ref={element} className="fleet-map" />
    {!points.some(coords) && <div className="fleet-map-empty"><span>📍</span><b>No map positions yet</b><small>{emptyText}</small></div>}
  </div>;
}
