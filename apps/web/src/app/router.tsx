import { lazy, Suspense, type ReactNode } from "react";
import { createBrowserRouter, createHashRouter, type RouteObject } from "react-router-dom";
import { AppShell } from "@/components/layout/app-shell";
import { AuthLayout } from "@/components/layout/auth-layout";
import { hashRouting } from "@/lib/config";
import { AdminRoute, ProtectedRoute, PublicOnlyRoute } from "./route-guards";
const AdminDashboardPage = lazy(() => import("@/pages/admin-dashboard-page").then((module) => ({ default: module.AdminDashboardPage })));
const AdminSongFormPage = lazy(() => import("@/pages/admin-song-form-page").then((module) => ({ default: module.AdminSongFormPage })));
const AdminSongsPage = lazy(() => import("@/pages/admin-songs-page").then((module) => ({ default: module.AdminSongsPage })));
const AdminTagsPage = lazy(() => import("@/pages/admin-tags-page").then((module) => ({ default: module.AdminTagsPage })));
const CatalogPage = lazy(() => import("@/pages/catalog-page").then((module) => ({ default: module.CatalogPage })));
const DashboardPage = lazy(() => import("@/pages/dashboard-page").then((module) => ({ default: module.DashboardPage })));
const LibraryPage = lazy(() => import("@/pages/library-page").then((module) => ({ default: module.LibraryPage })));
const LoginPage = lazy(() => import("@/pages/login-page").then((module) => ({ default: module.LoginPage })));
const NotFoundPage = lazy(() => import("@/pages/not-found-page").then((module) => ({ default: module.NotFoundPage })));
const ProfilePage = lazy(() => import("@/pages/profile-page").then((module) => ({ default: module.ProfilePage })));
const QuickPickPage = lazy(() => import("@/pages/quick-pick-page").then((module) => ({ default: module.QuickPickPage })));
const RegisterPage = lazy(() => import("@/pages/register-page").then((module) => ({ default: module.RegisterPage })));
const SingPage = lazy(() => import("@/pages/sing-page").then((module) => ({ default: module.SingPage })));
const RoomsPage = lazy(() => import("@/pages/rooms-page").then((module) => ({ default: module.RoomsPage })));
const RoomPage = lazy(() => import("@/pages/room-page").then((module) => ({ default: module.RoomPage })));
const RoomScreenPage = lazy(() => import("@/pages/room-screen-page").then((module) => ({ default: module.RoomScreenPage })));
const JoinRoomPage = lazy(() => import("@/pages/join-room-page").then((module) => ({ default: module.JoinRoomPage })));
const PerformancesPage = lazy(() => import("@/pages/performances-page").then((module) => ({ default: module.PerformancesPage })));
const SongDetailPage = lazy(() => import("@/pages/song-detail-page").then((module) => ({ default: module.SongDetailPage })));

function Page({ children }: { children: ReactNode }) {
  return <Suspense fallback={<div className="grid min-h-64 place-items-center"><div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Loading page" /></div>}>{children}</Suspense>;
}

const routes: RouteObject[] = [
  { path: "/join/:code", element: <Page><JoinRoomPage /></Page> },
  { element: <PublicOnlyRoute />, children: [{ element: <AuthLayout />, children: [{ path: "/login", element: <Page><LoginPage /></Page> }, { path: "/register", element: <Page><RegisterPage /></Page> }] }] },
  { element: <ProtectedRoute />, children: [{ path: "/room/:code/screen", element: <Page><RoomScreenPage /></Page> }, { element: <AppShell />, children: [
    { index: true, element: <Page><DashboardPage /></Page> },
    { path: "songs", element: <Page><CatalogPage /></Page> },
    { path: "songs/:id", element: <Page><SongDetailPage /></Page> },
    { path: "sing/:id", element: <Page><SingPage /></Page> },
    { path: "rooms", element: <Page><RoomsPage /></Page> },
    { path: "room/:code", element: <Page><RoomPage /></Page> },
    { path: "performances", element: <Page><PerformancesPage /></Page> },
    { path: "library", element: <Page><LibraryPage /></Page> },
    { path: "quick-pick", element: <Page><QuickPickPage /></Page> },
    { path: "profile", element: <Page><ProfilePage /></Page> },
    { element: <AdminRoute />, children: [
      { path: "admin", element: <Page><AdminDashboardPage /></Page> },
      { path: "admin/songs", element: <Page><AdminSongsPage /></Page> },
      { path: "admin/songs/new", element: <Page><AdminSongFormPage /></Page> },
      { path: "admin/songs/:id/edit", element: <Page><AdminSongFormPage /></Page> },
      { path: "admin/tags", element: <Page><AdminTagsPage /></Page> }
    ] },
    { path: "*", element: <Page><NotFoundPage /></Page> }
  ] }] }
];

export const router = hashRouting ? createHashRouter(routes) : createBrowserRouter(routes);
