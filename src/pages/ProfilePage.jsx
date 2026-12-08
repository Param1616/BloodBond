import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

export default function ProfilePage() {
    const { user, donorProfile, loading, refreshMe, showToast } = useAuth();
    const [fullName, setFullName] = useState('');
    const [phone, setPhone] = useState('');
    const [bloodGroup, setBloodGroup] = useState('');
    const [city, setCity] = useState('');
    const [locality, setLocality] = useState('');
    const [availabilityStatus, setAvailabilityStatus] = useState('AVAILABLE');
    const [medicalNotes, setMedicalNotes] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (user) {
            setFullName(user.full_name || '');
            setPhone(user.phone || '');
        }
        if (donorProfile) {
            setBloodGroup(donorProfile.blood_group || '');
            setCity(donorProfile.city || '');
            setLocality(donorProfile.locality || '');
            setAvailabilityStatus(donorProfile.availability_status || 'AVAILABLE');
            setMedicalNotes(donorProfile.medical_notes || '');
        }
    }, [user, donorProfile]);

    if (loading) return <div className="bb-container">Loading profile...</div>;
    if (!user) return <Navigate to="/login" replace />;

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await apiRequest('/auth/me', {
                method: 'PUT',
                body: JSON.stringify({ full_name: fullName.trim(), phone: phone.trim() })
            });
            if (user.role === 'donor') {
                await apiRequest('/donors/me', {
                    method: 'PUT',
                    body: JSON.stringify({
                        blood_group: bloodGroup,
                        city: city.trim(),
                        locality: locality.trim(),
                        availability_status: availabilityStatus,
                        medical_notes: medicalNotes.trim()
                    })
                });
            }
            await refreshMe();
            showToast('Profile saved!', 'success');
        } catch (err) {
            showToast(err.message || 'Failed to save profile', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="bb-container" style={{ maxWidth: 700 }}>
            <div className="bb-card">
                <h1 className="bb-gradient-text" style={{ marginBottom: 6 }}>My Profile</h1>
                <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
                    {user.email} &bull; Role: <strong>{user.role.toUpperCase()}</strong>
                </p>
                <form onSubmit={handleSave}>
                    <div className="bb-grid-2">
                        <div className="bb-form-group">
                            <label>Full Name</label>
                            <input value={fullName} onChange={e => setFullName(e.target.value)} required />
                        </div>
                        <div className="bb-form-group">
                            <label>Phone</label>
                            <input value={phone} onChange={e => setPhone(e.target.value)} />
                        </div>
                    </div>

                    {user.role === 'donor' && (
                        <>
                            <div className="bb-grid-2">
                                <div className="bb-form-group">
                                    <label>Blood Group*</label>
                                    <select value={bloodGroup} onChange={e => setBloodGroup(e.target.value)} required>
                                        <option value="">Select</option>
                                        {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                                            <option key={bg} value={bg}>{bg}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="bb-form-group">
                                    <label>Availability</label>
                                    <select value={availabilityStatus} onChange={e => setAvailabilityStatus(e.target.value)}>
                                        <option value="AVAILABLE">Available</option>
                                        <option value="UNAVAILABLE">Temporarily Unavailable</option>
                                    </select>
                                </div>
                                <div className="bb-form-group">
                                    <label>City*</label>
                                    <input value={city} onChange={e => setCity(e.target.value)} required />
                                </div>
                                <div className="bb-form-group">
                                    <label>Locality</label>
                                    <input value={locality} onChange={e => setLocality(e.target.value)} />
                                </div>
                            </div>
                            <div className="bb-form-group">
                                <label>Notes</label>
                                <textarea rows={3} value={medicalNotes} onChange={e => setMedicalNotes(e.target.value)} />
                            </div>
                        </>
                    )}

                    <button type="submit" className="bb-btn" disabled={saving}>
                        {saving ? 'Saving...' : 'Save Changes'}
                    </button>
                </form>
            </div>
        </div>
    );
}
