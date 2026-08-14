/**
 * Display formatting helpers. Presentation only — nothing here influences
 * scoring, and nothing here invents information the dataset doesn't carry.
 */

import type { UnitSystem } from '../types/profile';

/**
 * Markers the upstream dataset appends to describe the *media clip* rather than
 * the exercise — the camera angle or the model shown. They carry no training
 * meaning, so they are hidden in the UI. Every other parenthetical ("(with
 * rope)", "(kneeling)") is a real variation and is preserved.
 */
const MEDIA_ONLY_MARKERS = /\s*\((male|female|side pov|back pov|front pov)\)/gi;

/** Turns an upstream exercise name into its display form. */
export function displayName(name: string): string {
  const cleaned = name.replace(MEDIA_ONLY_MARKERS, '').replace(/\s+/g, ' ').trim();
  // Upstream names are lowercase; capitalise the first letter only so that
  // "EZ barbell" style tokens aren't mangled by full title-casing.
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/** Sentence-cases an upstream muscle or equipment token for display. */
export function titleize(token: string): string {
  return token
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Joins a list of tokens into readable prose, e.g. "Glutes, Hamstrings". */
export function muscleList(muscles: string[], limit = 4): string {
  if (muscles.length === 0) return '—';
  const shown = muscles.slice(0, limit).map(titleize);
  const extra = muscles.length - shown.length;
  return extra > 0 ? `${shown.join(', ')} +${extra}` : shown.join(', ');
}

/** Renders minutes as "43 min" or "1 h 15 min". */
export function formatMinutes(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h} h` : `${h} h ${rem} min`;
}

/** Renders seconds as m:ss for the rest timer. */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const KG_PER_LB = 0.45359237;

export function toDisplayWeight(kg: number, units: UnitSystem): number {
  return units === 'metric' ? kg : kg / KG_PER_LB;
}

export function fromDisplayWeight(value: number, units: UnitSystem): number {
  return units === 'metric' ? value : value * KG_PER_LB;
}

export function weightUnit(units: UnitSystem): string {
  return units === 'metric' ? 'kg' : 'lb';
}

/** Formats a weight for display, dropping a trailing ".0". */
export function formatWeight(kg: number, units: UnitSystem): string {
  const v = toDisplayWeight(kg, units);
  const rounded = Math.round(v * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} ${weightUnit(units)}`;
}

/** "Good morning" / "Good afternoon" / "Good evening" from local time. */
export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

/** Formats a total volume figure compactly, e.g. "12.4 t" or "840 kg". */
export function formatVolume(kg: number, units: UnitSystem): string {
  const v = toDisplayWeight(kg, units);
  if (v >= 10000) return `${(v / 1000).toFixed(1)} ${units === 'metric' ? 't' : 'k lb'}`;
  return `${Math.round(v).toLocaleString()} ${weightUnit(units)}`;
}

/** Signed percentage, e.g. "+12%" — used by the progress trend readouts. */
export function formatDelta(percent: number): string {
  const rounded = Math.round(percent);
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}
