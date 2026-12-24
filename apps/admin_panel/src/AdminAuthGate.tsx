import { FormEvent, ReactNode, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, User } from 'firebase/auth';
import { auth, firebaseConfigured } from './firebase';

type GateState = 'loading' | 'signed-out' | 'checking' | 'allowed' | 'denied';

export default function AdminAuthGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<GateState>('loading');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const firebaseAuth = auth;
    if (!firebaseAuth) {
      setState('signed-out');
      return;
    }
    return onAuthStateChanged(firebaseAuth, async (user: User | null) => {
      if (!user) {
        setState('signed-out');
        return;
      }
      setState('checking');
      try {
        const token = await user.getIdTokenResult(true);
        if (token.claims.admin === true) {
          setState('allowed');
          setMessage('');
        } else {
          await signOut(firebaseAuth);
          setState('denied');
          setMessage('This account does not have Kokan Rides administrator access.');
        }
      } catch {
        await signOut(firebaseAuth);
        setState('denied');
        setMessage('Administrator access could not be verified. Please sign in again.');
      }
    });
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const firebaseAuth = auth;
    if (!firebaseAuth || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
      setPassword('');
    } catch {
      setMessage('Sign-in failed. Check your email and password, then try again.');
      setState('signed-out');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'allowed') return <>{children}</>;

  const title = !firebaseConfigured
    ? 'Admin configuration required'
    : state === 'loading' || state === 'checking'
      ? 'Verifying administrator access'
      : 'Kokan Rides Admin Sign In';

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 20, background: '#0f172a', color: '#0f172a' }}>
      <section style={{ width: '100%', maxWidth: 420, padding: 28, borderRadius: 18, background: '#fff', boxShadow: '0 18px 60px #0005' }}>
        <div style={{ color: '#079957', fontWeight: 900, letterSpacing: 1 }}>KOKAN RIDES</div>
        <h1 style={{ fontSize: 23, margin: '12px 0 8px' }}>{title}</h1>
        {!firebaseConfigured ? (
          <p style={{ lineHeight: 1.6 }}>Firebase environment variables are missing. Configure the VITE_FIREBASE_* values before using the admin console.</p>
        ) : state === 'loading' || state === 'checking' ? (
          <p>Checking your secure administrator claim…</p>
        ) : (
          <form onSubmit={submit}>
            <p style={{ color: '#475569', lineHeight: 1.5 }}>Only accounts with the server-managed admin claim can open this console.</p>
            <label style={{ display: 'block', marginTop: 18, fontWeight: 700 }}>Admin email</label>
            <input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} style={{ boxSizing: 'border-box', width: '100%', padding: 12, marginTop: 6, border: '1px solid #cbd5e1', borderRadius: 8 }} />
            <label style={{ display: 'block', marginTop: 14, fontWeight: 700 }}>Password</label>
            <input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} style={{ boxSizing: 'border-box', width: '100%', padding: 12, marginTop: 6, border: '1px solid #cbd5e1', borderRadius: 8 }} />
            {message && <p role="alert" style={{ color: '#b91c1c', fontSize: 13 }}>{message}</p>}
            <button type="submit" disabled={busy} style={{ width: '100%', marginTop: 18, padding: 13, border: 0, borderRadius: 8, background: '#079957', color: '#fff', fontWeight: 800, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Signing in…' : 'Secure Admin Sign In'}</button>
          </form>
        )}
      </section>
    </main>
  );
}
