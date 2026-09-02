import { LoaderCircle } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/app/auth-provider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: "", email: "", password: "", confirm: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(""); setSuccess("");
    if (!form.email.includes("@")) return setError("Enter a valid email address.");
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError("Password must contain a letter and a number.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");
    try { setLoading(true); const result = await register({ email: form.email.trim(), password: form.password, displayName: form.displayName.trim() || undefined }); if (result.needsEmailConfirmation) setSuccess("Check your email to confirm your account, then sign in."); else navigate("/", { replace: true }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to create account"); }
    finally { setLoading(false); }
  };

  return <Card><CardHeader><CardTitle className="text-2xl">Create your library</CardTitle><CardDescription>Start with a free personal karaoke shortlist.</CardDescription></CardHeader><CardContent><form onSubmit={submit} className="space-y-4"><Field id="displayName" label="Display name (optional)" value={form.displayName} onChange={(v) => set("displayName", v)} autoComplete="name" /><Field id="email" label="Email" value={form.email} onChange={(v) => set("email", v)} type="email" autoComplete="email" /><Field id="password" label="Password" value={form.password} onChange={(v) => set("password", v)} type="password" autoComplete="new-password" /><Field id="confirm" label="Confirm password" value={form.confirm} onChange={(v) => set("confirm", v)} type="password" autoComplete="new-password" />{error && <p role="alert" className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-300">{error}</p>}{success && <p role="status" className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-sm text-blue-200">{success}</p>}<Button className="w-full" size="lg" disabled={loading || Boolean(success)}>{loading && <LoaderCircle className="size-4 animate-spin" />}Create account</Button></form><p className="mt-6 text-center text-sm text-muted">Already have an account? <Link to="/login" className="font-semibold text-blue-400 hover:text-blue-300">Sign in</Link></p></CardContent></Card>;
}

function Field({ id, label, value, onChange, ...props }: { id: string; label: string; value: string; onChange(value: string): void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) { return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><Input id={id} value={value} onChange={(e) => onChange(e.target.value)} required={id !== "displayName"} {...props} /></div>; }
