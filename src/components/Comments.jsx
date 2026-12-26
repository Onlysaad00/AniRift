import React, { useState } from 'react';
import {
  MessagesSquare,
  Send,
  ThumbsUp,
  Flag,
  Trash2,
  Eye,
  EyeOff,
  LoaderCircle,
} from 'lucide-react';
import { useApp } from '../context';
import { api, send, useRemote, timeAgo } from '../lib';
import { Avatar, Empty, Modal } from './UI';
export function ReportModal({ context, onClose, kind = 'report' }) {
  const { user, toast } = useApp();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const values = Object.fromEntries(new FormData(e.currentTarget));
    let subject = values.reason,
      message = values.message;
    if (kind === 'skip-time') {
      const parts = [];
      if (values.introStart || values.introEnd)
        parts.push(`Intro: ${values.introStart || '00:00'}–${values.introEnd || '?'}`);
      if (values.outroStart || values.outroEnd)
        parts.push(`Outro: ${values.outroStart || '00:00'}–${values.outroEnd || '?'}`);
      if (!parts.length) {
        setError('Add at least an intro or outro timestamp (mm:ss).');
        setBusy(false);
        return;
      }
      subject = 'Skip times';
      message = parts.join('\n') + (message?.trim() ? `\nNotes: ${message.trim()}` : '');
    }
    try {
      await send('/api/community/submissions', {
        kind,
        context,
        subject,
        message,
        email: user?.email || '',
      });
      toast(
        kind === 'skip-time'
          ? 'Skip times submitted for review.'
          : 'Your report has been submitted. Thank you.',
      );
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={kind === 'skip-time' ? 'Contribute skip times' : 'Help us keep AniRift better'}
      onClose={onClose}
    >
      <p className="muted">
        {kind === 'skip-time'
          ? 'Share the intro and outro timestamps for this episode. Contributions are saved for administrator review.'
          : 'Tell us what happened. Your report will be saved for the site administrator.'}
      </p>
      <form className="form-stack" onSubmit={submit}>
        {kind === 'skip-time' ? (
          <div className="skip-time-grid">
            <label>
              Intro begin
              <input name="introStart" placeholder="00:00" maxLength={10} />
            </label>
            <label>
              Intro end
              <input name="introEnd" placeholder="01:30" maxLength={10} />
            </label>
            <label>
              Outro begin
              <input name="outroStart" placeholder="21:00" maxLength={10} />
            </label>
            <label>
              Outro end
              <input name="outroEnd" placeholder="22:30" maxLength={10} />
            </label>
          </div>
        ) : (
          <label>
            What’s the issue?
            <select name="reason">
              {[
                'Video unavailable',
                'Playback or audio problem',
                'Incorrect subtitles',
                'Wrong episode',
                'Community content',
                'Other',
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          {kind === 'skip-time' ? 'Notes (optional)' : 'Details'}
          <textarea
            required={kind !== 'skip-time'}
            minLength={kind === 'skip-time' ? 0 : 5}
            maxLength={6000}
            rows={kind === 'skip-time' ? 2 : 4}
            name="message"
            placeholder={
              kind === 'skip-time'
                ? 'Anything else about these timestamps…'
                : 'A few details will help us investigate…'
            }
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}Submit{' '}
          {kind === 'skip-time' ? 'timestamps' : 'report'}
        </button>
      </form>
    </Modal>
  );
}
function Comment({ item, refresh }) {
  const { user, settings, toast } = useApp();
  const [revealed, setRevealed] = useState(settings.showSpoilers),
    [report, setReport] = useState(false);
  return (
    <article className="comment">
      <Avatar user={item} />
      <div className="comment-body">
        <div className="comment-byline">
          <strong>{item.username}</strong>
          <time>{timeAgo(item.created_at)}</time>
          {item.spoiler === 1 && <span className="spoiler-label">SPOILER</span>}
        </div>
        {item.spoiler && !revealed ? (
          <button className="reveal-spoiler" onClick={() => setRevealed(true)}>
            <EyeOff size={16} />
            This comment contains spoilers. Click to reveal.
          </button>
        ) : (
          <p>{item.body}</p>
        )}
        <div className="comment-actions">
          <button onClick={() => setReport(true)}>
            <Flag size={12} />
            Report
          </button>
          {user?.id === item.user_id && (
            <button
              onClick={async () => {
                try {
                  await api('/api/community/comments/' + item.id, { method: 'DELETE' });
                  refresh();
                } catch (e) {
                  toast(e.message, 'error');
                }
              }}
            >
              <Trash2 size={12} />
              Delete
            </button>
          )}
        </div>
      </div>
      {report && <ReportModal context={'comment:' + item.id} onClose={() => setReport(false)} />}
    </article>
  );
}
export default function Comments({ context, title = 'Join the conversation' }) {
  const { user, setAuthModal, toast } = useApp();
  const { data, loading, refresh } = useRemote(
    '/api/community/comments?context=' + encodeURIComponent(context),
    { cache: false },
  );
  const [body, setBody] = useState(''),
    [spoiler, setSpoiler] = useState(false),
    [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!user) {
      setAuthModal('login');
      return;
    }
    setBusy(true);
    try {
      await send('/api/community/comments', { context, body, spoiler });
      setBody('');
      setSpoiler(false);
      refresh();
      toast('Your comment is live.');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="comments-section">
      <div className="section-heading">
        <h2>
          <MessagesSquare size={21} />
          {title}
          <span className="count-pill">{data?.items?.length || 0}</span>
        </h2>
        <span className="muted small-text">Keep it kind. Mark your spoilers.</span>
      </div>
      <form className="comment-form" onSubmit={submit}>
        <Avatar user={user} />
        <div>
          <textarea
            aria-label="Write a comment"
            placeholder={
              user ? 'What did you think? Let’s talk anime.' : 'Sign in to share your thoughts…'
            }
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onFocus={() => {
              if (!user) setAuthModal('login');
            }}
            required
            maxLength={4000}
            rows={3}
          />
          <div className="comment-form-bottom">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={spoiler}
                onChange={(e) => setSpoiler(e.target.checked)}
              />
              Contains spoilers
            </label>
            <button
              className="btn primary small"
              disabled={busy || (!body.trim() && !!user)}
              type="submit"
            >
              {busy ? <LoaderCircle size={15} className="spin" /> : <Send size={14} />}Post comment
            </button>
          </div>
        </div>
      </form>
      <div className="comments-list">
        {data?.items?.length
          ? data.items.map((c) => <Comment key={c.id} item={c} refresh={refresh} />)
          : !loading && (
              <div className="first-comment">
                <MessagesSquare size={23} />
                <span>No comments yet. Every great conversation starts somewhere.</span>
              </div>
            )}
      </div>
    </section>
  );
}
