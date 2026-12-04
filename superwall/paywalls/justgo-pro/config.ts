import { definePaywall } from 'superwall/config';

export default definePaywall({
  name: 'JustGO Pro',
  background: { light: '#0B2133', dark: '#0B2133' },
  // Hard paywall: the placement gates the feature, and the page has no close.
  featureGating: 'gated',
  products: {
    annual: 'com.anthonyyoo.justgo.pro.annual',
    monthly: 'com.anthonyyoo.justgo.pro.monthly',
  },
});
