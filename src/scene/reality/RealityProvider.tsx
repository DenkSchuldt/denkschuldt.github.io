"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

export interface Reality {
  id: string;
  label: string;
  phoneWallpaper?: string;
  aboutPhoto?: string;
}

export const BLUEPRINT_ART_MATERIAL = "denkos-blueprint-art";

export const FRACTURE_PORTRAITS = {
  phone: {
    anime: "/realities/anime/pinscher-wallpaper.webp",
    blueprint: "/realities/blueprint/pinscher.webp",
    abyss: "/realities/abyss/pinscher.webp",
  },
  about: {
    anime: "/realities/anime/about-photo.webp",
    blueprint: "/realities/blueprint/about.webp",
    abyss: "/realities/abyss/about.webp",
  },
} as const;

export const REALITIES: readonly Reality[] = [
  { id: "cinematic", label: "Cinematic" },
  {
    id: "blueprint",
    label: "Blueprint",
    phoneWallpaper: FRACTURE_PORTRAITS.phone.blueprint,
    aboutPhoto: FRACTURE_PORTRAITS.about.blueprint,
  },
  {
    id: "anime",
    label: "Anime",
    phoneWallpaper: FRACTURE_PORTRAITS.phone.anime,
    aboutPhoto: FRACTURE_PORTRAITS.about.anime,
  },
  { id: "grayscale", label: "Grayscale" },
  {
    id: "abyss",
    label: "Abyss",
    phoneWallpaper: FRACTURE_PORTRAITS.phone.abyss,
    aboutPhoto: FRACTURE_PORTRAITS.about.abyss,
  },
];

const REALITY_STORAGE_KEY = "denkos-reality";

function readStoredReality(stored: unknown): Reality {
  return REALITIES.find((reality) => reality.id === stored) ?? REALITIES[0];
}

export class RealityStore {
  private listeners = new Set<() => void>();
  private snapshot: Reality;
  private fracture: { startedAt: number } | null = null;
  constructor(stored: unknown = null) {
    this.snapshot = readStoredReality(stored);
  }
  getSnapshot = () => this.snapshot;
  getFracture = () => this.fracture;

  activateFracture(startedAt: number) {
    if (this.fracture) return false;
    this.fracture = { startedAt };
    this.listeners.forEach((listener) => listener());
    return true;
  }
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private commit(reality: Reality) {
    this.snapshot = reality;
    this.listeners.forEach((listener) => listener());
    try {
      sessionStorage.setItem(REALITY_STORAGE_KEY, reality.id);
    } catch {}
  }
  select(id: Reality["id"]) {
    if (this.fracture) return;
    const reality = REALITIES.find((option) => option.id === id);
    if (reality && reality !== this.snapshot) this.commit(reality);
  }
}

const RealityContext = createContext<RealityStore | null>(null);

export function RealityProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState(
    () =>
      new RealityStore(
        typeof window === "undefined" ? null : sessionStorage.getItem(REALITY_STORAGE_KEY),
      ),
  );
  useLayoutEffect(() => {
    const root = document.documentElement;
    const update = () => {
      root.dataset.denkosReality = store.getFracture() ? "fracture" : store.getSnapshot().id;
    };
    update();
    const unsubscribe = store.subscribe(update);
    return () => {
      unsubscribe();
      delete root.dataset.denkosReality;
    };
  }, [store]);
  return <RealityContext.Provider value={store}>{children}</RealityContext.Provider>;
}

export function useRealityStore() {
  const store = useContext(RealityContext);
  if (!store) throw new Error("useRealityStore must be used within RealityProvider.");
  return store;
}

export function useActiveReality<T>(selector: (reality: Reality) => T): T {
  const store = useRealityStore(),
    selectorRef = useRef(selector);
  selectorRef.current = selector;
  return useSyncExternalStore(
    store.subscribe,
    () => selectorRef.current(store.getSnapshot()),
    () => selectorRef.current(store.getSnapshot()),
  );
}

export function useRealityFracture() {
  const store = useRealityStore();
  return useSyncExternalStore(store.subscribe, store.getFracture, () => null);
}
