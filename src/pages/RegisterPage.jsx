import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
    const { register, showToast } = useAuth();
    const navigate = useNavigate();
    const [step, setStep] = useState(1);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [form, setForm] = useState({
        role: 'donor',
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
        bloodGroup: '',
        hospitalName: '',
        address: '',
        city: '',
        locality: '',
        terms: false
    });

    const update = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

    const handleNext = () => {
        setError('');
        if (step === 1) {
            if (!form.firstName || !form.lastName || !form.email || !form.password || !form.city) {
                setError('Please fill in all required personal fields.');
                return;
            }
            if (form.password.length < 6) {
                setError('Password must be at least 6 characters.');
                return;
            }
            if (form.password !== form.confirmPassword) {
                setError('Passwords do not match.');
                return;
            }
            if (form.role === 'donor' && !form.bloodGroup) {
                setError('Please select your blood group.');
                return;
            }
            if (form.role === 'hospital' && !form.hospitalName) {
                setError('Please enter your hospital or blood bank name.');
                return;
            }
        }
        setStep(s => Math.min(3, s + 1));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.terms) {
            setError('Please accept the terms and privacy policy.');
            return;
        }
        setError('');
        setSubmitting(true);
        try {
            await register({
                full_name: `${form.firstName} ${form.lastName}`.trim(),
                email: form.email.trim(),
                password: form.password,
                role: form.role,
                phone: form.phone.trim(),
                city: form.city.trim(),
                locality: form.locality.trim(),
                address: form.address.trim() || form.city.trim(),
                blood_group: form.role === 'donor' ? form.bloodGroup : undefined,
                hospital_name: form.role === 'hospital' ? form.hospitalName.trim() : undefined
            });
            showToast('Registration successful!', 'success');
            navigate('/requests');
        } catch (err) {
            setError(err.message || 'Registration failed');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="bb-container" style={{ maxWidth: 740 }}>
            <div className="bb-card">
                <h1 className="bb-gradient-text" style={{ marginBottom: 6 }}>Join BloodBond</h1>
                <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
                    Step {step} of 3 &bull; Already registered? <Link to="/login" style={{ color: 'var(--primary-blue)' }}>Login here</Link>
                </p>

                {error && (
                    <div style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    {step === 1 && (
                        <>
                            <div className="bb-grid-2">
                                <div className="bb-form-group">
                                    <label>Account Type*</label>
                                    <select value={form.role} onChange={e => update('role', e.target.value)}>
                                        <option value="donor">Blood Donor</option>
                                        <option value="recipient">Recipient / Patient Family</option>
                                        <option value="hospital">Hospital / Blood Bank</option>
                                    </select>
                                </div>
                                {form.role === 'donor' && (
                                    <div className="bb-form-group">
                                        <label>Blood Group*</label>
                                        <select value={form.bloodGroup} onChange={e => update('bloodGroup', e.target.value)}>
                                            <option value="">Select blood group</option>
                                            {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                                                <option key={bg} value={bg}>{bg}</option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                {form.role === 'hospital' && (
                                    <div className="bb-form-group">
                                        <label>Hospital / Blood Bank Name*</label>
                                        <input value={form.hospitalName} onChange={e => update('hospitalName', e.target.value)} placeholder="Official hospital name" />
                                    </div>
                                )}
                            </div>
                            <div className="bb-grid-2">
                                <div className="bb-form-group">
                                    <label>First Name*</label>
                                    <input value={form.firstName} onChange={e => update('firstName', e.target.value)} required />
                                </div>
                                <div className="bb-form-group">
                                    <label>Last Name*</label>
                                    <input value={form.lastName} onChange={e => update('lastName', e.target.value)} required />
                                </div>
                                <div className="bb-form-group">
                                    <label>Email*</label>
                                    <input type="email" value={form.email} onChange={e => update('email', e.target.value)} required />
                                </div>
                                <div className="bb-form-group">
                                    <label>Phone Number</label>
                                    <input type="tel" value={form.phone} onChange={e => update('phone', e.target.value)} placeholder="+91 98765 43210" />
                                </div>
                                <div className="bb-form-group">
                                    <label>Password* (min 6 chars)</label>
                                    <input type="password" value={form.password} onChange={e => update('password', e.target.value)} required />
                                </div>
                                <div className="bb-form-group">
                                    <label>Confirm Password*</label>
                                    <input type="password" value={form.confirmPassword} onChange={e => update('confirmPassword', e.target.value)} required />
                                </div>
                                <div className="bb-form-group">
                                    <label>City*</label>
                                    <input value={form.city} onChange={e => update('city', e.target.value)} placeholder="e.g., Gurugram" required />
                                </div>
                                <div className="bb-form-group">
                                    <label>Locality / Sector</label>
                                    <input value={form.locality} onChange={e => update('locality', e.target.value)} placeholder="e.g., Sector 50" />
                                </div>
                            </div>
                            <div className="bb-form-group">
                                <label>Street Address</label>
                                <input value={form.address} onChange={e => update('address', e.target.value)} placeholder="Optional address" />
                            </div>
                            <button type="button" className="bb-btn" onClick={handleNext}>Continue</button>
                        </>
                    )}

                    {step === 2 && (
                        <>
                            <h3 style={{ marginBottom: 10 }}>Health &amp; Eligibility Notice</h3>
                            <p style={{ color: 'var(--text-secondary)', marginBottom: 18, lineHeight: 1.6 }}>
                                BloodBond helps coordinate voluntary donors and patients. Actual medical screening, hemoglobin testing, and blood collection are performed exclusively by licensed hospitals and blood banks.
                            </p>
                            <div style={{ display: 'flex', gap: 12 }}>
                                <button type="button" className="bb-btn bb-btn-outline" onClick={() => setStep(1)}>Back</button>
                                <button type="button" className="bb-btn" onClick={handleNext}>Continue</button>
                            </div>
                        </>
                    )}

                    {step === 3 && (
                        <>
                            <h3 style={{ marginBottom: 12 }}>Complete Registration</h3>
                            <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20, cursor: 'pointer' }}>
                                <input type="checkbox" checked={form.terms} onChange={e => update('terms', e.target.checked)} />
                                <span>I agree to the BloodBond Terms of Service and Privacy Policy.</span>
                            </label>
                            <div style={{ display: 'flex', gap: 12 }}>
                                <button type="button" className="bb-btn bb-btn-outline" onClick={() => setStep(2)}>Back</button>
                                <button type="submit" className="bb-btn" disabled={submitting}>
                                    {submitting ? 'Creating Account...' : 'Complete Registration'}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            </div>
        </div>
    );
}
