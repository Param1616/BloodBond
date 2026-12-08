import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';

export default function Navbar() {
    const { user, theme, toggleTheme, logout } = useAuth();
    const { connected, shortAddress, networkLabel, connecting, connectWallet } = useWallet();
    const navigate = useNavigate();

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    return (
        <header className="bb-header">
            <nav className="bb-nav">
                <Link to="/" className="bb-logo">
                    <img src="/logo of capstone.png" alt="BloodBond Logo" />
                    <div>
                        <span className="red">Blood</span>
                        <span className="blue">Bond</span>
                    </div>
                </Link>

                <div className="bb-nav-links">
                    <NavLink to="/" end><i className="fas fa-home" /> Home</NavLink>
                    <NavLink to="/find-donors"><i className="fas fa-search" /> Find Donors</NavLink>
                    <NavLink to="/hospitals"><i className="fas fa-hospital" /> Hospitals</NavLink>
                    <NavLink to="/requests"><i className="fas fa-hand-holding-medical" /> Requests</NavLink>
                    <NavLink to="/about"><i className="fas fa-info-circle" /> About</NavLink>
                    <NavLink to="/connect"><i className="fas fa-wallet" /> Web3</NavLink>
                </div>

                <div className="bb-nav-right">
                    {connected ? (
                        <Link to="/connect" className="bb-wallet-pill" title={`Connected: ${shortAddress} (${networkLabel})`}>
                            <span className="bb-wallet-dot" />
                            <span>{shortAddress}</span>
                            <span className="bb-wallet-net">{networkLabel}</span>
                        </Link>
                    ) : (
                        <button
                            type="button"
                            className="bb-btn bb-btn-outline bb-btn-sm"
                            onClick={connectWallet}
                            disabled={connecting}
                        >
                            <i className="fas fa-wallet" /> {connecting ? 'Connecting...' : 'Connect Wallet'}
                        </button>
                    )}

                    <button
                        type="button"
                        className="bb-theme-btn"
                        onClick={toggleTheme}
                        aria-label="Toggle theme"
                    >
                        <i className={`fas ${theme === 'dark' ? 'fa-sun' : 'fa-moon'}`} />
                    </button>

                    {user ? (
                        <>
                            <Link to="/profile" className="bb-btn bb-btn-sm">
                                <i className="fas fa-user-circle" /> {user.full_name.split(' ')[0]} ({user.role})
                            </Link>
                            <button type="button" className="bb-btn bb-btn-outline bb-btn-sm" onClick={handleLogout}>
                                Logout
                            </button>
                        </>
                    ) : (
                        <>
                            <Link to="/login" className="bb-btn bb-btn-outline bb-btn-sm">Login</Link>
                            <Link to="/register" className="bb-btn bb-btn-sm">Register</Link>
                        </>
                    )}
                </div>
            </nav>
        </header>
    );
}
