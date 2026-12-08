import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWallet } from '../context/WalletContext';

export default function ConnectWalletPage() {
    const { user } = useAuth();
    const {
        account,
        shortAddress,
        networkLabel,
        isSupportedNetwork,
        connected,
        hasProvider,
        connecting,
        signing,
        error,
        connectWallet,
        disconnectWallet,
        signInWithWallet
    } = useWallet();

    return (
        <div className="bb-container" style={{ maxWidth: 720 }}>
            <div className="bb-card" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '2.2rem', color: 'var(--primary-red)', marginBottom: 10 }}>
                    <i className="fas fa-wallet" />
                </div>
                <h1 className="bb-gradient-text" style={{ marginBottom: 10 }}>MetaMask &amp; Web3 Identity</h1>
                <p style={{ color: 'var(--text-secondary)', marginBottom: 24, lineHeight: 1.6 }}>
                    Connect your MetaMask browser wallet for optional gas-free cryptographic verification.
                    All donor profiles, phone numbers, and medical records remain strictly private in BloodBond&apos;s protected database.
                </p>

                {error && (
                    <div style={{ background: 'rgba(239,68,68,0.12)', color: '#ef4444', padding: '12px 16px', borderRadius: 10, marginBottom: 18, fontWeight: 600 }}>
                        <i className="fas fa-exclamation-triangle" style={{ marginRight: 8 }} />
                        {error}
                    </div>
                )}

                {!hasProvider && !connected && (
                    <div style={{ background: 'rgba(245,158,11,0.12)', color: '#d97706', padding: '12px 16px', borderRadius: 10, marginBottom: 18, fontSize: '0.92rem' }}>
                        <strong>MetaMask not detected:</strong> Install the{' '}
                        <a href="https://metamask.io/download/" target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
                            MetaMask browser extension
                        </a>{' '}
                        to connect your wallet. Standard email/password login continues to work without a wallet.
                    </div>
                )}

                {connected ? (
                    <div style={{ textAlign: 'left', background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.28)', borderRadius: 14, padding: 20, marginBottom: 20 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                            <span style={{ fontWeight: 700, color: '#10b981' }}>
                                <i className="fas fa-check-circle" /> Wallet Connected
                            </span>
                            <span className="bb-badge" style={{ background: isSupportedNetwork ? 'rgba(51,153,255,0.15)' : 'rgba(245,158,11,0.2)', color: isSupportedNetwork ? 'var(--primary-blue)' : '#d97706' }}>
                                {networkLabel}
                            </span>
                        </div>

                        <p style={{ marginBottom: 8 }}>
                            <strong>Address:</strong> <code>{shortAddress}</code>
                        </p>
                        <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 16 }}>
                            Account: {user ? `${user.full_name} (${user.wallet_address ? 'Wallet linked' : 'Not yet linked'})` : 'Not signed into BloodBond'}
                        </p>

                        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                            <button type="button" className="bb-btn" onClick={signInWithWallet} disabled={signing}>
                                <i className="fas fa-signature" />{' '}
                                {signing
                                    ? 'Waiting for Signature...'
                                    : user
                                        ? 'Verify & Link Wallet to Account'
                                        : 'Sign In with Wallet (Gas-Free)'}
                            </button>
                            <button type="button" className="bb-btn bb-btn-danger" onClick={disconnectWallet}>
                                Disconnect Wallet
                            </button>
                        </div>
                    </div>
                ) : (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <button type="button" className="bb-btn" onClick={connectWallet} disabled={connecting}>
                            <i className="fas fa-wallet" /> {connecting ? 'Connecting...' : 'Connect Wallet'}
                        </button>
                        <Link to="/find-donors" className="bb-btn bb-btn-outline">
                            Continue Without Wallet
                        </Link>
                    </div>
                )}

                <p style={{ marginTop: 20, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    No gas fees are ever charged to search donors, register, or verify your wallet.
                </p>
            </div>
        </div>
    );
}
