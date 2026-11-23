import { createContext, useContext } from 'react';
import { themes, type Appearance, type Theme } from '../../theme/palettes';

/**
 * The saved theme for this phone: `light` (cream) or `dark` (navy). A missing
 * or unknown value means `light`. Until Settings has a theme row, a web drive
 * picks navy by setting `localStorage['justgo:appearance:v1'] = 'dark'` on the
 * app origin before the app loads.
 */
export const appearancePreferenceKey = 'justgo:appearance:v1';

export type AppearancePreferences = Theme & {
  loading: boolean;
  saving: boolean;
  error: string | null;
  setAppearance: (appearance: Appearance) => Promise<void>;
};

// Guarded presentation fixtures and tests can render outside the root
// provider. They get the cream theme and never persist a choice.
const cream: AppearancePreferences = {
  ...themes.light,
  loading: false,
  saving: false,
  error: null,
  setAppearance: async () => {},
};
export const AppearanceContext = createContext<AppearancePreferences>(cream);
export const useAppearancePreferences = () => useContext(AppearanceContext);
export const useTheme = (): Theme => useAppearancePreferences();
