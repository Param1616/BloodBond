import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../services/api';
import CityAutocomplete from '../components/CityAutocomplete';
import BloodBondMap from '../components/BloodBondMap';

export default function FindDonorsPage() {
    const [bloodGroup, setBloodGroup] = useState('');
    const [cityInput, setCityInput] = useState('');
    const [selectedCity, setSelectedCity] = useState(null);
    const [donors, setDonors] = useState([]);
    const [mapEntities, setMapEntities] = useState({ donors: [], hospitals: [], requests: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchResults = async (cityQuery, bgQuery) => {
        setLoading(true);
        setError('');
        try {
            const donorParams = new URLSearchParams();
            const mapParams = new URLSearchParams();
            if (bgQuery) {
                donorParams.set('blood_group', bgQuery);
                mapParams.set('blood_group', bgQuery);
            }
            if (cityQuery) {
                donorParams.set('city', cityQuery);
                mapParams.set('city', cityQuery);
            }
            const [donorData, entityData] = await Promise.all([
                apiRequest(`/donors?${donorParams.toString()}`),
                apiRequest(`/map/entities?${mapParams.toString()}`)
            ]);
            setDonors(donorData.donors || []);
            setMapEntities({
                donors: entityData.donors || [],
                hospitals: entityData.hospitals || [],
                requests: entityData.requests || []
            });
        } catch (err) {
            setError(err.message || 'Failed to load donors and map data.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchResults('', '');
    }, []);

    const handleSelectCity = (place) => {
        setSelectedCity(place);
        fetchResults(place.name, bloodGroup);
    };

    const handleClearCity = () => {
        setSelectedCity(null);
        setCityInput('');
        fetchResults('', bloodGroup);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmed = cityInput.trim();
        if (!trimmed) {
            setSelectedCity(null);
            fetchResults('', bloodGroup);
            return;
        }
        // If user already selected a matching city object, use its name; otherwise geocode it first
        if (selectedCity && selectedCity.display_name.toLowerCase() === trimmed.toLowerCase()) {
            fetchResults(selectedCity.name, bloodGroup);
            return;
        }
        try {
            const geo = await apiRequest(`/map/geocode?q=${encodeURIComponent(trimmed)}`);
            const first = (geo.results || [])[0];
            if (first) {
                setSelectedCity(first);
                setCityInput(first.display_name);
                fetchResults(first.name, bloodGroup);
            } else {
                setSelectedCity(null);
                setError(`City "${trimmed}" not found.`);
                fetchResults(trimmed, bloodGroup);
            }
        } catch (err) {
            setError(err.message || 'Geocoding service unavailable.');
            fetchResults(trimmed, bloodGroup);
        }
    };

    return (
        <div className="bb-container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
                <div>
                    <h1 className="bb-gradient-text">Find Compatible Blood Donors</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>
                        Search by recipient blood group and city to zoom the live network map and discover compatible donors &amp; blood banks.
                    </p>
                </div>
                <Link to="/register" className="bb-btn">Become a Donor</Link>
            </div>

            <form className="bb-card" onSubmit={handleSubmit}>
                <div className="bb-grid-3" style={{ alignItems: 'end' }}>
                    <div className="bb-form-group" style={{ marginBottom: 0 }}>
                        <label htmlFor="donorBloodGroup">Recipient Blood Group</label>
                        <select id="donorBloodGroup" value={bloodGroup} onChange={e => setBloodGroup(e.target.value)}>
                            <option value="">All Blood Groups</option>
                            {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                                <option key={bg} value={bg}>{bg}</option>
                            ))}
                        </select>
                    </div>
                    <div className="bb-form-group" style={{ marginBottom: 0 }}>
                        <CityAutocomplete
                            id="donorCitySearch"
                            label="City"
                            value={cityInput}
                            onChange={setCityInput}
                            onSelect={handleSelectCity}
                            onClear={handleClearCity}
                            placeholder="e.g., Gurugram, Prayagraj, New Delhi"
                        />
                    </div>
                    <button type="submit" className="bb-btn">
                        <i className="fas fa-search" /> Search Donors
                    </button>
                </div>
            </form>

            <div className="bb-card" style={{ padding: 14 }}>
                <BloodBondMap
                    selectedCity={selectedCity}
                    donors={mapEntities.donors}
                    hospitals={mapEntities.hospitals}
                    requests={mapEntities.requests}
                    loading={loading}
                    error={error}
                    height={380}
                />
            </div>

            {error && <p style={{ color: '#ef4444', marginBottom: 14 }}>{error}</p>}
            {loading ? (
                <p>Loading donors...</p>
            ) : donors.length === 0 ? (
                <div className="bb-card">
                    <p style={{ color: 'var(--text-secondary)' }}>
                        No compatible donors found{selectedCity ? ` in ${selectedCity.name}` : ''} for these filters.
                    </p>
                </div>
            ) : (
                <div className="bb-grid-3">
                    {donors.map(d => (
                        <div key={d.id} className="bb-card" style={{ marginBottom: 0 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                <span className="bb-badge bb-badge-blood">{d.blood_group}</span>
                                <span className={`bb-badge ${d.availability_status === 'AVAILABLE' ? 'bb-badge-FULFILLED' : 'bb-badge-CANCELLED'}`}>
                                    {d.availability_status}
                                </span>
                            </div>
                            <h3>{d.full_name}</h3>
                            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 6 }}>
                                <i className="fas fa-map-marker-alt" /> {[d.locality, d.city].filter(Boolean).join(', ')}
                            </p>
                            {bloodGroup && (
                                <p style={{ fontSize: '0.82rem', color: 'var(--primary-blue)', marginTop: 6, fontWeight: 600 }}>
                                    Match: {d.match_type}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
