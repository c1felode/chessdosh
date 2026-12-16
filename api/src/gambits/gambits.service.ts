import type { GambitCatalogEntry, GambitLevel, GambitSide } from './gambit-catalog';
import { gambitCatalog } from './gambit-catalog';

export function findGambit(slug: string): GambitCatalogEntry | undefined {
  return gambitCatalog.find((gambit) => gambit.slug === slug);
}

export function gambits(q?: string, side?: string, level?: string): GambitCatalogEntry[] {
  const query = q?.trim().toLowerCase();
  const sideFilter = side === 'white' || side === 'black' ? side as GambitSide : null;
  const levelFilter = level === 'beginner' || level === 'intermediate' || level === 'advanced' ? level as GambitLevel : null;

  return gambitCatalog.filter((gambit) =>
    (!query || gambit.name.toLowerCase().includes(query) || gambit.slug.includes(query))
    && (!sideFilter || gambit.side === sideFilter)
    && (!levelFilter || gambit.level === levelFilter),
  );
}
