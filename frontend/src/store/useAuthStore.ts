import { create } from 'zustand';
import { api } from '../services/api';
import { User } from '../types';

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isInitialized: boolean;
  login: (email: string, password: string) => Promise<{ mfaRequired?: boolean; challengeToken?: string }>;
  verifyMfaLogin: (challengeToken: string, code: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchMe: () => Promise<void>;
  updateProfile: (updates: { fullName?: string }) => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  isInitialized: false,

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/auth/login', { email, password });
      const data = res.data.data;
      if (data.mfaRequired) {
        set({ isLoading: false });
        return { mfaRequired: true, challengeToken: data.challengeToken };
      }
      set({ user: data.user, isLoading: false, isInitialized: true });
      return { mfaRequired: false };
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  verifyMfaLogin: async (challengeToken, code) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/auth/mfa/verify-login', { challengeToken, code });
      set({ user: res.data.data.user, isLoading: false, isInitialized: true });
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  register: async (email, password, fullName) => {
    set({ isLoading: true });
    try {
      const res = await api.post('/auth/register', { email, password, fullName });
      set({ user: res.data.data.user, isLoading: false, isInitialized: true });
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // clear local state regardless
    }
    set({ user: null });
  },

  fetchMe: async () => {
    try {
      const res = await api.get('/auth/me');
      set({ user: res.data.data, isInitialized: true });
    } catch {
      set({ user: null, isInitialized: true });
    }
  },

  updateProfile: async (updates) => {
    const res = await api.patch('/auth/profile', updates);
    set((state) => ({
      user: state.user ? { ...state.user, profile: res.data.data } : null,
    }));
  },
}));
