import React from 'react';
import { Link } from 'react-router-dom';

export default function AboutPage() {
    return (
        <div className="bb-container">
            <div className="bb-hero">
                <h1 className="bb-gradient-text">About BloodBond</h1>
                <p>
                    BloodBond is a community-driven blood donation and emergency request coordination platform designed
                    to connect voluntary donors, recipients, and verified blood banks quickly and safely.
                </p>
                <Link to="/register" className="bb-btn">Join the Mission</Link>
            </div>
            <div className="bb-grid-3">
                <div className="bb-card">
                    <h3>Our Mission</h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Reduce the time and stress of finding compatible blood donors during critical medical emergencies.</p>
                </div>
                <div className="bb-card">
                    <h3>Privacy First</h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Donor contact details and patient names are protected and only shared with authorized request participants.</p>
                </div>
                <div className="bb-card">
                    <h3>Verified Network</h3>
                    <p style={{ color: 'var(--text-secondary)', marginTop: 8 }}>Hospitals and blood banks go through administrative verification before publishing blood inventory.</p>
                </div>
            </div>
        </div>
    );
}
