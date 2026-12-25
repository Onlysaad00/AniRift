import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { api, send, getLocal, setLocal } from './lib';
const Context = createContext();
export const useApp = () => useContext(Context);
const defaultSettings = {
  language: 'EN',
  autoPlay: false,
  autoNext: true,
  autoSkip: false,
  notifications: true,
  showSpoilers: false,
};
export function AppProvider({ children }) {
  const [installPrompt, setInstallPrompt] = useState(null);
  useEffect(() => {
    const ready = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const installed = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', ready);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', ready);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);
  const installApp = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };
  const [user, setUser] = useState(null),
    [authReady, setAuthReady] = useState(false),
    [authModal, setAuthModal] = useState(null),
    [listModal, setListModal] = useState(null);
  const [library, setLibrary] = useState(() => getLocal('library', [])),
    [history, setHistory] = useState(() => getLocal('history', []));
  const [settings, setSettings] = useState(() => ({
    ...defaultSettings,
    ...getLocal('settings', {}),
  }));
  const [toasts, setToasts] = useState([]);
  const sequence = useRef(0);
  const toast = (message, type = 'success') => {
    const id = ++sequence.current;
    setToasts((v) => [...v, { id, message, type }]);
    setTimeout(() => setToasts((v) => v.filter((x) => x.id !== id)), 4500);
  };
  useEffect(() => {
    api('/api/auth/me')
      .then((r) => {
        setUser(r.user);
        if (r.user) setSettings((s) => ({ ...s, ...r.user.settings }));
      })
      .catch(() => {})
      .finally(() => setAuthReady(true));
  }, []);
  useEffect(() => {
    if (!user) {
      setLibrary(getLocal('library', []));
      setHistory(getLocal('history', []));
      return;
    }
    let live = true;
    Promise.all([api('/api/auth/library'), api('/api/auth/history')])
      .then(([l, h]) => {
        if (live) {
          setLibrary(l.items);
          setHistory(h.items);
        }
      })
      .catch((e) => toast(e.message, 'error'));
    return () => {
      live = false;
    };
  }, [user?.id]);
  const onAuth = async (data) => {
    setUser(data.user);
    setSettings((s) => ({ ...s, ...data.user.settings }));
    const guest = getLocal('library', []);
    if (guest.length) {
      try {
        await send('/api/auth/library/import', { items: guest });
        const r = await api('/api/auth/library');
        setLibrary(r.items);
        setLocal('library', []);
      } catch (e) {
        toast('Signed in. Your guest watchlist could not be merged yet.', 'error');
      }
    }
  };
  const logout = async () => {
    try {
      await send('/api/auth/logout', {});
      setUser(null);
      toast('You have been signed out.');
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const updateSettings = async (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    setLocal('settings', next);
    if (user) {
      try {
        const r = await send('/api/auth/profile', { settings: patch }, 'PATCH');
        setUser(r.user);
      } catch (e) {
        toast(e.message, 'error');
      }
    }
  };
  const saveAnime = async (anime, folder = 'Plan to watch') => {
    const item = { ...anime, folder };
    try {
      if (user) await send('/api/auth/library/' + anime.id, { anime, folder }, 'PUT');
      setLibrary((prev) => {
        const next = [item, ...prev.filter((x) => String(x.id) !== String(anime.id))];
        if (!user) setLocal('library', next);
        return next;
      });
      toast(`Added to ${folder.toLowerCase()}.`);
      setListModal(null);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const removeAnime = async (anime) => {
    try {
      if (user) await api('/api/auth/library/' + anime.id, { method: 'DELETE' });
      setLibrary((prev) => {
        const next = prev.filter((x) => String(x.id) !== String(anime.id));
        if (!user) setLocal('library', next);
        return next;
      });
      toast('Removed from your watchlist.');
      setListModal(null);
    } catch (e) {
      toast(e.message, 'error');
    }
  };
  const quickSave = (anime) => {
    const exists = library.find((x) => String(x.id) === String(anime.id));
    if (exists) setListModal(anime);
    else saveAnime(anime);
  };
  const record = async (anime, episode, position = 0, duration = 0) => {
    const item = { ...anime, episode, position, duration, watchedAt: new Date().toISOString() };
    setHistory((prev) => {
      const next = [item, ...prev.filter((x) => String(x.id) !== String(anime.id))].slice(0, 100);
      if (!user) setLocal('history', next);
      return next;
    });
    if (user)
      try {
        await send('/api/auth/history/' + anime.id, item, 'PUT');
      } catch {}
  };
  const removeHistory = async (anime) => {
    if (user)
      try {
        await api('/api/auth/history/' + anime.id, { method: 'DELETE' });
      } catch (e) {
        toast(e.message, 'error');
        return;
      }
    setHistory((prev) => {
      const next = prev.filter((a) => String(a.id) !== String(anime.id));
      if (!user) setLocal('history', next);
      return next;
    });
  };
  const title = (anime) =>
    settings.language === 'JP' && anime.alternative ? anime.alternative : anime.title;
  const requireLogin = (callback) => {
    if (!user) {
      setAuthModal('login');
      return false;
    }
    callback?.();
    return true;
  };
  const copy = async (text, message = 'Link copied to clipboard.') => {
    try {
      await navigator.clipboard.writeText(text);
      toast(message);
    } catch {
      const input = document.createElement('textarea');
      input.value = text;
      document.body.append(input);
      input.select();
      document.execCommand('copy');
      input.remove();
      toast(message);
    }
  };
  return (
    <Context.Provider
      value={{
        user,
        setUser,
        authReady,
        onAuth,
        logout,
        authModal,
        setAuthModal,
        listModal,
        setListModal,
        library,
        setLibrary,
        history,
        settings,
        updateSettings,
        saveAnime,
        removeAnime,
        quickSave,
        record,
        removeHistory,
        title,
        toast,
        toasts,
        requireLogin,
        copy,
        installPrompt,
        installApp,
      }}
    >
      {children}
    </Context.Provider>
  );
}
