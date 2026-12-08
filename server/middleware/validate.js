import { isValidBloodGroup } from '../utils/bloodCompatibility.js';

export function sanitizeText(value, maxLen = 500) {
    if (value === undefined || value === null) return '';
    return String(value)
        .replace(/[<>]/g, '')
        .trim()
        .slice(0, maxLen);
}

export function isValidEmail(email) {
    return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone) {
    if (!phone) return true;
    return /^[+\d\s()-]{7,20}$/.test(String(phone).trim());
}

export function isValidDate(dateStr) {
    if (typeof dateStr !== 'string') return false;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
    const d = new Date(dateStr);
    return !Number.isNaN(d.getTime());
}

export { isValidBloodGroup };
