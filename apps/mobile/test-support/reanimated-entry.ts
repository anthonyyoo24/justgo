// `react-native-reanimated` maps here and `react-native-reanimated/mock` maps
// to the stub. Two paths let Expo Router's test mocks, which replace the entry
// with `/mock`, load the stub instead of mocking it with itself.
export * from './reanimated';
export { default } from './reanimated';
