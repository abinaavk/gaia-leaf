import {useState} from 'react';
import {Logo} from '../icons.jsx';
import {api} from '../api.js';

export function Login({onSignedIn}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await api.login(password); onSignedIn(); } catch (err) { setError(err.message); setPassword(''); } finally { setBusy(false); }
  };
  return (
    <main className="login">
      <form onSubmit={submit} aria-labelledby="login-title">
        <Logo size={64} />
        <h1 id="login-title">Gaia Leaf</h1>
        <p className="muted">Your private notes. Sign in to continue.</p>
        <label>Password
          <input type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="field-error" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy || !password}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </main>
  );
}
