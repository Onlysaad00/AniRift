import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, ArrowRight, MessagesSquare, Sparkles } from 'lucide-react';
import { useApp } from '../context';
import { useRemote } from '../lib';
import { Image, EpisodeBadges } from './UI';
export default function Rankings({ data, short = false }) {
  const [period, setPeriod] = useState('day');
  const { title } = useApp();
  const { data: home } = useRemote(data ? null : '/api/home');
  const top = data || home?.top;
  return (
    <section className="rankings">
      <div className="side-heading">
        <h2>
          <TrendingUp size={20} />
          Top anime
        </h2>
        <span className="live-label">TRENDING</span>
      </div>
      <div className="ranking-tabs">
        {['day', 'week', 'month'].map((x) => (
          <button className={period === x ? 'active' : ''} key={x} onClick={() => setPeriod(x)}>
            {x === 'day' ? 'Today' : x === 'week' ? 'This week' : 'This month'}
          </button>
        ))}
      </div>
      <div className="ranking-list">
        {(top?.[period] || []).slice(0, short ? 5 : 9).map((a, i) => (
          <Link to={'/anime/' + a.slug} key={a.id} className={`ranking-item rank-${i + 1}`}>
            <span className="rank-number">{String(i + 1).padStart(2, '0')}</span>
            <Image src={a.poster} alt="" loading="lazy" />
            <div>
              <h3>{title(a)}</h3>
              <div className="ranking-meta">
                <EpisodeBadges anime={a} compact />
                <span>{a.type}</span>
              </div>
            </div>
          </Link>
        ))}
      </div>
      <Link className="ranking-more" to="/most-viewed">
        Explore most popular <ArrowRight size={14} />
      </Link>
    </section>
  );
}
export function CommunityCard() {
  return (
    <div className="community-promo">
      <div className="promo-orbit">
        <MessagesSquare size={27} />
        <Sparkles size={15} />
      </div>
      <p className="eyebrow">A LITTLE MORE THAN ANIME</p>
      <h3>Find your people.</h3>
      <p>Hot takes, hidden gems, and your next favorite anime. The conversation starts here.</p>
      <Link to="/community/board" className="btn secondary full">
        Join the conversation <ArrowRight size={16} />
      </Link>
    </div>
  );
}
export function GenreCloud({ genres }) {
  return (
    <section className="genre-cloud">
      <div className="side-heading">
        <h2>Explore genres</h2>
        <Sparkles size={17} />
      </div>
      <div>
        {(
          genres || [
            'Action',
            'Adventure',
            'Comedy',
            'Drama',
            'Fantasy',
            'Romance',
            'Sci-Fi',
            'Slice of Life',
            'Mystery',
            'Sports',
            'Supernatural',
            'Thriller',
            'Isekai',
            'Music',
            'Horror',
            'Mecha',
          ]
        )
          .slice(0, 20)
          .map((g, i) => {
            const name = typeof g === 'string' ? g : g.name;
            const slug = typeof g === 'string' ? g.toLowerCase().replace(/ /g, '-') : g.slug;
            return (
              <Link key={name} className={'genre-tone-' + (i % 4)} to={'/genre/' + slug}>
                {name}
              </Link>
            );
          })}
      </div>
      <Link to="/filter" className="text-link">
        All genres <ArrowRight size={14} />
      </Link>
    </section>
  );
}
