import { catalogSchema, type Catalog } from '@justgo/contracts';
import data from './bundled-catalog.json';

/**
 * The opener catalog the app ships, generated from the API seed migrations by
 * `apps/api/scripts/opener-catalog.ts`. Openers are retired, never deleted:
 * `retired` keeps them so history still resolves, and no deck shows them.
 */
export type BundledCatalog = Catalog & { retired: Catalog['cards'] };

export const bundledCatalog: BundledCatalog = {
  cards: catalogSchema.parse({ cards: data.cards }).cards,
  retired: catalogSchema.parse({ cards: data.retired }).cards,
};
