// libs/shared/ui-header/src/lib/ui-header.tsx

import { API } from '@domo/config';
import {
  type AuthStoreState,
  type LayoutStoreState,
  type UIStoreState,
  useAuthStore,
  useLayoutStore,
  useUIStore,
} from '@domo/state';
import { navigate } from '@domo/utils';
import { navbarLinks } from './navbarLinks';

interface UiHeaderProps {
  onLogout?: () => Promise<void> | void;
}

function UiHeader({ onLogout }: UiHeaderProps) {
  const headerVisible = useLayoutStore((s: LayoutStoreState) => s.headerVisible);
  const mobileMenuOpen = useLayoutStore((s: LayoutStoreState) => s.mobileMenuOpen);
  const toggleMobileMenu = useLayoutStore((s: LayoutStoreState) => s.toggleMobileMenu);
  const closeMobileMenu = useLayoutStore((s: LayoutStoreState) => s.closeMobileMenu);

  const themeMode = useUIStore((s: UIStoreState) => s.themeMode);
  const setThemeMode = useUIStore((s: UIStoreState) => s.setThemeMode);

  const user = useAuthStore((s: AuthStoreState) => s.user);
  const logoutStore = useAuthStore((s: AuthStoreState) => s.logout);

  function toggleTheme() {
    const next = themeMode === 'light' ? 'dark' : themeMode === 'dark' ? 'auto' : 'light';
    setThemeMode(next);
  }

  async function handleLogout() {
    try {
      if (onLogout) {
        await onLogout();
      } else {
        await API.post('/auth/logout');
      }
    } catch {
      // Ignore network errors if cookie is already expired
    } finally {
      logoutStore();
      closeMobileMenu();
      navigate('/login');
    }
  }

  if (!headerVisible) return null;

  const roles = user?.role ?? [];

  const filteredLinks = navbarLinks.filter((nav) => {
    if (nav.role.length === 0) return !user;
    return user && nav.role.some((r) => roles.some((role) => role === r));
  });

  return (
    <header className='fixed inset-x-0 top-0 z-50 bg-dark-hard shadow-md'>
      <main className='navbar flex items-center justify-between p-4'>
        {/* Brand */}
        <section className='flex items-center text-dark-light'>
          <a href='/' className='text-lg font-semibold hover:text-white transition-colors'>
            Domo
          </a>
        </section>

        {/* Desktop Navigation */}
        <nav className='hidden md:flex items-center space-x-6 text-dark-light ml-auto pr-5'>
          <button
            type='button'
            onClick={toggleTheme}
            className='mr-4 rounded border border-(--chip-line) bg-(--chip-bg) px-3 py-1.5 text-sm font-semibold text-(--sea-ink) shadow-[0_8px_22px_rgba(30,90,72,0.08)] transition hover:-translate-y-0.5'
          >
            {themeMode === 'auto' ? 'Auto' : themeMode === 'dark' ? 'Dark' : 'Light'}
          </button>

          {filteredLinks.map((link) => (
            <a key={link.title} href={link.link} className='hover:text-white transition-colors'>
              {link.title}
            </a>
          ))}

          {/* Logged-in user name + Logout button */}
          {user && (
            <div className='flex items-center space-x-4 border-l border-dark-soft pl-4'>
              <span className='text-sm font-medium text-white'>{user.fullName}</span>
              <button
                type='button'
                onClick={handleLogout}
                className='rounded bg-red-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-500'
              >
                Logout
              </button>
            </div>
          )}
        </nav>

        {/* Mobile Menu Button */}
        <button
          type='button'
          onClick={toggleMobileMenu}
          className='md:hidden text-dark-light px-3 py-2 rounded hover:bg-dark-soft'
        >
          ☰
        </button>
      </main>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className='md:hidden absolute right-4 top-16 z-50 bg-dark-hard p-4 rounded-md shadow-lg border border-dark-soft'>
          <nav className='flex flex-col space-y-4 text-dark-light'>
            {filteredLinks.map((link) => (
              <a key={link.title} href={link.link} className='hover:text-white transition-colors'>
                {link.title}
              </a>
            ))}

            {user && (
              <div className='flex flex-col space-y-2 border-t border-dark-soft pt-3'>
                <span className='text-sm font-medium text-white'>{user.fullName}</span>
                <button
                  type='button'
                  onClick={handleLogout}
                  className='rounded bg-red-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-500'
                >
                  Logout
                </button>
              </div>
            )}

            <button
              type='button'
              onClick={toggleTheme}
              className='rounded border border-(--chip-line) bg-(--chip-bg) px-3 py-1.5 text-sm font-semibold text-(--sea-ink) shadow-[0_8px_22px_rgba(30,90,72,0.08)] transition hover:-translate-y-0.5'
            >
              {themeMode === 'auto' ? 'Auto' : themeMode === 'dark' ? 'Dark' : 'Light'}
            </button>
          </nav>
        </div>
      )}
    </header>
  );
}

export { UiHeader };
