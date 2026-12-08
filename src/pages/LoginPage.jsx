import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
    const { login, showToast } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSubmitting(true);
        try {
            await login(email.trim(), password);
            showToast('Signed in successfully!', 'success');
            navigate('/requests');
        } catch (err) {
            setError(err.message || 'Invalid email or password');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="bb-container" style={{ display: 'flex', justifyContent: 'center', paddingTop: 48 }}>
            <div className="bb-card" style={{ width: '100%', maxWidth: 440 }}>
                <h1 className="bb-gradient-text" style={{ marginBottom: 8 }}>Welcome Back</h1>
                <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
                    Sign in to manage blood requests, donor responses, and your profile.
                </p>
                {error && (
                    <div style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', padding: '10px 14px', borderRadius: 8, marginBottom: 16, fontWeight: 600 }}>
                        {error}
                    </div>
                )}
                <form onSubmit={handleSubmit}>
                    <div className="bb-form-group">
                        <label htmlFor="loginEmail">Email Address</label>
                        <input id="loginEmail" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
                    </div>
                    <div className="bb-form-group">
                        <label htmlFor="loginPassword">Password</label>
                        <input id="loginPassword" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
                    </div>
                    <button type="submit" className="bb-btn" style={{ width: '100%' }} disabled={submitting}>
                        {submitting ? 'Signing in...' : 'Sign In'}
                    </button>
                </form>
                <p style={{ textAlign: 'center', marginTop: 18, color: 'var(--text-secondary)' }}>
                    Don&apos;t have an account? <Link to="/register" style={{ color: 'var(--primary-blue)', fontWeight: 600 }}>Register here</Link>
                </p>
            </div>
        </div>
    );
}
