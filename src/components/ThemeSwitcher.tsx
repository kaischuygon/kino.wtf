import { useEffect, useState } from 'react';
import { MenuItem } from '@headlessui/react';
import { FaPalette } from 'react-icons/fa';
import DropdownMenu, { menuItemClassName } from './DropdownMenu';
import { themeChange } from 'theme-change';

const themes = [
  'light',
  'dark',
  'cupcake',
  'bumblebee',
  'emerald',
  'corporate',
  'synthwave',
  'retro',
  'cyberpunk',
  'valentine',
  'halloween',
  'garden',
  'forest',
  'aqua',
  'lofi',
  'pastel',
  'fantasy',
  'wireframe',
  'black',
  'luxury',
  'dracula',
  'cmyk',
  'autumn',
  'business',
  'acid',
  'lemonade',
  'night',
  'coffee',
  'winter',
  'dim',
  'nord',
  'sunset',
  'caramellatte',
  'abyss',
  'silk',
];

interface ThemeSwitcherProps {
  onThemeChange?: (theme: string) => Promise<void> | void;
  activeTheme?: string | null;
  disabled?: boolean;
  loading?: boolean;
}

export default function ThemeSwitcher({
  onThemeChange,
  activeTheme = null,
  disabled = false,
  loading = false,
}: ThemeSwitcherProps) {
  const [active, setActive] = useState('');
  const selectedTheme = activeTheme ?? active;

  useEffect(() => {
    themeChange(false);
    const nextTheme =
      typeof window !== 'undefined'
        ? localStorage.getItem('theme') || document.documentElement.getAttribute('data-theme') || ''
        : '';

    if (nextTheme) {
      const timeoutId = window.setTimeout(() => {
        setActive(nextTheme);
      }, 0);

      return () => window.clearTimeout(timeoutId);
    }

    // 👆 false parameter is required for react project
  }, []);

  return (
    <DropdownMenu
      label="Change theme"
      tooltip={{ text: 'Change theme', className: 'tooltip-left sm:tooltip-bottom' }}
      button={
        loading ? (
          <span className="loading loading-spinner loading-sm" />
        ) : (
          <FaPalette aria-hidden />
        )
      }
      buttonClassName="btn btn-ghost btn-square"
      anchor="bottom end"
      itemsClassName="w-max"
      disabled={disabled || loading}
    >
      {themes.map((theme) => (
        <MenuItem key={theme} disabled={disabled || loading}>
          <button
            className={[
              menuItemClassName,
              theme === selectedTheme ? 'btn-primary data-focus:bg-primary/80' : '',
            ].join('\x20')}
            aria-current={theme === selectedTheme ? 'true' : undefined}
            value={theme}
            onClick={async () => {
              if (typeof document === 'undefined') return;
              document.documentElement.setAttribute('data-theme', theme);
              localStorage.setItem('theme', theme);
              setActive(theme);
              await onThemeChange?.(theme);
            }}
          >
            <div
              data-theme={theme}
              aria-hidden="true"
              className="bg-base-100 grid shrink-0 grid-cols-2 gap-0.5 rounded-field p-1 border border-base-300"
            >
              <div className="bg-base-content size-1 rounded-selector" />
              <div className="bg-primary size-1 rounded-selector" />
              <div className="bg-secondary size-1 rounded-selector" />
              <div className="bg-accent size-1 rounded-selector" />
            </div>
            {theme}
          </button>
        </MenuItem>
      ))}
    </DropdownMenu>
  );
}
