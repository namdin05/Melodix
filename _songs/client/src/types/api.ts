export interface ApiEnvelope<T> { data: T; }
export interface PageMeta { page: number; limit: number; total: number; totalPages: number; }
export interface PageResponse<T> { data: T[]; meta: PageMeta; }

export interface Profile {
  id: string;
  email: string;
  displayName: string | null;
  role: "user" | "admin";
}
