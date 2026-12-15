"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import {
  formatCoordinates,
  parseCoordinates,
  searchPlaces,
} from "@/utils/locationUtils";

export default function LocationInputCard({
  field,
  title,
  badge,
  badgeClassName,
  placeholder,
  value,
  isActive,
  onActivate,
  onSelectLocation,
  onClear,
  onLocateMe,
  isLocating = false,
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [coordError, setCoordError] = useState("");
  const containerRef = useRef(null);
  const skipNextSearchRef = useRef(false);

  // Sync display text when value changes from map click, drag, swap, or geolocation
  useEffect(() => {
    skipNextSearchRef.current = true;
    if (!value) {
      setQuery("");
      setCoordError("");
      return;
    }
    setQuery(value.label || formatCoordinates(value));
    setCoordError("");
  }, [value]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Debounced Nominatim search when user types an address
  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2 || parseCoordinates(trimmed)) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const results = await searchPlaces(trimmed, controller.signal);
        setSuggestions(results);
        setIsOpen(true);
      } catch {
        // Ignore aborted or transient search errors
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleInputChange = (e) => {
    const next = e.target.value;
    setQuery(next);
    setCoordError("");
    if (next.trim().length >= 2) {
      setIsOpen(true);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();

    const parsed = parseCoordinates(query);
    if (parsed) {
      setIsOpen(false);
      setSuggestions([]);
      onSelectLocation({
        ...parsed,
        label: formatCoordinates(parsed),
      });
      return;
    }

    if (suggestions.length > 0) {
      const top = suggestions[0];
      setIsOpen(false);
      setSuggestions([]);
      onSelectLocation({
        lat: top.lat,
        lng: top.lng,
        label: top.shortLabel || top.label,
      });
      return;
    }

    if (query.trim()) {
      setCoordError("Select a search result or enter 'lat, lng' (e.g. 6.5244, 3.3792)");
    }
  };

  const handlePickSuggestion = (item) => {
    setIsOpen(false);
    setSuggestions([]);
    setCoordError("");
    onSelectLocation({
      lat: item.lat,
      lng: item.lng,
      label: item.shortLabel || item.label,
    });
  };

  return (
    <div
      ref={containerRef}
      onClick={onActivate}
      className={`relative rounded-xl border p-3 transition ${
        isActive
          ? "border-sky-500/80 bg-slate-800/90 ring-2 ring-sky-500/20"
          : "border-slate-700 bg-slate-800/50 hover:border-slate-600"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold text-white ${badgeClassName}`}
          >
            {badge}
          </span>
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-200">
            {title}
          </span>
          {isActive && (
            <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
              Map click active
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {onLocateMe && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLocateMe(field);
              }}
              disabled={isLocating}
              title="Use my current location"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-sky-300 transition hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
            >
              <LocateFixed
                className={`h-3 w-3 ${isLocating ? "animate-spin" : ""}`}
              />
              <span>My GPS</span>
            </button>
          )}
          {value && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setQuery("");
                setSuggestions([]);
                setCoordError("");
                onClear?.();
              }}
              title={`Clear ${title}`}
              className="rounded-md p-1 text-slate-400 transition hover:bg-slate-700 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onFocus={onActivate}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-700 bg-slate-900/90 py-2 pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
        />
        {isSearching && (
          <Loader2 className="absolute right-2.5 h-4 w-4 animate-spin text-slate-400" />
        )}
      </div>

      {value && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <MapPin className="h-3 w-3 shrink-0 text-slate-500" />
          <span className="font-mono">{formatCoordinates(value, 5)}</span>
          <span className="text-slate-500">• drag pin on map to fine-tune</span>
        </div>
      )}

      {coordError && (
        <p className="mt-1.5 text-xs text-amber-400">{coordError}</p>
      )}

      {isOpen && suggestions.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-700 bg-slate-900 py-1 shadow-xl">
          {suggestions.map((item, idx) => (
            <li key={`${item.lat}-${item.lng}-${idx}`}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePickSuggestion(item);
                }}
                className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs text-slate-200 transition hover:bg-slate-800 cursor-pointer"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                <span className="line-clamp-2">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
