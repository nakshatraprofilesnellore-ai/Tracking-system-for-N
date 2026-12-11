import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coords = p => Number.isFinite(Number(p.latitude)) && Number.isFinite(Number(p.longitude));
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
    setTimeout(resize, 120);
    return () => { map.current?.remove(); map.current = null; layer.current = null; };
  }, []);
  useEffect(() => {
    if (!map.current || !layer.current) return;
    layer.current.clearLayers();
    const valid = points.filter(coords);
    valid.forEach(p => {
      const person = p.kind === 'person';
      const status = p.status || 'Unknown';
      const name = escapeHtml(p.name || (person ? 'Driver' : 'Vehicle'));
      const sub = escapeHtml(p.subtitle || '');
      const speed = Number.isFinite(p.speedKmh) ? Math.round(p.speedKmh) + ' km/h' : '—';
      const html = '<div class="float-marker ' + (person ? 'person-marker' : 'vehicle-marker') + ' ' + status.toLowerCase() + '">' +
        '<div class="float-shadow"></div><div class="float-orb">' + (person ? '👤' : '🚚') + '</div>' +
        '<div class="float-label"><b>' + name + '</b><span>' + sub + '</span></div></div>';
      const icon = L.divIcon({ className: 'fleet-div-icon', html, iconSize: [154, 72], iconAnchor: [77, 65] });
      const marker = L.marker([Number(p.latitude), Number(p.longitude)], { icon }).addTo(layer.current);
      marker.bindPopup('<div class="fleet-popup"><b>' + name + '</b><span>' + sub + '</span><small>Status: ' + escapeHtml(status) + ' · Speed: ' + speed + '</small>' +
        (Number.isFinite(p.accuracy) ? '<small>GPS accuracy: ' + Math.round(p.accuracy) + ' m</small>' : '') + '</div>');
    });
    if (valid.length === 1) map.current.setView([Number(valid[0].latitude), Number(valid[0].longitude)], 15);
    if (valid.length > 1) map.current.fitBounds(L.latLngBounds(valid.map(p => [Number(p.latitude), Number(p.longitude)])), { padding: [35, 35], maxZoom: 15 });
  }, [points]);
  return <div className="fleet-map-wrap" style={{ height }}>
    <div ref={element} className="fleet-map" />
    {!points.some(coords) && <div className="fleet-map-empty"><span>📍</span><b>No map positions yet</b><small>{emptyText}</small></div>}
  </div>;
}
