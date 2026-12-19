import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/app/auth-provider";
import { DemoAccounts } from "@/components/demo-accounts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isMock } from "@/lib/config";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError("");
    if (!email.includes("@") || !password) { setError("Enter a valid email and password."); return; }
    try { setLoading(true); await login(email.trim(), password); navigate((location.state as { from?: string } | null)?.from || "/", { replace: true }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to sign in"); }
    finally { setLoading(false); }
  };

  return <><Card><CardHeader><CardTitle className="text-2xl">Welcome back</CardTitle><CardDescription>Sign in to open your karaoke library.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="space-y-4"><div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div><div className="space-y-2"><Label htmlFor="password">Password</Label><div className="relative"><Input id="password" type={show ? "text" : "password"} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="pr-12" required /><Button type="button" variant="ghost" size="icon" className="absolute right-0.5 top-0.5" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>{show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</Button></div></div>{error && <p role="alert" className="rounded-xl border border-danger/25 bg-danger-soft p-3 text-sm text-danger">{error}</p>}<Button className="w-full" size="lg" disabled={loading}>{loading && <LoaderCircle className="size-4 animate-spin" />}Sign in</Button></form><p className="mt-6 text-center text-sm text-muted">New here? <Link to="/register" className="font-semibold text-primary hover:text-primary">Create an account</Link></p></CardContent></Card>{isMock && <DemoAccounts />}</>;
}
