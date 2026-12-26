import React, { Suspense, lazy, useEffect } from 'react';
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  Link,
} from 'react-router-dom';
import { Compass, ArrowRight } from 'lucide-react';
import { AppProvider } from './context';
import { useRemote } from './lib';
import Header from './components/Header';
import Footer from './components/Footer';
import AuthModal from './components/AuthModal';
import { ListModal, Toasts, Empty, Loading } from './components/UI';
import Home from './pages/Home';
import Catalog from './pages/Catalog';
import Schedule from './pages/Schedule';
// Heavier routes (player, rooms, community, account, info pages) load on
// demand so the home/catalog first paint stays light.
const Anime = lazy(() => import('./pages/Anime'));
const Watch = lazy(() => import('./pages/Watch'));
const Community = lazy(() => import('./pages/Community'));
const Discussion = lazy(() => import('./pages/Community').then((m) => ({ default: m.Discussion })));
const LiveChat = lazy(() => import('./pages/LiveChat'));
const Watchlist = lazy(() => import('./pages/Library'));
const WatchHistory = lazy(() =>
  import('./pages/Library').then((m) => ({ default: m.WatchHistory })),
);
const Profile = lazy(() => import('./pages/Library').then((m) => ({ default: m.Profile })));
const Settings = lazy(() => import('./pages/Settings'));
const WatchTogether = lazy(() => import('./pages/WatchTogether'));
const WatchRoom = lazy(() =>
  import('./pages/WatchTogether').then((m) => ({ default: m.WatchRoom })),
);
const Contact = lazy(() => import('./pages/Info').then((m) => ({ default: m.Contact })));
const Guides = lazy(() => import('./pages/Info').then((m) => ({ default: m.Guides })));
const Status = lazy(() => import('./pages/Info').then((m) => ({ default: m.Status })));
const About = lazy(() => import('./pages/Info').then((m) => ({ default: m.About })));
const Legal = lazy(() => import('./pages/Info').then((m) => ({ default: m.Legal })));
const Landing = lazy(() => import('./pages/Info').then((m) => ({ default: m.Landing })));
const Admin = lazy(() => import('./pages/Info').then((m) => ({ default: m.Admin })));
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error('UI error', error, info);
  }
  render() {
    return this.state.error ? (
      <div className="page-width">
        <Empty
          title="Let’s open a fresh rift."
          message="Something unexpected happened while displaying this page."
        >
          <button className="btn primary" onClick={() => window.location.assign('/home')}>
            Return home
          </button>
        </Empty>
      </div>
    ) : (
      this.props.children
    );
  }
}
function RandomAnime() {
  const navigate = useNavigate();
  const { data, loading, error, refresh } = useRemote('/api/random', { cache: false });
  useEffect(() => {
    if (data?.anime) navigate('/watch/' + data.anime.slug, { replace: true });
  }, [data]);
  return (
    <main className="page-width">
      {error ? (
        <Empty title="The catalog is taking a break" message={error.message}>
          <button className="btn primary" onClick={refresh}>
            Try again
          </button>
        </Empty>
      ) : (
        <Loading text="Finding your next unexpected favorite…" />
      )}
    </main>
  );
}
function Layout() {
  const location = useLocation(),
    welcome = location.pathname === '/welcome';
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title =
      location.pathname === '/home' || location.pathname === '/'
        ? 'AniRift — Your next anime obsession'
        : location.pathname.includes('/watch/')
          ? 'Watch anime · AniRift'
          : location.pathname.includes('watch2gether')
            ? 'Watch2Gether · AniRift'
            : location.pathname.includes('community')
              ? 'Community · AniRift'
              : 'Discover anime · AniRift';
  }, [location.pathname]);
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {!welcome && <Header />}
      <div id="main-content">
        <ErrorBoundary key={location.pathname}>
          <Suspense
            fallback={
              <main className="page-width">
                <Loading text="Opening the rift…" />
              </main>
            }
          >
            <Routes>
              <Route path="/" element={<Navigate to="/home" replace />} />
              <Route path="/home" element={<Home />} />
              <Route path="/random" element={<RandomAnime />} />
              <Route path="/welcome" element={<Landing />} />
              <Route path="/anime/:slug" element={<Anime />} />
              <Route path="/details/:slug" element={<Anime />} />
              <Route path="/watch/:slug" element={<Watch />} />
              <Route path="/watch/:slug/:ep" element={<Watch />} />
              {[
                '/filter',
                '/search',
                '/genre/:slug',
                '/type/:type',
                '/status/:status',
                '/studio/:slug',
                '/producer/:slug',
                '/most-viewed',
                '/most-popular',
                '/latest-updated',
                '/new-release',
                '/latest-added',
                '/az-list',
                '/az-list/:letter',
              ].map((path) => (
                <Route key={path} path={path} element={<Catalog />} />
              ))}
              <Route path="/schedule" element={<Schedule />} />
              <Route path="/watchlist" element={<Watchlist />} />
              <Route path="/history" element={<WatchHistory />} />
              <Route path="/continue-watching" element={<Navigate to="/history" replace />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/account" element={<Navigate to="/profile" replace />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/community" element={<Navigate to="/community/board" replace />} />
              <Route path="/community/board" element={<Community />} />
              <Route path="/community/live" element={<LiveChat />} />
              <Route path="/community/post/:id" element={<Discussion />} />
              <Route path="/watch2gether" element={<WatchTogether />} />
              <Route path="/watch2gether/:id" element={<WatchRoom />} />
              <Route path="/request-anime" element={<Contact />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/pages/dmca" element={<Contact />} />
              <Route path="/pages/guides" element={<Guides />} />
              <Route path="/status" element={<Status />} />
              <Route path="/about" element={<About />} />
              <Route path="/pages/:page" element={<Legal />} />
              <Route path="/admin" element={<Admin />} />
              <Route
                path="*"
                element={
                  <main className="page-width inner-page not-found">
                    <span>404</span>
                    <Empty
                      icon={Compass}
                      title="You’ve wandered into another dimension."
                      message="This page doesn’t exist, but your next favorite anime does."
                    >
                      <Link to="/home" className="btn primary">
                        Back to the rift <ArrowRight size={16} />
                      </Link>
                    </Empty>
                  </main>
                }
              />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </div>
      {!welcome && <Footer />}
      <AuthModal />
      <ListModal />
      <Toasts />
    </>
  );
}
export default function App() {
  return (
    <BrowserRouter>
      <AppProvider>
        <Layout />
      </AppProvider>
    </BrowserRouter>
  );
}
