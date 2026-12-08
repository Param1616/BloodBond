import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function HomePage() {
    const { user } = useAuth();
    const [stats, setStats] = useState({ donors: 0, activeRequests: 0, fulfilledRequests: 0, verifiedHospitals: 0 });
    const [openFaq, setOpenFaq] = useState(0);

    useEffect(() => {
        apiRequest('/stats/public').then(setStats).catch(() => {});
    }, []);

    const faqs = [
        { q: 'How does BloodBond match donors?', a: 'BloodBond uses medically standard RBC blood-group compatibility rules together with city and locality filters to help requesters find compatible donors quickly.' },
        { q: 'Is donor availability medically verified?', a: 'No. Donor availability is self-reported. All donors must undergo standard medical screening at a verified hospital or blood bank prior to donating.' },
        { q: 'Who can create a blood request?', a: 'Registered recipients, patient family members, and verified hospitals can submit blood requests and track donor responses in real time.' },
        { q: 'How does MetaMask integration work on BloodBond?', a: 'MetaMask is completely optional. You can connect your wallet in the navbar or Web3 page to verify wallet ownership via a gas-free cryptographic signature—never exposing personal donor data on-chain.' }
    ];

    const scrollToExplore = () => {
        const el = document.getElementById('core-features');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
    };

    return (
        <div>
            {/* Web3-Inspired Opening Hero */}
            <section className="bb-web3-hero">
                <div className="bb-web3-glow bb-web3-glow-red" aria-hidden="true" />
                <div className="bb-web3-glow bb-web3-glow-blue" aria-hidden="true" />
                <div className="bb-web3-grid-bg" aria-hidden="true" />

                <div className="bb-container bb-web3-hero-inner">
                    <div className="bb-web3-copy">
                        <div className="bb-web3-pill">
                            <span className="bb-web3-dot" />
                            <span>BloodBond</span>
                            <span className="bb-web3-pill-sep">•</span>
                            <span>Real-Time Donor Network</span>
                        </div>

                        <h1 className="bb-web3-title">
                            Connecting Lives Through <span className="bb-web3-accent">Blood Donation</span>
                        </h1>

                        <p className="bb-web3-subtitle">
                            Find donors, discover nearby hospitals, and help save lives through a connected blood donation network.
                        </p>

                        <div className="bb-web3-actions">
                            <Link to="/find-donors" className="bb-btn bb-web3-btn-primary">
                                <i className="fas fa-search-location" /> Find Blood Donors
                            </Link>
                            <Link to="/register" className="bb-btn bb-web3-btn-glass">
                                <i className="fas fa-user-plus" /> Register as a Donor
                            </Link>
                            <button type="button" onClick={scrollToExplore} className="bb-btn bb-web3-btn-ghost">
                                <i className="fas fa-compass" /> Explore BloodBond
                            </button>
                        </div>

                        <div className="bb-web3-quick-bar">
                            {user ? (
                                <Link to="/requests" className="bb-web3-skip-link">
                                    <i className="fas fa-tachometer-alt" /> Enter Dashboard ({user.full_name.split(' ')[0]}) →
                                </Link>
                            ) : (
                                <Link to="/requests" className="bb-web3-skip-link">
                                    Skip intro &amp; view live blood requests →
                                </Link>
                            )}
                            <Link to="/hospitals" className="bb-web3-skip-link">
                                <i className="fas fa-hospital" /> Nearby Blood Banks
                            </Link>
                        </div>
                    </div>

                    {/* Original Healthcare-First Network Visual */}
                    <div className="bb-web3-visual" aria-hidden="true">
                        <div className="bb-web3-card-glass">
                            <svg viewBox="0 0 360 320" className="bb-network-svg" role="img" aria-label="Connected blood donation network">
                                <defs>
                                    <radialGradient id="bbDropGlow" cx="50%" cy="50%" r="50%">
                                        <stop offset="0%" stopColor="#ff3366" stopOpacity="0.45" />
                                        <stop offset="100%" stopColor="#ff3366" stopOpacity="0" />
                                    </radialGradient>
                                    <linearGradient id="bbDropGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                        <stop offset="0%" stopColor="#ff4d79" />
                                        <stop offset="100%" stopColor="#be123c" />
                                    </linearGradient>
                                    <linearGradient id="bbLineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                        <stop offset="0%" stopColor="#ff3366" stopOpacity="0.7" />
                                        <stop offset="100%" stopColor="#3399ff" stopOpacity="0.7" />
                                    </linearGradient>
                                </defs>

                                <circle cx="180" cy="155" r="115" fill="url(#bbDropGlow)" className="bb-pulse-ring" />

                                {/* Network connection lines */}
                                <g stroke="url(#bbLineGrad)" strokeWidth="1.8" strokeDasharray="5 5" className="bb-network-lines">
                                    <line x1="180" y1="155" x2="64" y2="72" />
                                    <line x1="180" y1="155" x2="296" y2="68" />
                                    <line x1="180" y1="155" x2="58" y2="232" />
                                    <line x1="180" y1="155" x2="302" y2="236" />
                                    <line x1="64" y1="72" x2="296" y2="68" strokeOpacity="0.35" />
                                    <line x1="58" y1="232" x2="302" y2="236" strokeOpacity="0.35" />
                                </g>

                                {/* Outer donor & hospital nodes */}
                                <g className="bb-node-float">
                                    <circle cx="64" cy="72" r="20" fill="#0f172a" stroke="#ff3366" strokeWidth="2" />
                                    <text x="64" y="77" textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="700">O-</text>

                                    <circle cx="296" cy="68" r="20" fill="#0f172a" stroke="#10b981" strokeWidth="2" />
                                    <text x="296" y="73" textAnchor="middle" fill="#6ee7b7" fontSize="12" fontWeight="700">+</text>

                                    <circle cx="58" cy="232" r="20" fill="#0f172a" stroke="#3399ff" strokeWidth="2" />
                                    <text x="58" y="237" textAnchor="middle" fill="#93c5fd" fontSize="11" fontWeight="700">A+</text>

                                    <circle cx="302" cy="236" r="20" fill="#0f172a" stroke="#ff3366" strokeWidth="2" />
                                    <text x="302" y="241" textAnchor="middle" fill="#fda4af" fontSize="11" fontWeight="700">B+</text>
                                </g>

                                {/* Central glowing blood drop */}
                                <g className="bb-drop-float">
                                    <path
                                        d="M180 86 C180 86 132 142 132 174 C132 201 153.5 222 180 222 C206.5 222 228 201 228 174 C228 142 180 86 180 86 Z"
                                        fill="url(#bbDropGrad)"
                                        stroke="#fda4af"
                                        strokeWidth="1.5"
                                    />
                                    {/* Heartbeat pulse inside drop */}
                                    <polyline
                                        points="148,176 164,176 171,160 179,192 187,168 193,176 212,176"
                                        fill="none"
                                        stroke="#ffffff"
                                        strokeWidth="2.6"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    />
                                </g>
                            </svg>

                            <div className="bb-web3-mini-stats">
                                <div>
                                    <span className="bb-web3-stat-val">{stats.donors}</span>
                                    <span className="bb-web3-stat-lbl">Donors</span>
                                </div>
                                <div>
                                    <span className="bb-web3-stat-val" style={{ color: '#60a5fa' }}>{stats.activeRequests}</span>
                                    <span className="bb-web3-stat-lbl">Active Requests</span>
                                </div>
                                <div>
                                    <span className="bb-web3-stat-val" style={{ color: '#34d399' }}>{stats.verifiedHospitals}</span>
                                    <span className="bb-web3-stat-lbl">Blood Banks</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Core Features & FAQ */}
            <div className="bb-container">
                <section id="core-features" style={{ marginBottom: 32 }}>
                    <h2 style={{ marginBottom: 16 }}>Core Capabilities</h2>
                    <div className="bb-grid-3">
                        <Link to="/find-donors" className="bb-card bb-feature-card">
                            <h3><i className="fas fa-map-marked-alt" style={{ color: 'var(--primary-red)' }} /> Smart City Map</h3>
                            <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
                                Search any city to smoothly zoom into local RBC-compatible donors, verified hospitals, and emergency requests.
                            </p>
                        </Link>
                        <Link to="/requests" className="bb-card bb-feature-card">
                            <h3><i className="fas fa-bolt" style={{ color: 'var(--primary-blue)' }} /> Emergency Coordination</h3>
                            <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
                                Publish urgent blood requests, track donor responses in real time, and mark requests fulfilled.
                            </p>
                        </Link>
                        <Link to="/connect" className="bb-card bb-feature-card">
                            <h3><i className="fas fa-wallet" style={{ color: '#10b981' }} /> Optional Web3 Identity</h3>
                            <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>
                                Connect MetaMask with gas-free cryptographic verification while keeping all medical &amp; contact data private.
                            </p>
                        </Link>
                    </div>
                </section>

                <section className="bb-card">
                    <h2 style={{ marginBottom: 14 }}>Frequently Asked Questions</h2>
                    {faqs.map((item, idx) => (
                        <div key={item.q} style={{ borderBottom: '1px solid var(--border-light)', padding: '12px 0' }}>
                            <button
                                type="button"
                                onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                                style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', color: 'var(--text-primary)', fontWeight: 700, fontSize: '1rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }}
                            >
                                <span>{item.q}</span>
                                <i className={`fas ${openFaq === idx ? 'fa-chevron-up' : 'fa-chevron-down'}`} />
                            </button>
                            {openFaq === idx && (
                                <p style={{ color: 'var(--text-secondary)', marginTop: 8, lineHeight: 1.5 }}>{item.a}</p>
                            )}
                        </div>
                    ))}
                </section>
            </div>
        </div>
    );
}
