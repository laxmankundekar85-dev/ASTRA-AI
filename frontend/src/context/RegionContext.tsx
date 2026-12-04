import { createContext, ReactNode, useContext, useState } from "react";

export interface RegionConfig {
  id: string;
  label: string;
  lat: number;
  lon: number;
  alt: number;
  zoom: number;
}

export const REGIONS: RegionConfig[] = [
  { id: "global", label: "Global Overview", lat: 20.0, lon: 76.0, alt: 14500000, zoom: 1.8 },
  { id: "india", label: "India & South Asia", lat: 21.5, lon: 78.5, alt: 4200000, zoom: 4.2 },
  { id: "north_america", label: "North America", lat: 37.5, lon: -98.0, alt: 5500000, zoom: 3.4 },
  { id: "europe", label: "Europe & Mediterranean", lat: 48.5, lon: 11.0, alt: 4500000, zoom: 3.8 },
];

interface RegionContextValue {
  region: RegionConfig;
  setRegionById: (id: string) => void;
}

const RegionContext = createContext<RegionContextValue>({
  region: REGIONS[0],
  setRegionById: () => {},
});

export function useRegion() {
  return useContext(RegionContext);
}

export function RegionProvider({ children }: { children: ReactNode }) {
  const [region, setRegion] = useState<RegionConfig>(REGIONS[0]);
  const setRegionById = (id: string) => {
    const found = REGIONS.find((r) => r.id === id);
    if (found) setRegion(found);
  };
  return <RegionContext.Provider value={{ region, setRegionById }}>{children}</RegionContext.Provider>;
}
