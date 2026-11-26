import {
  LibreBaskerville_400Regular,
  LibreBaskerville_700Bold,
} from '@expo-google-fonts/libre-baskerville';
import { displayFontFamilies as nativeFamilies } from './display-font';
import { displayFontFamilies } from './display-font.web';

function webDisplayToken(): string | undefined {
  let family: string | undefined;
  jest.isolateModules(() => {
    // tokens picks its platform value once at import, from this registry's copy.
    const { Platform } =
      require('react-native') as typeof import('react-native');
    jest
      .spyOn(Platform, 'select')
      .mockImplementation(
        (spec: Record<string, unknown>) => spec.web ?? spec.default,
      );
    family = (
      require('../../theme/tokens') as typeof import('../../theme/tokens')
    ).fontFamilies.display;
  });
  return family;
}

it('loads the regular and bold Libre Baskerville faces on web as one family', () => {
  expect(displayFontFamilies).toEqual([
    {
      fontFamily: 'Libre Baskerville',
      fontDefinitions: [
        { path: LibreBaskerville_400Regular, weight: 400 },
        { path: LibreBaskerville_700Bold, weight: 700 },
      ],
    },
  ]);
});

it('draws web display text in the family the web loader registers first', () => {
  const [loaded] = displayFontFamilies;
  expect(webDisplayToken()?.split(',')[0]).toBe(
    JSON.stringify(loaded?.fontFamily),
  );
});

it('keeps native on the built-in Baskerville with nothing to load', () => {
  expect(nativeFamilies).toEqual([]);
});
