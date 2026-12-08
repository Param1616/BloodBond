import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import CityAutocomplete from '../components/CityAutocomplete';
import BloodBondMap from '../components/BloodBondMap';

export default function HospitalsPage() {
    const [hospitals, setHospitals] = useState([]);
    const [mapEntities, setMapEntities] = useState({ donors: [], hospitals: [], requests: [] });
    const [cityInput, setCityInput] = useState('');
    const [selectedCity, setSelectedCity] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadHospitals = async (cityQuery = '') => {
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams();
            if (cityQuery) params.set('city', cityQuery);
            const [hospData, entityData] = await Promise.all([
                apiRequest(`/hospitals?${params.toString()}`),
                apiRequest(`/map/entities?${params.toString()}`)
            ]);
            setHospitals(hospData.hospitals || []);
            setMapEntities({
                donors: entityData.donors || [],
                hospitals: entityData.hospitals || [],
                requests: entityData.requests || []
            });
        } catch (err) {
            setError(err.message || 'Failed to load hospitals.');
            setHospitals([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadHospitals('');
    }, []);

    const handleSelectCity = (place) => {
        setSelectedCity(place);
        loadHospitals(place.name);
    };

    const handleClearCity = () => {
        setSelectedCity(null);
        setCityInput('');
        loadHospitals('');
    };

    const handleFilterSubmit = async (e) => {
        e.preventDefault();
        const trimmed = cityInput.trim();
        if (!trimmed) {
            handleClearCity();
            return;
        }
        if (selectedCity && selectedCity.display_name.toLowerCase() === trimmed.toLowerCase()) {
            loadHospitals(selectedCity.name);
            return;
        }
        try {
            const geo = await apiRequest(`/map/geocode?q=${encodeURIComponent(trimmed)}`);
            const first = (geo.results || [])[0];
            if (first) {
                setSelectedCity(first);
                setCityInput(first.display_name);
                loadHospitals(first.name);
            } else {
                setSelectedCity(null);
                setError(`City "${trimmed}" not found.`);
                loadHospitals(trimmed);
            }
        } catch (err) {
            setError(err.message || 'Geocoding service unavailable.');
            loadHospitals(trimmed);
        }
    };

    return (
        <div className="bb-container">
            <h1 className="bb-gradient-text" style={{ marginBottom: 6 }}>Hospitals &amp; Blood Banks</h1>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
                Browse verified hospitals and blood banks, inspect blood unit availability, and zoom into any city.
            </p>

            <form className="bb-card" onSubmit={handleFilterSubmit}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
                    <div className="bb-form-group" style={{ flex: 1, minWidth: 240, marginBottom: 0 }}>
                        <CityAutocomplete
                            id="hospitalCitySearch"
                            label="Search City"
                            value={cityInput}
                            onChange={setCityInput}
                            onSelect={handleSelectCity}
                            onClear={handleClearCity}
                            placeholder="Filter by city (e.g., Gurugram, New Delhi, Mumbai)"
                        />
                    </div>
                    <button type="submit" className="bb-btn">
                        <i className="fas fa-filter" /> Filter Hospitals
                    </button>
                </div>
            </form>

            <div className="bb-card" style={{ padding: 14 }}>
                <BloodBondMap
                    selectedCity={selectedCity}
                    donors={mapEntities.donors}
                    hospitals={hospitals}
                    requests={mapEntities.requests}
                    loading={loading}
                    error={error}
                    height={360}
                />
            </div>

            {loading ? <p>Loading hospitals...</p> : hospitals.length === 0 ? (
                <div className="bb-card">
                    <p style={{ color: 'var(--text-secondary)' }}>
                        No hospitals or blood banks found{selectedCity ? ` in ${selectedCity.name}` : ''}.
                    </p>
                </div>
            ) : (
                <div className="bb-grid-2">
                    {hospitals.map(h => (
                        <div key={h.id} className="bb-card" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                                <h3>{h.name}</h3>
                                <span className={`bb-badge ${h.verification_status === 'VERIFIED' ? 'bb-badge-FULFILLED' : 'bb-badge-RESPONDED'}`}>
                                    {h.verification_status}
                                </span>
                            </div>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                <i className="fas fa-map-marker-alt" /> {h.address}, {h.city}
                            </p>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
                                <i className="fas fa-phone" /> {h.contact_number}
                            </p>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                                {(h.inventory || []).filter(i => i.units_available > 0).map(i => (
                                    <span key={i.blood_group} className="bb-badge bb-badge-blood">
                                        {i.blood_group}: {i.units_available}u
                                    </span>
                                ))}
                            </div>
                            <div style={{ marginTop: 14 }}>
                                <a
                                    className="bb-btn bb-btn-outline bb-btn-sm"
                                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.address} ${h.city}`)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                >
                                    <i className="fas fa-directions" /> Google Maps
                                </a>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
