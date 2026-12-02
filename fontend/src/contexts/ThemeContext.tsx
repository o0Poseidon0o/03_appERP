import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';

interface ThemeContextType {
  isDarkMode: boolean;
  toggleTheme: (event?: React.MouseEvent<HTMLElement> | MouseEvent) => void;
  setDarkMode: (dark: boolean, event?: React.MouseEvent<HTMLElement> | MouseEvent) => void;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

const applyDomTheme = (dark: boolean) => {
  const root = document.documentElement;
  root.classList.toggle('dark', dark);
  root.style.colorScheme = dark ? 'dark' : 'light';
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  } catch {
    // ignore storage errors
  }
};

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('theme') === 'dark';
    } catch {
      return false;
    }
  });

  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    applyDomTheme(isDarkMode);
  }, [isDarkMode]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const setDarkMode = useCallback((nextDark: boolean, event?: React.MouseEvent<HTMLElement> | MouseEvent) => {
    if (nextDark === isDarkMode) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const doc = document as Document & {
      startViewTransition?: (callback: () => void) => { ready: Promise<void> };
    };

    // GPU-accelerated circular ripple transition (Chrome / Edge / Safari) — eliminates AntD + Tailwind flicker
    if (typeof doc.startViewTransition === 'function' && !prefersReducedMotion) {
      const x = event && 'clientX' in event && event.clientX > 0 ? event.clientX : window.innerWidth - 120;
      const y = event && 'clientY' in event && event.clientY > 0 ? event.clientY : 32;
      const endRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      const transition = doc.startViewTransition(() => {
        applyDomTheme(nextDark);
        flushSync(() => {
          setIsDarkMode(nextDark);
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${endRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 420,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              pseudoElement: '::view-transition-new(root)',
            }
          );
        })
        .catch(() => {
          // Fallback silently if transition is interrupted by rapid toggling
        });
      return;
    }

    // Smooth CSS color fade fallback (Firefox / older browsers)
    if (!prefersReducedMotion) {
      document.documentElement.classList.add('theme-transitioning');
      if (transitionTimerRef.current) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
      }, 340);
    }

    applyDomTheme(nextDark);
    setIsDarkMode(nextDark);
  }, [isDarkMode]);

  const toggleTheme = useCallback(
    (event?: React.MouseEvent<HTMLElement> | MouseEvent) => {
      setDarkMode(!isDarkMode, event);
    },
    [isDarkMode, setDarkMode]
  );

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleTheme, setDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within ThemeProvider');
  return context;
};
