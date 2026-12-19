import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DIFFICULTIES, GENRES, LANGUAGES } from "../types";

interface Props {
  search: string;
  onSearch(value: string): void;
  genre?: string;
  language?: string;
  difficulty?: string;
  sort?: string;
  onFilter(key: "genre" | "language" | "difficulty" | "sort", value?: string): void;
  library?: boolean;
}

export function SearchControls({ search, onSearch, genre, language, difficulty, sort, onFilter, library }: Props) {
  const sorts = library
    ? [["recently_added", "Recently Added"], ["name_asc", "Song Name A-Z"], ["artist_asc", "Artist A-Z"], ["most_sung", "Most Sung"], ["recently_sung", "Recently Sung"], ["favorites_first", "Favorites First"]]
    : [["recently_added", "Recently Added"], ["name_asc", "Song Name A-Z"], ["artist_asc", "Artist A-Z"]];
  return <div className="mb-6 space-y-3">
    <div className="relative"><Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" /><Input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search songs, artists or tags..." className="h-13 pl-12 pr-12 text-base" aria-label="Search songs, artists or tags" />{search && <Button variant="ghost" size="icon" className="absolute right-1.5 top-1.5" onClick={() => onSearch("")} aria-label="Clear search"><X className="size-4" /></Button>}</div>
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <FilterSelect value={genre} placeholder="All genres" values={GENRES.map((v) => [v, v])} onChange={(v) => onFilter("genre", v)} />
      <FilterSelect value={language} placeholder="All languages" values={LANGUAGES.map((v) => [v, v])} onChange={(v) => onFilter("language", v)} />
      <FilterSelect value={difficulty} placeholder="Any difficulty" values={DIFFICULTIES.map((v) => [v, v[0]!.toUpperCase() + v.slice(1)])} onChange={(v) => onFilter("difficulty", v)} />
      <FilterSelect value={sort} placeholder="Sort" values={sorts} onChange={(v) => onFilter("sort", v)} />
    </div>
  </div>;
}

function FilterSelect({ value, placeholder, values, onChange }: { value?: string; placeholder: string; values: string[][]; onChange(value?: string): void }) {
  return <Select value={value || "all"} onValueChange={(next) => onChange(next === "all" ? undefined : next)}><SelectTrigger><SelectValue placeholder={placeholder} /></SelectTrigger><SelectContent><SelectItem value="all">{placeholder}</SelectItem>{values.map(([id, label]) => <SelectItem key={id} value={id!}>{label}</SelectItem>)}</SelectContent></Select>;
}
