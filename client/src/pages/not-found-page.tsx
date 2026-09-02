import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export function NotFoundPage() { return <div className="grid min-h-[60vh] place-items-center text-center"><div><p className="text-7xl font-bold text-primary">404</p><h1 className="mt-4 text-2xl font-semibold">Page not found</h1><p className="mt-2 text-muted">That route is not part of your karaoke set.</p><Button asChild className="mt-6"><Link to="/">Back home</Link></Button></div></div>; }
