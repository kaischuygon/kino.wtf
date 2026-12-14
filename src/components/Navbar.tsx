import ThemeSwitcher from './ThemeSwitcher';
import Menu from './Menu';
import { getRoute } from '../routes';
import { Link } from '@tanstack/react-router';
import useAuth from '../hooks/useAuth';
import { useEffect, useState } from 'react';
import { loadUserProfile, updateUserProfile, type UserProfile } from '../lib/gamePersistence';
import { FaUser } from 'react-icons/fa';
import { MenuItem } from '@headlessui/react';
import DropdownMenu, { menuItemClassName } from './DropdownMenu';

export default function Navbar() {
  const { isConfigured, user, loading, signOut } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSavingTheme, setIsSavingTheme] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  useEffect(() => {
    let mounted = true;

    if (user && isConfigured) {
      loadUserProfile(user.id)
        .then((p) => {
          if (!mounted) return;
          setProfile(p);

          if (typeof document !== 'undefined') {
            // Keep local preference stable across HMR/remounts; fall back to profile theme.
            const localTheme = localStorage.getItem('theme');
            const nextTheme = localTheme || p?.preferred_theme || null;

            if (nextTheme) {
              document.documentElement.setAttribute('data-theme', nextTheme);
              localStorage.setItem('theme', nextTheme);
            }
          }
        })
        .catch(() => {
          // Silently fail on profile load
        });
    }

    return () => {
      mounted = false;
    };
  }, [user, isConfigured]);

  const handleThemeChange = async (theme: string) => {
    if (!user) return;
    setIsSavingTheme(true);
    try {
      const updatedProfile = await updateUserProfile(user.id, { preferred_theme: theme });
      if (updatedProfile) {
        setProfile(updatedProfile);
      }
    } catch {
      // Silently fail - theme is still applied locally via localStorage
    } finally {
      setIsSavingTheme(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
    } finally {
      setIsSigningOut(false);
    }
  };

  // A profile loaded for a previous session is ignored once signed out.
  const activeProfile = user && isConfigured ? profile : null;

  // Use profile username if available, otherwise extract from email
  const userLabel = activeProfile?.username || user?.email?.split('@')[0] || 'Profile';

  return (
    <nav className="navbar border rounded-box border-base-300 bg-base-200 w-full">
      <div className="navbar-start w-auto shrink-0">
        <Menu />
      </div>
      <div className="navbar-center flex-1 min-w-0 justify-center">
        <Link
          className="btn btn-ghost text-lg sm:text-xl font-display flex-nowrap min-w-0 px-2"
          to="/"
        >
          <span aria-hidden="true">{getRoute('home').emoji}&nbsp;</span>
          Kino.wtf
        </Link>
      </div>
      <div className="navbar-end w-auto shrink-0">
        {isConfigured ? (
          loading ? (
            <span className="loading loading-spinner loading-sm mx-1" />
          ) : user ? (
            <div className="mr-1">
              <DropdownMenu
                label={`Account menu for ${userLabel}`}
                button={
                  <div className="avatar avatar-placeholder">
                    <div className="bg-primary text-primary-content w-8 rounded-full">
                      <span className="text-xs" aria-hidden="true">
                        {userLabel.charAt(0).toUpperCase()}
                      </span>
                    </div>
                  </div>
                }
                buttonClassName="btn btn-ghost btn-sm btn-circle"
                anchor="bottom end"
                itemsClassName="w-52"
              >
                <p className="px-3 py-1 text-xs text-base-content/70 truncate">{userLabel}</p>
                <MenuItem>
                  <Link to="/auth" className={menuItemClassName}>
                    Account
                  </Link>
                </MenuItem>
                <MenuItem>
                  <Link to="/archive" className={menuItemClassName}>
                    Archive
                  </Link>
                </MenuItem>
                <MenuItem disabled={isSigningOut}>
                  <button className={menuItemClassName} onClick={handleSignOut}>
                    {isSigningOut && <span className="loading loading-spinner loading-sm" />}
                    {isSigningOut ? 'Signing Out...' : 'Sign Out'}
                  </button>
                </MenuItem>
              </DropdownMenu>
            </div>
          ) : (
            <div className="tooltip tooltip-bottom" data-tip="Sign in">
              <Link to="/auth" className="btn btn-ghost btn-sm btn-circle" aria-label="Sign in">
                <div className="avatar avatar-placeholder">
                  <div className="w-8 rounded-full">
                    <span className="text-xs">
                      <FaUser aria-hidden />
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          )
        ) : null}
        <ThemeSwitcher
          onThemeChange={handleThemeChange}
          activeTheme={activeProfile?.preferred_theme ?? null}
          loading={isSavingTheme}
          disabled={isSavingTheme}
        />
      </div>
    </nav>
  );
}
