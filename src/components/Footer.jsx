import React from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context';
import { ArrowUp, ArrowUpRight, Heart, Download } from 'lucide-react';
export function Alphabet({ active, onSelect }) {
  return (
    <div className="alphabet">
      {['All', '#', '0-9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((x) => {
        const letter = x === 'All' ? 'all' : x === '#' ? 'other' : x;
        return onSelect ? (
          <button
            key={x}
            onClick={() => onSelect(letter)}
            className={active === letter ? 'active' : ''}
          >
            {x}
          </button>
        ) : (
          <Link key={x} to={'/az-list/' + (letter === 'all' ? '' : letter)}>
            {x}
          </Link>
        );
      })}
    </div>
  );
}
export default function Footer() {
  const { installPrompt, installApp } = useApp();
  return (
    <footer className="site-footer">
      <div className="page-width">
        <div className="footer-az">
          <div>
            <h3>A–Z List</h3>
            <span>Find your favorites, from A to Z.</span>
          </div>
          <Alphabet />
        </div>
        <div className="footer-main">
          <div className="footer-brand">
            <Link to="/home">
              <img src="/brand/logo.png" alt="AniRift" />
            </Link>
            <p>
              A new world.
              <br />
              One episode away.
            </p>
            <span className="made-for">
              Made for the love of anime <Heart size={12} />
            </span>
          </div>
          <div className="footer-links">
            <div>
              <h4>Discover</h4>
              <Link to="/most-viewed">Most popular</Link>
              <Link to="/new-release">New releases</Link>
              <Link to="/schedule">Release schedule</Link>
              <Link to="/filter">Explore anime</Link>
            </div>
            <div>
              <h4>Your community</h4>
              <Link to="/community/board">Discussion board</Link>
              <Link to="/community/live">Live chat</Link>
              <Link to="/watch2gether">Watch2Gether</Link>
              <Link to="/request-anime">Request anime</Link>
              <Link to="/watchlist">My watchlist</Link>
            </div>
            <div>
              <h4>Help & information</h4>
              <Link to="/pages/guides">Help & guides</Link>
              <Link to="/status">
                Service status <ArrowUpRight size={11} />
              </Link>
              <Link to="/contact">Contact us</Link>
              <Link to="/about">About AniRift</Link>
              {installPrompt && (
                <button className="footer-install" onClick={installApp}>
                  <Download size={12} />
                  Install AniRift
                </button>
              )}
            </div>
          </div>
          <button
            className="back-top"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
          >
            <ArrowUp size={20} />
          </button>
        </div>
        <div className="footer-bottom">
          <div>
            <span>© {new Date().getFullYear()} AniRift.</span>
            <p>
              AniRift does not host video files. Streams are provided by independent third parties.
              All artwork and anime belong to their respective owners.
            </p>
          </div>
          <div>
            <Link to="/pages/terms">Terms</Link>
            <Link to="/pages/privacy">Privacy</Link>
            <Link to="/pages/dmca">DMCA</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
