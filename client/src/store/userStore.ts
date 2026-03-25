import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UserState {
  userId: string | null;
  anonymousId: string | null;
  postcodePrefix: string | null;
  setUser: (userId: string, anonymousId: string) => void;
  setPostcodePrefix: (p: string | null) => void;
  clear: () => void;
}

export const useUserStore = create(
  persist<UserState>(
    (set) => ({
      userId: null,
      anonymousId: null,
      postcodePrefix: null,
      setUser: (userId, anonymousId) => set({ userId, anonymousId }),
      setPostcodePrefix: (postcodePrefix) => set({ postcodePrefix }),
      clear: () =>
        set({ userId: null, anonymousId: null, postcodePrefix: null }),
    }),
    { name: "public-signal-user" }
  )
);
