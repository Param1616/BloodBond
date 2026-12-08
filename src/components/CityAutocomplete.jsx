import React, { useEffect, useRef, useState } from 'react';
import { apiRequest } from '../services/api';

export default function CityAutocomplete({
    id = 'city-search-input',
    label = 'City / Location',
    value = '',
    onChange,
    onSelect,
    onClear,
    placeholder = 'Search city (e.g., Gurugram, Prayagraj, New Delhi)'
}) {
    const [suggestions, setSuggestions] = useState([]);
    const [open, setOpen] = useState(false);
    const [searching, setSearching] = useState(false);
    const [searchError, setSearchError] = useState('');
    const [activeIndex, setActiveIndex] = useState(-1);
    const containerRef = useRef(null);
    const skipNextFetchRef = useRef(false);

    useEffect(() => {
        const handleOutside = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    useEffect(() => {
        const q = value.trim();
        if (skipNextFetchRef.current) {
            skipNextFetchRef.current = false;
            return;
        }
        if (q.length < 2) {
            setSuggestions([]);
            setSearchError('');
            setSearching(false);
            return;
        }

        const timer = setTimeout(async () => {
            setSearching(true);
            setSearchError('');
            try {
                const data = await apiRequest(`/map/geocode?q=${encodeURIComponent(q)}`);
                const list = data.results || [];
                setSuggestions(list);
                setActiveIndex(list.length > 0 ? 0 : -1);
                setOpen(true);
                if (list.length === 0) {
                    setSearchError(`No cities found matching "${q}".`);
                }
            } catch (err) {
                setSuggestions([]);
                setOpen(true);
                setSearchError(err.message || 'Geocoding service unavailable.');
            } finally {
                setSearching(false);
            }
        }, 320);

        return () => clearTimeout(timer);
    }, [value]);

    const handlePick = (place) => {
        skipNextFetchRef.current = true;
        onChange(place.display_name);
        setOpen(false);
        setSearchError('');
        setActiveIndex(-1);
        if (onSelect) onSelect(place);
    };

    const handleClearClick = () => {
        skipNextFetchRef.current = true;
        onChange('');
        setSuggestions([]);
        setSearchError('');
        setOpen(false);
        setActiveIndex(-1);
        if (onClear) onClear();
    };

    const handleKeyDown = (e) => {
        if (!open) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex(prev => (suggestions.length ? (prev + 1) % suggestions.length : -1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex(prev => (suggestions.length ? (prev - 1 + suggestions.length) % suggestions.length : -1));
        } else if (e.key === 'Enter' && activeIndex >= 0 && suggestions[activeIndex]) {
            e.preventDefault();
            handlePick(suggestions[activeIndex]);
        } else if (e.key === 'Escape') {
            setOpen(false);
        }
    };

    return (
        <div ref={containerRef} className="bb-autocomplete" style={{ position: 'relative' }}>
            {label && <label htmlFor={id}>{label}</label>}
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                    id={id}
                    type="text"
                    value={value}
                    onChange={(e) => {
                        onChange(e.target.value);
                        if (e.target.value.trim().length >= 2) setOpen(true);
                    }}
                    onFocus={() => {
                        if (suggestions.length > 0 || searchError) setOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={open}
                    aria-autocomplete="list"
                    aria-controls={`${id}-listbox`}
                    style={{ paddingRight: 64 }}
                />
                {searching && (
                    <span
                        aria-label="Searching cities"
                        style={{ position: 'absolute', right: value ? 34 : 12, color: 'var(--text-secondary)', fontSize: '0.85rem' }}
                    >
                        <i className="fas fa-spinner fa-spin" />
                    </span>
                )}
                {value && (
                    <button
                        type="button"
                        onClick={handleClearClick}
                        aria-label="Clear city search"
                        style={{
                            position: 'absolute',
                            right: 10,
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            fontSize: '0.95rem',
                            padding: '4px 6px'
                        }}
                    >
                        <i className="fas fa-times" />
                    </button>
                )}
            </div>

            {open && (suggestions.length > 0 || searchError) && (
                <ul
                    id={`${id}-listbox`}
                    role="listbox"
                    className="bb-autocomplete-list"
                >
                    {searchError && suggestions.length === 0 ? (
                        <li className="bb-autocomplete-empty">
                            <i className="fas fa-exclamation-circle" style={{ marginRight: 8, color: '#f59e0b' }} />
                            {searchError}
                        </li>
                    ) : (
                        suggestions.map((place, idx) => (
                            <li
                                key={place.id}
                                role="option"
                                aria-selected={idx === activeIndex}
                                className={`bb-autocomplete-item ${idx === activeIndex ? 'active' : ''}`}
                                onMouseDown={(e) => {
                                    e.preventDefault();
                                    handlePick(place);
                                }}
                                onMouseEnter={() => setActiveIndex(idx)}
                            >
                                <div>
                                    <i className="fas fa-map-marker-alt" style={{ color: 'var(--primary-red)', marginRight: 8 }} />
                                    <strong>{place.name}</strong>
                                    {(place.state || place.country) && (
                                        <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginLeft: 6 }}>
                                            {[place.state, place.country].filter(Boolean).join(', ')}
                                        </span>
                                    )}
                                </div>
                                <span className="bb-autocomplete-type">{place.type}</span>
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
}
