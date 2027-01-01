/**
 * PIXEL CABINET — Central SDK & Ad Monetization Configuration
 *
 * Edit this ONE file to switch from safe local preview ("mock")
 * to live Google AdSense, H5 Games Ads, CrazyGames, or Poki.
 */
export const ARCADE_CONFIG = {
  siteName: 'PIXEL CABINET',
  version: '1.1.0',

  // Provider options:
  //   'mock'       -> Safe built-in preview ads (zero external scripts, instant testing)
  //   'adsense'    -> Google AdSense display banners + built-in fallback for interstitial/rewarded
  //   'h5games'    -> Google H5 Games Ads (Ad Placement API: adBreak / adConfig) + AdSense banners
  //   'crazygames' -> CrazyGames SDK v3 (auto-detected when hosted on CrazyGames)
  //   'poki'       -> Poki SDK v2 (auto-detected when hosted on Poki)
  adProvider: 'mock',

  adsense: {
    // Replace with your approved Google AdSense publisher ID (e.g. 'ca-pub-1234567890123456')
    clientId: 'ca-pub-XXXXXXXXXXXXXXXX',
    testMode: true,
    slots: {
      hubBanner: '0000000001',
      vaultBanner: '0000000002'
    }
  },

  rules: {
    // Show an interstitial ad every N completed game rounds
    interstitialEveryNGameOvers: 3,
    // Minimum seconds between interstitial ads
    interstitialCooldownSec: 60,
    // Duration of mock interstitial / rewarded preview ads (seconds)
    mockInterstitialSec: 3,
    mockRewardedSec: 4,
    // Feature toggles
    bannerEnabled: true,
    interstitialEnabled: true,
    rewardedEnabled: true,
    consentBannerEnabled: true
  },

  analytics: {
    // Set true to log every SDK event to browser console for debugging
    debug: false,
    // Automatically pushes events to window.dataLayer (GA4 / GTM compatible) if present
    useDataLayer: true
  },

  embed: {
    // Allow external websites to embed games via <iframe> and listen via postMessage
    allowPostMessage: true
  }
};

export function isLiveAdSenseConfigured() {
  const id = ARCADE_CONFIG.adsense.clientId || '';
  return (
    (ARCADE_CONFIG.adProvider === 'adsense' || ARCADE_CONFIG.adProvider === 'h5games') &&
    id.startsWith('ca-pub-') &&
    !id.includes('XXXX')
  );
}
