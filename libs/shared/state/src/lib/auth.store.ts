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
  setUser: (user: User | null) => void; // 👈 Add setUser action signature
  logout: () => void;
  hydrate: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isAuthenticated: false,

  login: ({ user, accessToken, refreshToken }) => {
    localStorage.setItem('auth_user', JSON.stringify(user));
    localStorage.setItem('auth_access', accessToken);
    localStorage.setItem('auth_refresh', refreshToken);

    set({
      user,
      accessToken,
      refreshToken,
      isAuthenticated: true,
    });
  },

  // 👈 Implement setUser action
  setUser: (user) => {
    if (user) {
      localStorage.setItem('auth_user', JSON.stringify(user));
    } else {
      localStorage.removeItem('auth_user');
    }
    set({ user, isAuthenticated: !!user });
  },

  logout: () => {
    localStorage.removeItem('auth_user');
    localStorage.removeItem('auth_access');
    localStorage.removeItem('auth_refresh');

    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
    });
  },

  hydrate: () => {
    const rawUser = localStorage.getItem('auth_user');
    const access = localStorage.getItem('auth_access');
    const refresh = localStorage.getItem('auth_refresh');

    if (!rawUser) {
      set({
        user: null,
        accessToken: access,
        refreshToken: refresh,
        isAuthenticated: false,
      });
      return;
    }

    const parsedUser: User = JSON.parse(rawUser);

    set({
      user: parsedUser,
      accessToken: access,
      refreshToken: refresh,
      isAuthenticated: true,
    });
  },
}));

export type AuthStoreState = ReturnType<typeof useAuthStore.getState>;
