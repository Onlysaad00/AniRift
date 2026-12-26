import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  UserRound,
  ArrowRight,
  LoaderCircle,
  Copy,
  KeyRound,
  CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, downloadJSON } from '../lib';
import { Modal } from './UI';
let gisPromise = null;
function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  gisPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error('load failed'));
    document.head.appendChild(script);
  });
  return gisPromise;
}
function GoogleButton({ onCredential, onError }) {
  const [clientId, setClientId] = useState(null);
  const hostRef = useRef(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  useEffect(() => {
    let live = true;
    api('/api/auth/config')
      .then((c) => live && setClientId(c.googleClientId || ''))
      .catch(() => live && setClientId(''));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!clientId) return;
    let live = true;
    loadGoogleScript()
      .then(() => {
        if (!live || !window.google?.accounts?.id || !hostRef.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => callbackRef.current?.(response.credential),
        });
        hostRef.current.replaceChildren();
        window.google.accounts.id.renderButton(hostRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          width: Math.max(200, Math.min(400, hostRef.current.clientWidth || 320)),
        });
      })
      .catch(() => live && onError('Google sign-in could not be loaded right now.'));
    return () => {
      live = false;
    };
  }, [clientId, onError]);
  if (!clientId) return null;
  return (
    <div className="google-auth">
      <div className="google-divider">
        <span>OR CONTINUE WITH</span>
      </div>
      <div className="google-btn-host" ref={hostRef} aria-label="Continue with Google" />
    </div>
  );
}
export default function AuthModal() {
  const { authModal, setAuthModal, onAuth, toast, copy } = useApp();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [show, setShow] = useState(false),
    [recovery, setRecovery] = useState(null);
  if (!authModal) return null;
  const mode = authModal;
  const change = (next) => {
    setAuthModal(next);
    setError('');
  };
  async function googleCredential(idToken) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const data = await send('/api/auth/google', { idToken });
      await onAuth(data);
      setAuthModal(null);
      toast(`Welcome, ${data.user.username}.`);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function submit(e) {
    e.preventDefault();
    setError('');
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (mode === 'register' && values.password !== values.confirm) {
      setError('Your passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const data = await send(
        '/api/auth/' +
          (mode === 'register' ? 'register' : mode === 'recover' ? 'recover' : 'login'),
        values,
      );
      await onAuth(data);
      if (data.recoveryKey) setRecovery(data.recoveryKey);
      else {
        setAuthModal(null);
        toast(`Welcome back, ${data.user.username}.`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      onClose={() => {
        setAuthModal(null);
        setRecovery(null);
        setError('');
      }}
      title=""
    >
      {recovery ? (
        <div className="recovery-success">
          <CheckCircle2 size={44} />
          <h2>You're in. Welcome to AniRift.</h2>
          <p>
            Save your private recovery key. You’ll need it if you forget your password. It is only
            shown once.
          </p>
          <code>{recovery}</code>
          <div className="button-row">
            <button
              className="btn secondary"
              onClick={() => copy(recovery, 'Recovery key copied.')}
            >
              <Copy size={16} />
              Copy key
            </button>
            <button
              className="btn secondary"
              onClick={() => downloadJSON('anirift-recovery-key.json', { recoveryKey: recovery })}
            >
              Download key
            </button>
          </div>
          <button
            className="btn primary full"
            onClick={() => {
              setRecovery(null);
              setAuthModal(null);
            }}
          >
            I've saved it. Let's explore <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <>
          <div className="auth-brand">
            <img src="/brand/icon.png" alt="AniRift" />
          </div>
          <p className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</p>
          <h2 className="auth-title">
            {mode === 'register'
              ? 'Find your place in the rift.'
              : mode === 'recover'
                ? 'Let’s get you back in.'
                : 'Welcome back.'}
          </h2>
          <p className="auth-description">
            {mode === 'register'
              ? 'One account for your watchlist, conversations, and watch parties.'
              : mode === 'recover'
                ? 'Use the recovery key you saved when creating your account.'
                : 'Your watchlist is waiting. Pick up where you left off.'}
          </p>
          <form onSubmit={submit} className="auth-form">
            {mode === 'register' && (
              <label>
                Username
                <div className="input-icon">
                  <UserRound size={18} />
                  <input
                    name="username"
                    placeholder="Your anime alter ego"
                    autoComplete="username"
                    required
                    minLength={3}
                    maxLength={28}
                  />
                </div>
              </label>
            )}
            <label>
              {mode === 'login' ? 'Email or username' : 'Email address'}
              <div className="input-icon">
                <Mail size={18} />
                <input
                  name="email"
                  type={mode === 'login' ? 'text' : 'email'}
                  placeholder={mode === 'login' ? 'Email or username' : 'you@example.com'}
                  autoComplete={mode === 'login' ? 'username' : 'email'}
                  required
                  maxLength={160}
                />
              </div>
            </label>
            {mode === 'recover' && (
              <label>
                Recovery key
                <div className="input-icon">
                  <KeyRound size={18} />
                  <input
                    name="recoveryKey"
                    placeholder="xxxxxx-xxxxxx-xxxxxx-xxxxxx"
                    required
                    autoComplete="off"
                  />
                </div>
              </label>
            )}
            <label>
              {mode === 'recover' ? 'New password' : 'Password'}
              <div className="input-icon">
                <LockKeyhole size={18} />
                <input
                  name="password"
                  type={show ? 'text' : 'password'}
                  placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'}
                  required
                  minLength={mode === 'login' ? 1 : 8}
                  maxLength={128}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={show ? 'Hide password' : 'Show password'}
                  onClick={() => setShow(!show)}
                >
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {mode === 'register' && (
              <label>
                Confirm password
                <div className="input-icon">
                  <LockKeyhole size={18} />
                  <input
                    name="confirm"
                    type={show ? 'text' : 'password'}
                    placeholder="Once more, just to be sure"
                    required
                    autoComplete="new-password"
                  />
                </div>
              </label>
            )}
            {mode === 'login' && (
              <div className="auth-extras">
                <span>
                  <LockKeyhole size={12} />
                  Secure sign-in
                </span>
                <button type="button" onClick={() => change('recover')}>
                  Forgot password?
                </button>
              </div>
            )}
            {mode === 'register' && (
              <label className="checkbox-label">
                <input required type="checkbox" />
                <span>
                  I agree to the{' '}
                  <Link onClick={() => setAuthModal(null)} to="/pages/terms">
                    terms
                  </Link>{' '}
                  and{' '}
                  <Link onClick={() => setAuthModal(null)} to="/pages/privacy">
                    privacy policy
                  </Link>
                  .
                </span>
              </label>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button className="btn primary full" disabled={busy} type="submit">
              {busy ? <LoaderCircle size={18} className="spin" /> : null}
              {mode === 'register'
                ? 'Create account'
                : mode === 'recover'
                  ? 'Reset password'
                  : 'Sign in'}
              {!busy && <ArrowRight size={17} />}
            </button>
          </form>
          {mode !== 'recover' && (
            <GoogleButton onCredential={googleCredential} onError={setError} />
          )}
          <div className="auth-switch">
            {mode === 'register' ? (
              <>
                Already part of the story? <button onClick={() => change('login')}>Sign in</button>
              </>
            ) : mode === 'recover' ? (
              <button onClick={() => change('login')}>Back to sign in</button>
            ) : (
              <>
                New to AniRift?{' '}
                <button onClick={() => change('register')}>Create an account</button>
              </>
            )}
          </div>
          {mode === 'recover' && (
            <p className="help-text">
              AniRift uses recovery keys, not email reset links. If you no longer have your key,
              contact the site administrator.
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
