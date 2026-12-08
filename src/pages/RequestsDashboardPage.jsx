import React, { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';

export default function RequestsDashboardPage() {
    const { user, donorProfile, hospitalProfile, refreshMe, showToast } = useAuth();
    const [tab, setTab] = useState('active');
    const [activeRequests, setActiveRequests] = useState([]);
    const [myRequests, setMyRequests] = useState([]);
    const [responsesByReq, setResponsesByReq] = useState({});
    const [donorResponses, setDonorResponses] = useState([]);
    const [adminData, setAdminData] = useState(null);
    const [filters, setFilters] = useState({ blood_group: '', city: '', urgency: '' });
    const [newReq, setNewReq] = useState({
        blood_group: '', units_required: 1, hospital_name: '', hospital_address: '',
        city: '', urgency: 'URGENT', required_date: new Date().toISOString().split('T')[0],
        patient_name: '', description: ''
    });

    const loadActive = useCallback(async () => {
        const params = new URLSearchParams();
        if (filters.blood_group) params.set('blood_group', filters.blood_group);
        if (filters.city.trim()) params.set('city', filters.city.trim());
        if (filters.urgency) params.set('urgency', filters.urgency);
        const data = await apiRequest(`/requests?${params.toString()}`);
        setActiveRequests(data.requests || []);
    }, [filters]);

    const loadMy = useCallback(async () => {
        if (!user) return;
        const data = await apiRequest('/requests/my');
        setMyRequests(data.requests || []);
    }, [user]);

    const loadDonorHistory = useCallback(async () => {
        if (user?.role !== 'donor') return;
        const data = await apiRequest('/donors/me/responses');
        setDonorResponses(data.responses || []);
    }, [user]);

    const loadAdmin = useCallback(async () => {
        if (user?.role !== 'admin') return;
        const [stats, users, requests, hospitals] = await Promise.all([
            apiRequest('/admin/stats'),
            apiRequest('/admin/users'),
            apiRequest('/admin/requests'),
            apiRequest('/hospitals')
        ]);
        setAdminData({
            stats: stats.stats,
            users: users.users,
            requests: requests.requests,
            hospitals: hospitals.hospitals
        });
    }, [user]);

    useEffect(() => {
        loadActive().catch(() => {});
    }, [loadActive]);

    useEffect(() => {
        if (!user) return;
        if (['recipient', 'hospital', 'admin'].includes(user.role)) loadMy().catch(() => {});
        if (user.role === 'donor') loadDonorHistory().catch(() => {});
        if (user.role === 'admin') loadAdmin().catch(() => {});
    }, [user, loadMy, loadDonorHistory, loadAdmin]);

    const handleCreate = async (e) => {
        e.preventDefault();
        try {
            await apiRequest('/requests', {
                method: 'POST',
                body: JSON.stringify({ ...newReq, units_required: Number(newReq.units_required) })
            });
            showToast('Blood request published!', 'success');
            setNewReq({
                blood_group: '', units_required: 1, hospital_name: '', hospital_address: '',
                city: '', urgency: 'URGENT', required_date: new Date().toISOString().split('T')[0],
                patient_name: '', description: ''
            });
            await Promise.all([loadActive(), loadMy()]);
            setTab('my');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleRespond = async (requestId, status) => {
        try {
            await apiRequest(`/requests/${requestId}/respond`, {
                method: 'POST',
                body: JSON.stringify({
                    response_status: status,
                    message: status === 'ACCEPTED' ? 'Willing to donate. Please contact me.' : ''
                })
            });
            showToast(`Response (${status}) recorded!`, 'success');
            await Promise.all([loadActive(), loadDonorHistory()]);
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const handleStatusChange = async (requestId, status) => {
        try {
            await apiRequest(`/requests/${requestId}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status })
            });
            showToast(`Request marked as ${status}`, 'success');
            await Promise.all([loadMy(), loadActive()]);
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const toggleViewResponses = async (requestId) => {
        try {
            const data = await apiRequest(`/requests/${requestId}/responses`);
            setResponsesByReq(prev => ({ ...prev, [requestId]: data.responses || [] }));
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    const updateAvailability = async (status) => {
        try {
            await apiRequest('/donors/me/availability', {
                method: 'PATCH',
                body: JSON.stringify({ availability_status: status })
            });
            await refreshMe();
            showToast(`Availability set to ${status}`, 'success');
        } catch (err) {
            showToast(err.message, 'error');
        }
    };

    return (
        <div className="bb-container">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
                <div>
                    <h1 className="bb-gradient-text">Blood Requests &amp; Dashboard</h1>
                    <p style={{ color: 'var(--text-secondary)' }}>
                        {user ? `Signed in as ${user.full_name} (${user.role.toUpperCase()})` : 'Sign in to submit requests or respond as a donor.'}
                    </p>
                </div>
                {!user && (
                    <div style={{ display: 'flex', gap: 10 }}>
                        <Link to="/login" className="bb-btn">Login</Link>
                        <Link to="/register" className="bb-btn bb-btn-outline">Register</Link>
                    </div>
                )}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
                <button type="button" className={`bb-btn ${tab === 'active' ? '' : 'bb-btn-outline'}`} onClick={() => setTab('active')}>Active Requests</button>
                {user && ['recipient', 'hospital', 'admin'].includes(user.role) && (
                    <>
                        <button type="button" className={`bb-btn ${tab === 'create' ? '' : 'bb-btn-outline'}`} onClick={() => setTab('create')}>Create Request</button>
                        <button type="button" className={`bb-btn ${tab === 'my' ? '' : 'bb-btn-outline'}`} onClick={() => setTab('my')}>My Requests</button>
                    </>
                )}
                {user?.role === 'donor' && (
                    <button type="button" className={`bb-btn ${tab === 'donor' ? '' : 'bb-btn-outline'}`} onClick={() => setTab('donor')}>My Donor Activity</button>
                )}
                {user?.role === 'admin' && (
                    <button type="button" className={`bb-btn ${tab === 'admin' ? '' : 'bb-btn-outline'}`} onClick={() => setTab('admin')}>Admin Panel</button>
                )}
            </div>

            {tab === 'active' && (
                <div className="bb-card">
                    <div className="bb-grid-3" style={{ marginBottom: 18, alignItems: 'end' }}>
                        <div className="bb-form-group" style={{ marginBottom: 0 }}>
                            <label>Blood Group</label>
                            <select value={filters.blood_group} onChange={e => setFilters(f => ({ ...f, blood_group: e.target.value }))}>
                                <option value="">All</option>
                                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => <option key={bg} value={bg}>{bg}</option>)}
                            </select>
                        </div>
                        <div className="bb-form-group" style={{ marginBottom: 0 }}>
                            <label>City</label>
                            <input value={filters.city} onChange={e => setFilters(f => ({ ...f, city: e.target.value }))} placeholder="City" />
                        </div>
                        <button type="button" className="bb-btn" onClick={loadActive}>Apply Filters</button>
                    </div>
                    <div className="bb-grid-2">
                        {activeRequests.length === 0 ? (
                            <p style={{ color: 'var(--text-secondary)' }}>No active blood requests found.</p>
                        ) : activeRequests.map(r => (
                            <div key={r.id} className="bb-card" style={{ marginBottom: 0 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                    <div style={{ display: 'flex', gap: 6 }}>
                                        <span className="bb-badge bb-badge-blood">{r.blood_group}</span>
                                        <span className={`bb-badge bb-badge-${r.urgency}`}>{r.urgency}</span>
                                        <span className={`bb-badge bb-badge-${r.status}`}>{r.status}</span>
                                    </div>
                                    <span>{r.units_required} unit(s)</span>
                                </div>
                                <h3>{r.hospital_name}</h3>
                                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
                                    {r.hospital_address}, {r.city} &bull; Needed by {r.required_date}
                                </p>
                                <p style={{ fontSize: '0.86rem', marginTop: 6 }}>{r.accepted_count} willing donor(s)</p>
                                {user && ['donor', 'hospital'].includes(user.role) && user.id !== r.requester_id && (
                                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                                        <button type="button" className="bb-btn bb-btn-success bb-btn-sm" onClick={() => handleRespond(r.id, 'ACCEPTED')}>Accept &amp; Help</button>
                                        <button type="button" className="bb-btn bb-btn-outline bb-btn-sm" onClick={() => handleRespond(r.id, 'DECLINED')}>Decline</button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'create' && (
                <div className="bb-card">
                    <h2 style={{ marginBottom: 14 }}>Create Blood Request</h2>
                    <form onSubmit={handleCreate}>
                        <div className="bb-grid-2">
                            <div className="bb-form-group">
                                <label>Blood Group*</label>
                                <select value={newReq.blood_group} onChange={e => setNewReq(p => ({ ...p, blood_group: e.target.value }))} required>
                                    <option value="">Select</option>
                                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => <option key={bg} value={bg}>{bg}</option>)}
                                </select>
                            </div>
                            <div className="bb-form-group">
                                <label>Units Required (1-20)*</label>
                                <input type="number" min="1" max="20" value={newReq.units_required} onChange={e => setNewReq(p => ({ ...p, units_required: e.target.value }))} required />
                            </div>
                            <div className="bb-form-group">
                                <label>Hospital Name*</label>
                                <input value={newReq.hospital_name} onChange={e => setNewReq(p => ({ ...p, hospital_name: e.target.value }))} required />
                            </div>
                            <div className="bb-form-group">
                                <label>Hospital Address*</label>
                                <input value={newReq.hospital_address} onChange={e => setNewReq(p => ({ ...p, hospital_address: e.target.value }))} required />
                            </div>
                            <div className="bb-form-group">
                                <label>City*</label>
                                <input value={newReq.city} onChange={e => setNewReq(p => ({ ...p, city: e.target.value }))} required />
                            </div>
                            <div className="bb-form-group">
                                <label>Urgency*</label>
                                <select value={newReq.urgency} onChange={e => setNewReq(p => ({ ...p, urgency: e.target.value }))}>
                                    <option value="CRITICAL">CRITICAL</option>
                                    <option value="URGENT">URGENT</option>
                                    <option value="NORMAL">NORMAL</option>
                                </select>
                            </div>
                            <div className="bb-form-group">
                                <label>Required Date*</label>
                                <input type="date" value={newReq.required_date} onChange={e => setNewReq(p => ({ ...p, required_date: e.target.value }))} required />
                            </div>
                            <div className="bb-form-group">
                                <label>Patient Name (Optional, kept private)</label>
                                <input value={newReq.patient_name} onChange={e => setNewReq(p => ({ ...p, patient_name: e.target.value }))} />
                            </div>
                        </div>
                        <div className="bb-form-group">
                            <label>Notes</label>
                            <textarea rows={3} value={newReq.description} onChange={e => setNewReq(p => ({ ...p, description: e.target.value }))} />
                        </div>
                        <button type="submit" className="bb-btn">Publish Blood Request</button>
                    </form>
                </div>
            )}

            {tab === 'my' && (
                <div className="bb-card">
                    <h2 style={{ marginBottom: 14 }}>My Blood Requests</h2>
                    <div className="bb-grid-2">
                        {myRequests.length === 0 ? <p>No requests submitted yet.</p> : myRequests.map(r => (
                            <div key={r.id} className="bb-card" style={{ marginBottom: 0 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                                    <span className="bb-badge bb-badge-blood">{r.blood_group}</span>
                                    <span className={`bb-badge bb-badge-${r.status}`}>{r.status}</span>
                                </div>
                                <h3>{r.hospital_name} ({r.city})</h3>
                                <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                                    {r.units_required} unit(s) &bull; {r.response_count} response(s) ({r.accepted_count} accepted)
                                </p>
                                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                                    <button type="button" className="bb-btn bb-btn-outline bb-btn-sm" onClick={() => toggleViewResponses(r.id)}>View Responses</button>
                                    {['OPEN', 'RESPONDED'].includes(r.status) && (
                                        <>
                                            <button type="button" className="bb-btn bb-btn-success bb-btn-sm" onClick={() => handleStatusChange(r.id, 'FULFILLED')}>Mark Fulfilled</button>
                                            <button type="button" className="bb-btn bb-btn-danger bb-btn-sm" onClick={() => handleStatusChange(r.id, 'CANCELLED')}>Cancel</button>
                                        </>
                                    )}
                                </div>
                                {responsesByReq[r.id] && (
                                    <div style={{ marginTop: 10 }}>
                                        {responsesByReq[r.id].length === 0 ? <p style={{ fontSize: '0.85rem' }}>No responses yet.</p> : responsesByReq[r.id].map(resp => (
                                            <div key={resp.id} style={{ padding: 8, background: 'var(--bg-light)', borderRadius: 8, marginTop: 6, fontSize: '0.85rem' }}>
                                                <strong>{resp.donor_name}</strong> ({resp.donor_blood_group || 'N/A'}) — {resp.response_status}
                                                <br />Contact: {resp.donor_phone || resp.donor_email}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'donor' && (
                <div className="bb-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
                        <div>
                            <h2>Donor Availability &amp; History</h2>
                            <p style={{ color: 'var(--text-secondary)' }}>
                                {donorProfile ? `${donorProfile.blood_group} • ${donorProfile.city} • ${donorProfile.availability_status}` : 'Complete your donor profile first.'}
                            </p>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                            <button type="button" className="bb-btn bb-btn-success bb-btn-sm" onClick={() => updateAvailability('AVAILABLE')}>Available</button>
                            <button type="button" className="bb-btn bb-btn-outline bb-btn-sm" onClick={() => updateAvailability('UNAVAILABLE')}>Unavailable</button>
                        </div>
                    </div>
                    {donorResponses.length === 0 ? <p>No responses submitted yet.</p> : donorResponses.map(dr => (
                        <div key={dr.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border-light)' }}>
                            <strong>{dr.hospital_name}</strong> ({dr.city}) &bull; {dr.blood_group} &bull; Your response: <strong>{dr.response_status}</strong> ({dr.request_status})
                        </div>
                    ))}
                </div>
            )}

            {tab === 'admin' && adminData && (
                <div className="bb-card">
                    <h2 style={{ marginBottom: 16 }}>Admin Control Panel</h2>
                    <div className="bb-grid-3" style={{ marginBottom: 20 }}>
                        <div className="bb-card" style={{ marginBottom: 0 }}><strong>Users:</strong> {adminData.stats.totalUsers}</div>
                        <div className="bb-card" style={{ marginBottom: 0 }}><strong>Active Requests:</strong> {adminData.stats.activeRequests}</div>
                        <div className="bb-card" style={{ marginBottom: 0 }}><strong>Verified Hospitals:</strong> {adminData.stats.verifiedHospitals}/{adminData.stats.totalHospitals}</div>
                    </div>
                    <h3>Hospitals</h3>
                    <div className="bb-table-wrap" style={{ marginBottom: 20 }}>
                        <table className="bb-table">
                            <thead><tr><th>Name</th><th>City</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                {adminData.hospitals.map(h => (
                                    <tr key={h.id}>
                                        <td>{h.name}</td><td>{h.city}</td><td>{h.verification_status}</td>
                                        <td>
                                            <button type="button" className="bb-btn bb-btn-success bb-btn-sm" onClick={async () => {
                                                await apiRequest(`/admin/hospitals/${h.id}/verify`, { method: 'PATCH', body: JSON.stringify({ verification_status: 'VERIFIED' }) });
                                                loadAdmin();
                                            }}>Verify</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
