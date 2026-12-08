import React from 'react';
import { Link } from 'react-router-dom';

export default function Footer() {
    return (
        <footer className="bb-footer">
            <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
                <Link to="/">Home</Link>
                <Link to="/find-donors">Find Donors</Link>
                <Link to="/hospitals">Hospitals</Link>
                <Link to="/requests">Blood Requests</Link>
                <Link to="/about">About</Link>
                <Link to="/connect">Web3 Wallet</Link>
            </div>
            <p>BloodBond — Connect to Save Lives &bull; Informational donor matching only; medical screening is performed by verified blood banks.</p>
        </footer>
    );
}
