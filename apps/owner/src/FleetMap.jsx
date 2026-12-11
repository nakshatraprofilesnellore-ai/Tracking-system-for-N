import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coords = p => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude));
const truckSvg = color => { const paint = /^#[0-9a-fA-F]{6}$/.test(color || '') ? color : '#ff9a57'; return '<svg class="model-svg truck-model" viewBox="0 0 76 54" role="img" aria-label="Vehicle"><defs><linearGradient id="truckPaint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".28" stop-color="' + paint + '"/><stop offset="1" stop-color="#9b3e20"/></linearGradient><linearGradient id="truckGlass" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#eafaff"/><stop offset="1" stop-color="#5d91aa"/></linearGradient></defs><ellipse cx="38" cy="47" rx="31" ry="5" fill="#152b3b" opacity=".2"/><path d="M8 14Q8 10 13 10H46Q50 10 50 15V36H8Z" fill="url(#truckPaint)" stroke="#8c492d" stroke-width="1.2"/><path d="M50 20H61L70 30V36H50Z" fill="url(#truckPaint)" stroke="#8c492d" stroke-width="1.2"/><path d="M54 22H60L66 29H54Z" fill="url(#truckGlass)" stroke="#fff" stroke-width="1"/><path d="M12 14H45V18H12Z" fill="#fff" opacity=".55"/><path d="M10 34H68V38H10Z" fill="#713a29" opacity=".35"/><rect x="12" y="37" width="13" height="9" rx="4.5" fill="#17232d"/><rect x="53" y="37" width="13" height="9" rx="4.5" fill="#17232d"/><circle cx="18.5" cy="41.5" r="2.5" fill="#b9c4ca"/><circle cx="59.5" cy="41.5" r="2.5" fill="#b9c4ca"/><path d="M9 30H13V34H9ZM66 31H70V34H66Z" fill="#fff2be"/></svg>'; };
const safePhoto = value => { const url = String(value || ''); return url.startsWith('https://') || url.startsWith('http://') ? url : ''; };
const personVisual = (photo, initials) => photo
  ? '<img class="profile-photo" src="' + escapeHtml(photo) + '" alt="" referrerpolicy="no-referrer"/>'
  : '<span class="profile-initials">' + escapeHtml(initials || 'DR') + '</span>';
export default function FleetMap({ points = [], height = 390, emptyText = 'Waiting for verified GPS coordinates' }) {
  const element = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);
  useEffect(() => {
    if (!element.current || map.current) return;
    map.current = L.map(element.current, { zoomControl: true, scrollWheelZoom: true }).setView([20.5937, 78.9629], 5);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors', maxZoom: 19
    }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    const resize = () => map.current && map.current.invalidateSize();
    const resizeId = setTimeout(resize, 120);
    return () => { clearTimeout(resizeId); map.current?.remove(); map.current = null; layer.current = null; };
  }, []);
  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    const valid = points.filter(coords);
    valid.forEach(p => {
      const person = p.kind === 'person';
      const status = String(p.status || 'Unknown').toLowerCase();
      const name = escapeHtml(p.name || (person ? 'Driver' : 'Vehicle'));
      const sub = escapeHtml(p.subtitle || '');
      const speed = p.speedKmh !== null && p.speedKmh !== undefined && Number.isFinite(Number(p.speedKmh)) ? Math.round(Number(p.speedKmh)) + ' km/h' : '—';
      const visual = person ? personVisual(safePhoto(p.photoURL), p.initials) : truckSvg(p.vehicleColor);
      const model = '<div class="float-marker ' + (person ? 'person-marker' : 'vehicle-marker') + ' ' + escapeHtml(status) + '">' +
        '<div class="float-shadow"></div><div class="float-model">' + visual + '</div>' +
        '<div class="float-label"><b>' + name + '</b><span>' + sub + '</span></div></div>';
      const icon = L.divIcon({ className: 'fleet-div-icon', html: model, iconSize: [164, 82], iconAnchor: [82, 73] });
      const marker = L.marker([Number(p.latitude), Number(p.longitude)], { icon }).addTo(layer.current);
      marker.bindPopup('<div class="fleet-popup"><b>' + name + '</b><span>' + sub + '</span><small>Status: ' + escapeHtml(p.status || 'Unknown') + ' · Speed: ' + speed + '</small>' +
        (p.accuracy !== null && p.accuracy !== undefined && Number.isFinite(Number(p.accuracy)) ? '<small>GPS accuracy: ' + Math.round(Number(p.accuracy)) + ' m</small>' : '') +
        (p.registration ? '<small>Registration: ' + escapeHtml(p.registration) + '</small>' : '') + '</div>');
    });
    if (valid.length === 1) map.current.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 15);
    if (valid.length > 1) map.current.fitBounds(L.latLngBounds(valid.map(p => [Number(p.latitude), Number(p.longitude)])), { padding: [42, 42], maxZoom: 15 });
  }, [points]);
  return <div className="fleet-map-wrap" style={{ height }}>
    <div ref={element} className="fleet-map" />
    {!points.some(coords) && <div className="fleet-map-empty"><span>📍</span><b>No map positions yet</b><small>{emptyText}</small></div>}
  </div>;
}
