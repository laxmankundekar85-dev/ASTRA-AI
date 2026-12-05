import { ComponentType, LazyExoticComponent } from "react";

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T>;
