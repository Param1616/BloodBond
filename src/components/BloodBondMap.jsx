import React, { useEffect, useRef } from 'react';

const DEFAULT_CENTER = [22.5937, 78.9629];
const DEFAULT_ZOOM = 4.5;

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function createPinIcon(L, color, iconClass, pulse = false) {
    return L.divIcon({
        className: 'bb-map-pin-wrapper',
        html: `<div class="bb-map-pin ${pulse ? 'bb-map-pin-pulse' : ''}" style="background:${color};"><i class="fas ${iconClass}"></i></div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 30],
        popupAnchor: [0, -28]
    });
}

function getOffsetCoords(baseLat, baseLon, index, total) {
    if (total <= 1) return [baseLat, baseLon];
    const angle = (index / Math.max(total, 1)) * Math.PI * 2;
    const radius = 0.012 + (index % 3) * 0.006;
    return [
        baseLat + Math.sin(angle) * radius,
        baseLon + Math.cos(angle) * radius
    ];
}

export default function BloodBondMap({
    selectedCity = null,
    donors = [],
    hospitals = [],
    requests = [],
    loading = false,
    error = '',
    height = 380
}) {
    const mapRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const markersRef = useRef(null);
    const lastZoomKeyRef = useRef('__initial__');

    // Initialize Leaflet map once
    useEffect(() => {
        if (!window.L || !mapRef.current || mapInstanceRef.current) return;
        const L = window.L;
        const map = L.map(mapRef.current, { zoomControl: true }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);
        markersRef.current = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;

        return () => {
            map.remove();
            mapInstanceRef.current = null;
            markersRef.current = null;
        };
    }, []);

    // Smoothly zoom/fly when selectedCity changes (preserving manual pan/zoom afterwards)
    useEffect(() => {
        const map = mapInstanceRef.current;
        if (!map) return;

        const nextKey = selectedCity
            ? `${selectedCity.lat},${selectedCity.lon},${selectedCity.display_name}`
            : '__none__';

        if (lastZoomKeyRef.current === nextKey) return;
        lastZoomKeyRef.current = nextKey;

        if (!selectedCity) {
            map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.9 });
            return;
        }

        if (Array.isArray(selectedCity.boundingbox) && selectedCity.boundingbox.length === 4) {
            const [south, north, west, east] = selectedCity.boundingbox;
            map.flyToBounds(
                [[south, west], [north, east]],
                { padding: [36, 36], maxZoom: 13, duration: 1.1 }
            );
        } else {
            map.flyTo([selectedCity.lat, selectedCity.lon], 12, { duration: 1.1 });
        }
    }, [selectedCity]);

    // Update markers whenever entities or selectedCity change
    useEffect(() => {
        const L = window.L;
        const map = mapInstanceRef.current;
        const layer = markersRef.current;
        if (!L || !map || !layer) return;

        layer.clearLayers();

        const hospitalIcon = createPinIcon(L, '#10b981', 'fa-hospital');
        const donorIcon = createPinIcon(L, '#ff3366', 'fa-tint');
        const requestIcon = createPinIcon(L, '#f59e0b', 'fa-exclamation', true);

        const cityCenter = selectedCity
            ? [selectedCity.lat, selectedCity.lon]
            : null;

        // 1. Hospitals & Blood Banks
        hospitals.forEach((h, idx) => {
            const hasCoords = Number.isFinite(Number(h.latitude)) && Number.isFinite(Number(h.longitude));
            const coords = hasCoords
                ? [Number(h.latitude), Number(h.longitude)]
                : cityCenter
                    ? getOffsetCoords(cityCenter[0], cityCenter[1], idx, hospitals.length + 1)
                    : null;
            if (!coords) return;

            const invList = (h.inventory || [])
                .filter(i => i.units_available > 0)
                .map(i => `${escapeHtml(i.blood_group)}: ${i.units_available}u`)
                .join(' · ');

            L.marker(coords, { icon: hospitalIcon })
                .addTo(layer)
                .bindPopup(`
                    <div style="min-width:190px">
                        <div style="font-weight:700;color:#10b981;margin-bottom:4px;">🏥 ${escapeHtml(h.name)}</div>
                        <div style="font-size:12px;margin-bottom:4px;">${escapeHtml(h.address)}, ${escapeHtml(h.city)}</div>
                        <div style="font-size:12px;">Status: <strong>${escapeHtml(h.verification_status)}</strong></div>
                        ${invList ? `<div style="font-size:11px;margin-top:4px;color:#475569;">${invList}</div>` : ''}
                    </div>
                `);
        });

        // 2. Privacy-safe Available Donors (only placed when we have cityCenter or matching hospital coords)
        const fallbackCenter = cityCenter || (hospitals[0] && hospitals[0].latitude ? [hospitals[0].latitude, hospitals[0].longitude] : DEFAULT_CENTER);
        donors.forEach((d, idx) => {
            const coords = getOffsetCoords(fallbackCenter[0], fallbackCenter[1], idx, donors.length);
            const name = d.display_name || d.full_name || 'Available Donor';
            const locationText = [d.locality, d.city].filter(Boolean).join(', ');
            L.marker(coords, { icon: donorIcon })
                .addTo(layer)
                .bindPopup(`
                    <div style="min-width:170px">
                        <div style="font-weight:700;color:#ff3366;margin-bottom:4px;">🩸 ${escapeHtml(name)}</div>
                        <div style="font-size:12px;">Blood Group: <strong>${escapeHtml(d.blood_group)}</strong></div>
                        <div style="font-size:12px;">Area: ${escapeHtml(locationText)}</div>
                        <div style="font-size:11px;margin-top:3px;color:#10b981;font-weight:600;">${escapeHtml(d.availability_status || 'AVAILABLE')}</div>
                    </div>
                `);
        });

        // 3. Emergency Blood Requests
        requests.forEach((r, idx) => {
            const coords = getOffsetCoords(fallbackCenter[0] + 0.008, fallbackCenter[1] - 0.008, idx, requests.length);
            L.marker(coords, { icon: requestIcon })
                .addTo(layer)
                .bindPopup(`
                    <div style="min-width:180px">
                        <div style="font-weight:700;color:#f59e0b;margin-bottom:4px;">🚨 ${escapeHtml(r.urgency)} Request</div>
                        <div style="font-size:12px;">Blood Needed: <strong>${escapeHtml(r.blood_group)}</strong> (${r.units_required}u)</div>
                        <div style="font-size:12px;">Hospital: ${escapeHtml(r.hospital_name)}</div>
                        <div style="font-size:11px;color:#475569;">${escapeHtml([r.locality, r.city].filter(Boolean).join(', '))}</div>
                    </div>
                `);
        });
    }, [donors, hospitals, requests, selectedCity]);

    const totalMarkers = donors.length + hospitals.length + requests.length;

    return (
        <div className="bb-map-shell">
            <div className="bb-map-toolbar">
                <div className="bb-map-legend">
                    <span><i className="fas fa-circle" style={{ color: '#ff3366' }} /> Donors ({donors.length})</span>
                    <span><i className="fas fa-circle" style={{ color: '#10b981' }} /> Hospitals ({hospitals.length})</span>
                    <span><i className="fas fa-circle" style={{ color: '#f59e0b' }} /> Emergency Requests ({requests.length})</span>
                </div>
                {selectedCity && (
                    <span className="bb-map-city-pill">
                        <i className="fas fa-crosshairs" /> {selectedCity.display_name}
                    </span>
                )}
            </div>

            <div style={{ position: 'relative' }}>
                <div ref={mapRef} style={{ width: '100%', height, borderRadius: 12 }} />

                {loading && (
                    <div className="bb-map-overlay">
                        <i className="fas fa-spinner fa-spin" /> Loading map data...
                    </div>
                )}

                {!loading && error && (
                    <div className="bb-map-banner bb-map-banner-error">
                        <i className="fas fa-exclamation-triangle" /> {error}
                    </div>
                )}

                {!loading && !error && selectedCity && totalMarkers === 0 && (
                    <div className="bb-map-banner">
                        <i className="fas fa-info-circle" /> No donors, hospitals, or active requests found in <strong>{selectedCity.name}</strong> yet.
                    </div>
                )}
            </div>
        </div>
    );
}
