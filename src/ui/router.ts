// Poker Coach © 2026 Nir Amar. All rights reserved. Unauthorised copying or reuse is prohibited.
/**
 * Minimal hash router (#table, #lesson-3 …). Hash routing works on any static
 * host (GitHub Pages included) and keeps the Android back button useful.
 * Plain "#name" hashes (no slashes) also work when the page is embedded.
 * The settings screen uses "#options".
 */
import { useEffect, useState } from 'react';

export type Route =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'table' }
  | { name: 'path' }
  | { name: 'lesson'; stage: number }
  | { name: 'quiz'; stage: number }
  | { name: 'library' }
  | { name: 'glossary' }
  | { name: 'stats' }
  | { name: 'settings' };

export function parseHash(hash: string): Route {
  // Accept "#lesson-3" as well as the older "#/lesson/3" form.
  const parts = hash.replace(/^#\/?/, '').split(/[/-]/).filter(Boolean);
  const [name, arg] = parts;
  const n = Number(arg);
  switch (name) {
    case 'setup': case 'table': case 'path': case 'library': case 'glossary': case 'stats':
      return { name } as Route;
    case 'options': case 'settings':
      return { name: 'settings' };
    case 'lesson': return n >= 1 && n <= 7 ? { name: 'lesson', stage: n } : { name: 'path' };
    case 'quiz': return n >= 1 && n <= 7 ? { name: 'quiz', stage: n } : { name: 'path' };
    default: return { name: 'home' };
  }
}

export function toHash(r: Route): string {
  if (r.name === 'home') return '#home';
  if (r.name === 'settings') return '#options';
  if (r.name === 'lesson' || r.name === 'quiz') return `#${r.name}-${r.stage}`;
  return `#${r.name}`;
}

export function navigate(r: Route, replace = false) {
  const h = toHash(r);
  if (replace) history.replaceState(null, '', h);
  else location.hash = h;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => { setRoute(parseHash(location.hash)); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
