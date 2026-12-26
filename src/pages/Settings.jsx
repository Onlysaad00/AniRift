import React, { useEffect, useState } from 'react';
import {
  UserRound,
  MonitorPlay,
  Globe2,
  Bell,
  Shield,
  Save,
  Download,
  KeyRound,
  LoaderCircle,
} from 'lucide-react';
import { useApp } from '../context';
import { send, avatars, downloadJSON } from '../lib';
import { Avatar, Toggle } from '../components/UI';
import { AccountIntro } from './Library';
export default function Settings() {
  const { user, setUser, settings, updateSettings, library, history, toast, setAuthModal } =
    useApp();
  const [username, setUsername] = useState(user?.username || ''),
    [avatar, setAvatar] = useState(user?.avatar || 'rift'),
    [saving, setSaving] = useState(false),
    [passwordBusy, setPasswordBusy] = useState(false);
  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setAvatar(user.avatar);
    }
  }, [user?.id]);
  return (
    <main className="page-width inner-page settings-page">
      <AccountIntro
        title="Make the rift feel like you."
        description="A few small preferences. A better anime experience."
      />
      <div className="settings-layout">
        <nav className="settings-nav">
          {[
            [UserRound, 'Profile', 'profile'],
            [MonitorPlay, 'Playback', 'playback'],
            [Globe2, 'Language', 'language'],
            [Bell, 'Notifications', 'notifications'],
            [Shield, 'Account & privacy', 'security'],
          ].map(([Icon, label, anchor]) => (
            <a href={'#' + anchor} key={anchor}>
              <Icon size={17} />
              {label}
            </a>
          ))}
        </nav>
        <div className="settings-sections">
          <section id="profile" className="settings-card">
            <div className="settings-heading">
              <UserRound size={22} />
              <div>
                <h2>A familiar face.</h2>
                <p>How you show up in the AniRift community.</p>
              </div>
            </div>
            {user ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSaving(true);
                  try {
                    const r = await send('/api/auth/profile', { username, avatar }, 'PATCH');
                    setUser(r.user);
                    toast('Profile updated. Looking good!');
                  } catch (e) {
                    toast(e.message, 'error');
                  } finally {
                    setSaving(false);
                  }
                }}
              >
                <label className="field-label">Choose an avatar</label>
                <div className="avatar-options">
                  {Object.keys(avatars).map((a) => (
                    <button
                      key={a}
                      aria-label={'Choose ' + a + ' avatar'}
                      className={avatar === a ? 'active' : ''}
                      type="button"
                      onClick={() => setAvatar(a)}
                    >
                      <Avatar user={{ avatar: a }} size="large" />
                    </button>
                  ))}
                </div>
                <div className="profile-fields">
                  <label>
                    Username
                    <input
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      required
                      minLength={3}
                      maxLength={28}
                    />
                  </label>
                  <label>
                    Email address
                    <input value={user.email} readOnly />
                    <small>Your account’s sign-in email.</small>
                  </label>
                </div>
                <button className="btn primary small" disabled={saving}>
                  {saving ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}Save
                  profile
                </button>
              </form>
            ) : (
              <div className="settings-guest">
                <p>Sign in to personalize your profile and join the community.</p>
                <button className="btn primary small" onClick={() => setAuthModal('login')}>
                  Sign in
                </button>
              </div>
            )}
          </section>
          <section id="playback" className="settings-card">
            <div className="settings-heading">
              <MonitorPlay size={22} />
              <div>
                <h2>Watch your way.</h2>
                <p>These preferences apply to the AniRift watch page.</p>
              </div>
            </div>
            {[
              [
                'autoPlay',
                'Auto play',
                'Start the player when you open an episode. Browser autoplay rules still apply.',
              ],
              [
                'autoNext',
                'Auto next episode',
                'Let the next chapter start when the current episode finishes.',
              ],
              [
                'autoSkip',
                'Skip intros and outros',
                'Skip automatically when the selected provider supplies intro/outro timestamps.',
              ],
            ].map(([key, label, desc]) => (
              <div className="setting-row" key={key}>
                <div>
                  <h3>{label}</h3>
                  <p>{desc}</p>
                </div>
                <Toggle
                  label=""
                  ariaLabel={label}
                  value={settings[key]}
                  onChange={(v) => updateSettings({ [key]: v })}
                />
              </div>
            ))}
          </section>
          <section id="language" className="settings-card">
            <div className="settings-heading">
              <Globe2 size={22} />
              <div>
                <h2>Same story. Your language.</h2>
                <p>Choose how anime titles appear across the site.</p>
              </div>
            </div>
            <div className="language-options">
              {[
                ['EN', 'English', 'English titles where available'],
                ['JP', 'Japanese', 'Japanese or romanized titles'],
              ].map(([key, title, desc]) => (
                <button
                  key={key}
                  className={settings.language === key ? 'active' : ''}
                  onClick={() => updateSettings({ language: key })}
                >
                  <span>{key === 'EN' ? 'Aa' : 'あ'}</span>
                  <strong>{title}</strong>
                  <small>{desc}</small>
                  <i />
                </button>
              ))}
            </div>
          </section>
          <section id="notifications" className="settings-card">
            <div className="settings-heading">
              <Bell size={22} />
              <div>
                <h2>Stay in the loop.</h2>
                <p>Your anime, without the noise.</p>
              </div>
            </div>
            <div className="setting-row">
              <div>
                <h3>Watchlist update indicator</h3>
                <p>Show a notification dot when a saved anime has a newer episode.</p>
              </div>
              <Toggle
                label=""
                ariaLabel="Watchlist update indicator"
                value={settings.notifications}
                onChange={(v) => updateSettings({ notifications: v })}
              />
            </div>
            <div className="setting-row">
              <div>
                <h3>Reveal spoiler comments</h3>
                <p>Show comments marked as spoilers without clicking to reveal them.</p>
              </div>
              <Toggle
                label=""
                ariaLabel="Reveal spoiler comments"
                value={settings.showSpoilers}
                onChange={(v) => updateSettings({ showSpoilers: v })}
              />
            </div>
          </section>
          <section id="security" className="settings-card">
            <div className="settings-heading">
              <Shield size={22} />
              <div>
                <h2>Yours to keep.</h2>
                <p>Your account security and your data.</p>
              </div>
            </div>
            {user?.google && (
              <div className="setting-row">
                <div>
                  <h3>Google account linked</h3>
                  <p>You can sign in with Google using {user.email}.</p>
                </div>
              </div>
            )}
            <div className="setting-row">
              <div>
                <h3>Export your AniRift data</h3>
                <p>Download your watchlist, history, and preferences as JSON.</p>
              </div>
              <button
                className="btn secondary small"
                onClick={() =>
                  downloadJSON('anirift-my-data.json', {
                    exportedAt: new Date().toISOString(),
                    profile: user
                      ? { username: user.username, email: user.email, avatar: user.avatar }
                      : null,
                    library,
                    history,
                    settings,
                  })
                }
              >
                <Download size={15} />
                Export
              </button>
            </div>
            {user && (
              <form
                className="password-form form-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const values = Object.fromEntries(new FormData(form));
                  if (values.password !== values.confirm) {
                    toast('Your new passwords do not match.', 'error');
                    return;
                  }
                  setPasswordBusy(true);
                  try {
                    await send('/api/auth/password', values);
                    form.reset();
                    toast('Password changed. Other sessions have been signed out.');
                  } catch (e) {
                    toast(e.message, 'error');
                  } finally {
                    setPasswordBusy(false);
                  }
                }}
              >
                <h3>
                  <KeyRound size={17} />
                  Change password
                </h3>
                <label>
                  Current password
                  <input
                    type="password"
                    name="currentPassword"
                    required
                    autoComplete="current-password"
                  />
                </label>
                <div className="profile-fields">
                  <label>
                    New password
                    <input
                      type="password"
                      name="password"
                      minLength={8}
                      maxLength={128}
                      required
                      autoComplete="new-password"
                    />
                  </label>
                  <label>
                    Confirm new password
                    <input type="password" name="confirm" required autoComplete="new-password" />
                  </label>
                </div>
                <button className="btn secondary small" disabled={passwordBusy}>
                  {passwordBusy ? (
                    <LoaderCircle className="spin" size={15} />
                  ) : (
                    <Shield size={15} />
                  )}
                  Update password
                </button>
              </form>
            )}
            <p className="help-text">
              {user
                ? 'Keep the recovery key you received at sign-up somewhere safe. It’s used to recover your account without an email service.'
                : 'Your preferences, watchlist, and watch history are stored in this browser until you sign in.'}
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
