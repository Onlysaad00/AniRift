import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageCircle, Send, ArrowRight } from 'lucide-react';
import { useApp } from '../context';
import { api, send, timeAgo } from '../lib';
import { Avatar, Breadcrumbs } from '../components/UI';

export default function LiveChat() {
  const { user, setAuthModal, toast } = useApp();
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useRef(null);
  const follow = useRef(true);

  useEffect(() => {
    let active = true,
      timer;
    const poll = async () => {
      try {
        const result = await api('/api/community/live');
        if (!active) return;
        setMessages((old) => (old.at(-1)?.id === result.items.at(-1)?.id ? old : result.items));
        setConnected(true);
      } catch {
        if (active) setConnected(false);
      }
      if (active) timer = setTimeout(poll, 4000);
    };
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    if (follow.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages]);

  const submit = async (e) => {
    e.preventDefault();
    if (!user) return setAuthModal('login');
    if (!body.trim() || busy) return;
    setBusy(true);
    try {
      await send('/api/community/live', { body });
      const result = await api('/api/community/live');
      follow.current = true;
      setMessages(result.items);
      setBody('');
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="page-width inner-page">
      <Breadcrumbs
        items={[{ label: 'Community', to: '/community/board' }, { label: 'Live chat' }]}
      />
      <div className="page-intro">
        <div>
          <span className="eyebrow">COMMUNITY</span>
          <h1>Live chat</h1>
          <p>Talk with other AniRift viewers in real time.</p>
        </div>
      </div>
      <section className="community-live-chat">
        <header>
          <h2>
            <MessageCircle size={19} /> Community chat
          </h2>
          <span>{connected ? 'Connected' : 'Connecting…'}</span>
        </header>
        <div
          className="community-live-messages"
          ref={list}
          onScroll={(e) => {
            const el = e.currentTarget;
            follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          }}
        >
          {!messages.length && <p className="muted">No messages yet. Start the conversation.</p>}
          {messages.map((m) => (
            <div className="chat-message" key={m.id}>
              <Avatar user={m} size="small" />
              <div>
                <strong>
                  {m.username} <small>{timeAgo(m.created_at)}</small>
                </strong>
                <p>{m.body}</p>
              </div>
            </div>
          ))}
        </div>
        <form className="room-chat-input" onSubmit={submit}>
          <input
            aria-label="Chat message"
            value={body}
            maxLength={1000}
            onChange={(e) => setBody(e.target.value)}
            placeholder={user ? 'Write a message…' : 'Sign in to chat…'}
          />
          <button
            type="submit"
            disabled={busy || (Boolean(user) && !body.trim())}
            aria-label={user ? 'Send message' : 'Sign in to chat'}
          >
            {user ? <Send size={18} /> : <ArrowRight size={18} />}
          </button>
        </form>
      </section>
      <Link className="text-link" to="/community/board">
        Discussion board <ArrowRight size={15} />
      </Link>
    </main>
  );
}
