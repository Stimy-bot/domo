// libs/shared/state/src/lib/auth.store.ts
import { create } from 'zustand';

export type UserRole = 'user' | 'admin' | 'superAdmin';

export interface User {
  id: string;
  fullName: string;
  email: string;
  role: UserRole[];
  profilePictureUrl: string;
  bio: string;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;

  // Actions
  login: (payload: { user: User; accessToken: string; refreshToken: string }) => void;
  setUser: (user: User | null) => void;
  logout: (onAfterLogout?: () => void) => void;
  hydrate: () => void;
}

const AUTH_STORAGE_KEYS = {
  user: 'auth_user',
  access: 'auth_access',
  refresh: 'auth_refresh',
} as const;

const isBrowser = (): boolean => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

const getStorageItem = (key: string): string | null => {
  if (!isBrowser()) {
    return null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const setStorageItem = (key: string, value: string): void => {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or privacy-mode write errors
  }
};

const removeStorageItem = (key: string): void => {
  if (!isBrowser()) {
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
};

const clearAuthStorage = (): void => {
  removeStorageItem(AUTH_STORAGE_KEYS.user);
  removeStorageItem(AUTH_STORAGE_KEYS.access);
  removeStorageItem(AUTH_STORAGE_KEYS.refresh);
};

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isAuthenticated: false,

  login: ({ user, accessToken, refreshToken }) => {
    setStorageItem(AUTH_STORAGE_KEYS.user, JSON.stringify(user));
    setStorageItem(AUTH_STORAGE_KEYS.access, accessToken);
    setStorageItem(AUTH_STORAGE_KEYS.refresh, refreshToken);

    set({
      user,
      accessToken,
      refreshToken,
      isAuthenticated: true,
    });
  },

  setUser: (user) => {
    if (user) {
      setStorageItem(AUTH_STORAGE_KEYS.user, JSON.stringify(user));
    } else {
      removeStorageItem(AUTH_STORAGE_KEYS.user);
    }
    set({ user, isAuthenticated: !!user });
  },

  logout: (onAfterLogout) => {
    clearAuthStorage();

    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
    });

    onAfterLogout?.();
  },

  hydrate: () => {
    if (!isBrowser()) {
      return;
    }

    const rawUser = getStorageItem(AUTH_STORAGE_KEYS.user);
    const access = getStorageItem(AUTH_STORAGE_KEYS.access);
    const refresh = getStorageItem(AUTH_STORAGE_KEYS.refresh);

    if (!rawUser) {
      set({
        user: null,
        accessToken: access,
        refreshToken: refresh,
        isAuthenticated: false,
      });
      return;
    }

    try {
      const parsedUser = JSON.parse(rawUser) as User;

      if (!parsedUser || typeof parsedUser !== 'object' || !parsedUser.id) {
        throw new Error('Invalid stored user shape');
      }

      set({
        user: parsedUser,
        accessToken: access,
        refreshToken: refresh,
        isAuthenticated: true,
      });
    } catch {
      clearAuthStorage();
      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
      });
    }
  },
}));

export type AuthStoreState = ReturnType<typeof useAuthStore.getState>;
