import { createContext, useContext } from 'react';
import {
  defaultAppearance,
  themes,
  type Appearance,
  type Theme,
} from '../../theme/palettes';

/**
 * The saved theme for this phone: `light` (cream) or `dark` (navy), chosen in
 * Settings. A missing or unknown value means navy. A web drive can pick a theme
 * before the app loads by setting `localStorage['justgo:appearance:v1']` on
 * the app origin.
 */
export const appearancePreferenceKey = 'justgo:appearance:v1';

export type AppearancePreferences = Theme & {
  loading: boolean;
  saving: boolean;
  error: string | null;
  setAppearance: (appearance: Appearance) => Promise<void>;
};

// Guarded presentation fixtures, tests and the root error boundary render
// outside the root provider. They get the default theme and never persist a
// choice.
const unsaved: AppearancePreferences = {
  ...themes[defaultAppearance],
  loading: false,
  saving: false,
  error: null,
  setAppearance: async () => {},
};
export const AppearanceContext = createContext<AppearancePreferences>(unsaved);
export const useAppearancePreferences = () => useContext(AppearanceContext);
export const useTheme = (): Theme => useAppearancePreferences();
