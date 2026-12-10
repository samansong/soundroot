"use client";
import { GENRE_GROUPS, isKnownGenre } from "@/lib/genres";

/** Grouped genre picker. A beat saved with a genre that's no longer listed keeps it as the first option. */
export function GenreSelect({ value, onChange }: { value: string; onChange: (genre: string) => void }) {
  return (
    <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
      {value && !isKnownGenre(value) && <option value={value}>{value}</option>}
      {GENRE_GROUPS.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.genres.map((name) => <option key={name} value={name}>{name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
