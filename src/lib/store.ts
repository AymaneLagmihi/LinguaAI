import { create } from 'zustand';

interface UserProfile {
  id: string;
  email: string;
  target_language: string;
  proficiency_level: string;
}

interface AppState {
  user: UserProfile | null;
  setUser: (user: UserProfile | null) => void;
  micState: 'idle' | 'recording' | 'processing';
  setMicState: (state: 'idle' | 'recording' | 'processing') => void;
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
}

export const useStore = create<AppState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  micState: 'idle',
  setMicState: (state) => set({ micState: state }),
  isPlaying: false,
  setIsPlaying: (isPlaying) => set({ isPlaying }),
}));
