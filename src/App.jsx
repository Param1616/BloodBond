import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { WalletProvider } from './context/WalletContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import FindDonorsPage from './pages/FindDonorsPage';
import HospitalsPage from './pages/HospitalsPage';
import RequestsDashboardPage from './pages/RequestsDashboardPage';
import ProfilePage from './pages/ProfilePage';
import ConnectWalletPage from './pages/ConnectWalletPage';
import AboutPage from './pages/AboutPage';

export default function App() {
    return (
        <AuthProvider>
            <WalletProvider>
            <BrowserRouter>
                <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
                    <Navbar />
                    <main style={{ flex: 1 }}>
                        <Routes>
                            <Route path="/" element={<HomePage />} />
                            <Route path="/login" element={<LoginPage />} />
                            <Route path="/register" element={<RegisterPage />} />
                            <Route path="/find-donors" element={<FindDonorsPage />} />
                            <Route path="/hospitals" element={<HospitalsPage />} />
                            <Route path="/requests" element={<RequestsDashboardPage />} />
                            <Route path="/profile" element={<ProfilePage />} />
                            <Route path="/connect" element={<ConnectWalletPage />} />
                            <Route path="/about" element={<AboutPage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </main>
                    <Footer />
                </div>
            </BrowserRouter>
            </WalletProvider>
        </AuthProvider>
    );
}
