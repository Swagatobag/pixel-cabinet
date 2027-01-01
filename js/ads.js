import { ARCADE_CONFIG, isLiveAdSenseConfigured } from './config.js';
import { sdk } from './sdk.js';

const CONSENT_KEY = 'pixel_cabinet_ad_consent_v1';

/**
 * ArcadeAdManager — Clean, retention-friendly ad layer for HTML5 games.
 *
 * Supports:
 *  - Display banner slots (hub + vault) with zero layout shift
 *  - Interstitial ads with smart round/cooldown frequency capping
 *  - Rewarded ads (e.g. "Watch Ad for 2× Score")
 *  - Google AdSense / H5 Games Ads (adBreak), CrazyGames, Poki, and safe Mock mode
 *  - Persistent privacy consent banner
 */
class ArcadeAdManager {
  constructor() {
    this.gameOversSinceAd = 0;
    this.lastInterstitialAt = 0;
    this.adBusy = false;
    this.scriptLoaded = false;
    this.adsDisabledByEmbed = new URLSearchParams(window.location.search).get('ads') === '0';
    this.audio = null;
    this.consent = this.readConsent();
  }

  init({ audio = null } = {}) {
    this.audio = audio;

    if (this.adsDisabledByEmbed) {
      document.querySelectorAll('.ad-slot-section, .ad-banner-slot').forEach((el) => {
        el.classList.add('hidden');
      });
      return;
    }

    this.ensureOverlayDOM();

    if (isLiveAdSenseConfigured()) {
      this.loadAdSenseScript();
    }

    this.renderBannerSlots();

    if (ARCADE_CONFIG.rules.consentBannerEnabled && !this.consent) {
      this.showConsentBanner();
    }
  }

  readConsent() {
    try {
      return window.localStorage.getItem(CONSENT_KEY) || null;
    } catch {
      return null;
    }
  }

  setConsent(choice) {
    this.consent = choice; // 'accepted' | 'essential'
    try {
      window.localStorage.setItem(CONSENT_KEY, choice);
    } catch {
      // Ignore storage errors
    }
    sdk.emit('consentChange', { consent: choice });
    document.getElementById('consent-banner')?.classList.add('hidden');
  }

  loadAdSenseScript() {
    if (this.scriptLoaded) return;
    const client = ARCADE_CONFIG.adsense.clientId;
    if (!client || client.includes('XXXX')) return;

    const existing = document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
    const setupH5 = () => {
      if (ARCADE_CONFIG.adProvider === 'h5games') {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adBreak = window.adConfig = function (o) {
          window.adsbygoogle.push(o);
        };
        window.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
      }
    };

    if (existing) {
      this.scriptLoaded = true;
      setupH5();
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    if (ARCADE_CONFIG.adsense.testMode) {
      script.dataset.adbreakTest = 'on';
    }
    script.onload = setupH5;
    document.head.appendChild(script);
    this.scriptLoaded = true;
  }

  renderBannerSlots() {
    const sections = document.querySelectorAll('.ad-slot-section');
    if (!ARCADE_CONFIG.rules.bannerEnabled || this.adsDisabledByEmbed) {
      sections.forEach((el) => el.classList.add('hidden'));
      return;
    }

    const slots = document.querySelectorAll('[data-ad-slot]');

    slots.forEach((container) => {
      const slotKey = container.dataset.adSlot;
      const liveId = ARCADE_CONFIG.adsense.slots[slotKey];
      const hasRealSlot = isLiveAdSenseConfigured() && liveId && !liveId.startsWith('000000');

      if (hasRealSlot) {
        container.innerHTML = `
          <div class="ad-label-row">
            <span class="ad-label">ADVERTISEMENT</span>
          </div>
          <ins class="adsbygoogle"
               style="display:block"
               data-ad-client="${ARCADE_CONFIG.adsense.clientId}"
               data-ad-slot="${liveId}"
               data-ad-format="auto"
               data-full-width-responsive="true"></ins>
        `;
        try {
          (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch {
          // Ad blocker or awaiting approval
        }
      } else if (ARCADE_CONFIG.adProvider === 'mock') {
        // Honest, crisp placeholder marquee for local mock preview mode only
        const copy = slotKey === 'hubBanner'
          ? { title: 'Your AdSense Banner Here', sub: '728×90 / Responsive display slot · Zero layout shift · Configure in js/config.js' }
          : { title: 'Sponsored Cabinet Slot', sub: 'Secondary placement ready for Google AdSense or direct indie sponsors' };

        container.innerHTML = `
          <div class="ad-label-row">
            <span class="ad-label">AD SLOT · MOCK PREVIEW</span>
            <a href="sdk.html#ads" class="ad-setup-link">Configure AdSense →</a>
          </div>
          <div class="ad-mock-banner">
            <div class="ad-mock-badge">AD</div>
            <div class="ad-mock-copy">
              <strong>${copy.title}</strong>
              <span>${copy.sub}</span>
            </div>
            <a href="sdk.html" class="btn btn-secondary btn-sm">SDK Docs</a>
          </div>
        `;
      } else {
        // Hide container cleanly until real Ad Unit Slot ID is provided
        container.closest('.ad-slot-section')?.classList.add('hidden');
      }
    });
  }

  onGameOver() {
    this.gameOversSinceAd += 1;
  }

  shouldShowInterstitial() {
    if (this.adsDisabledByEmbed || !ARCADE_CONFIG.rules.interstitialEnabled) return false;
    if (this.gameOversSinceAd < ARCADE_CONFIG.rules.interstitialEveryNGameOvers) return false;
    const elapsedSec = (Date.now() - this.lastInterstitialAt) / 1000;
    return elapsedSec >= ARCADE_CONFIG.rules.interstitialCooldownSec;
  }

  async showInterstitial({ placement = 'game_over', force = false } = {}) {
    if (this.adBusy) return { shown: false, provider: 'busy' };
    if (!force && !this.shouldShowInterstitial()) {
      return { shown: false, provider: 'frequency_capped' };
    }

    this.adBusy = true;
    const prevMuted = this.audio?.muted ?? false;
    if (this.audio && !prevMuted) this.audio.setMuted(true);
    sdk.emit('adStart', { type: 'interstitial', placement, provider: ARCADE_CONFIG.adProvider });

    let result = { shown: false, provider: ARCADE_CONFIG.adProvider };

    try {
      if (ARCADE_CONFIG.adProvider === 'h5games' && typeof window.adBreak === 'function') {
        result = await this.runH5Interstitial(placement);
      } else if (window.CrazyGames?.SDK?.ad?.requestAd) {
        result = await this.runCrazyGamesAd('midgame');
      } else if (window.PokiSDK?.commercialBreak) {
        await window.PokiSDK.commercialBreak();
        result = { shown: true, provider: 'poki' };
      } else {
        result = await this.showMockAdModal({
          type: 'interstitial',
          title: 'Sponsor Break',
          subtitle: `Preview interstitial (${placement}). Configure live Google H5 Games Ads in js/config.js.`,
          durationSec: ARCADE_CONFIG.rules.mockInterstitialSec
        });
      }

      if (result.shown) {
        this.gameOversSinceAd = 0;
        this.lastInterstitialAt = Date.now();
      }
    } catch (err) {
      sdk.emit('adError', { type: 'interstitial', message: String(err) });
      result = { shown: false, provider: ARCADE_CONFIG.adProvider, error: String(err) };
    } finally {
      if (this.audio && !prevMuted) this.audio.setMuted(false);
      this.adBusy = false;
      sdk.emit('adEnd', { type: 'interstitial', placement, ...result });
    }

    return result;
  }

  async showRewarded({ reason = 'double_score' } = {}) {
    if (this.adsDisabledByEmbed || !ARCADE_CONFIG.rules.rewardedEnabled) {
      return { rewarded: false, provider: 'disabled' };
    }
    if (this.adBusy) return { rewarded: false, provider: 'busy' };

    this.adBusy = true;
    const prevMuted = this.audio?.muted ?? false;
    if (this.audio && !prevMuted) this.audio.setMuted(true);
    sdk.emit('adStart', { type: 'rewarded', reason, provider: ARCADE_CONFIG.adProvider });

    let result = { rewarded: false, provider: ARCADE_CONFIG.adProvider };

    try {
      if (ARCADE_CONFIG.adProvider === 'h5games' && typeof window.adBreak === 'function') {
        result = await this.runH5Rewarded(reason);
      } else if (window.CrazyGames?.SDK?.ad?.requestAd) {
        const res = await this.runCrazyGamesAd('rewarded');
        result = { rewarded: res.shown, provider: 'crazygames' };
      } else if (window.PokiSDK?.rewardedBreak) {
        const ok = await window.PokiSDK.rewardedBreak();
        result = { rewarded: Boolean(ok), provider: 'poki' };
      } else {
        const res = await this.showMockAdModal({
          type: 'rewarded',
          title: 'Rewarded Video Preview',
          subtitle: 'Watch to unlock 2× score bonus! Replace with live H5 Games / CrazyGames / Poki rewarded ads anytime.',
          durationSec: ARCADE_CONFIG.rules.mockRewardedSec
        });
        result = { rewarded: res.completed, provider: 'mock' };
      }

      if (result.rewarded) {
        sdk.emit('rewardClaimed', { reason, provider: result.provider });
      }
    } catch (err) {
      sdk.emit('adError', { type: 'rewarded', message: String(err) });
      result = { rewarded: false, provider: ARCADE_CONFIG.adProvider, error: String(err) };
    } finally {
      if (this.audio && !prevMuted) this.audio.setMuted(false);
      this.adBusy = false;
      sdk.emit('adEnd', { type: 'rewarded', reason, ...result });
    }

    return result;
  }

  runH5Interstitial(name) {
    return new Promise((resolve) => {
      window.adBreak({
        type: 'next',
        name,
        adBreakDone: (info) => {
          resolve({ shown: info?.breakStatus === 'viewed', provider: 'h5games', status: info?.breakStatus });
        }
      });
    });
  }

  runH5Rewarded(name) {
    return new Promise((resolve) => {
      let granted = false;
      window.adBreak({
        type: 'reward',
        name,
        beforeReward: (showAdFn) => showAdFn(),
        adViewed: () => {
          granted = true;
        },
        adDismissed: () => {
          granted = false;
        },
        adBreakDone: (info) => {
          resolve({ rewarded: granted, provider: 'h5games', status: info?.breakStatus });
        }
      });
    });
  }

  runCrazyGamesAd(type) {
    return new Promise((resolve) => {
      window.CrazyGames.SDK.ad.requestAd(type, {
        adStarted: () => {},
        adFinished: () => resolve({ shown: true, provider: 'crazygames' }),
        adError: () => resolve({ shown: false, provider: 'crazygames' })
      });
    });
  }

  ensureOverlayDOM() {
    if (document.getElementById('ad-overlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'ad-overlay';
    overlay.className = 'ad-overlay hidden';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Advertisement');
    overlay.innerHTML = `
      <div class="ad-modal-card">
        <div class="ad-modal-top">
          <span class="ad-pill" id="ad-modal-kind">SPONSOR PREVIEW</span>
          <span class="ad-timer" id="ad-modal-timer">3s</span>
        </div>
        <div class="ad-modal-media">
          <div class="ad-modal-graphic" aria-hidden="true">
            <span class="dot red"></span>
            <span class="dot amber"></span>
            <span class="dot mint"></span>
          </div>
          <h3 class="ad-modal-title" id="ad-modal-title">Sponsor Break</h3>
          <p class="ad-modal-sub" id="ad-modal-sub"></p>
        </div>
        <div class="ad-progress-track">
          <div class="ad-progress-fill" id="ad-progress-fill"></div>
        </div>
        <div class="ad-modal-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="ad-btn-skip">Skip</button>
          <button type="button" class="btn btn-primary btn-sm hidden" id="ad-btn-claim">Claim Reward</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  showMockAdModal({ type, title, subtitle, durationSec = 3 }) {
    this.ensureOverlayDOM();
    const overlay = document.getElementById('ad-overlay');
    const kindEl = document.getElementById('ad-modal-kind');
    const timerEl = document.getElementById('ad-modal-timer');
    const titleEl = document.getElementById('ad-modal-title');
    const subEl = document.getElementById('ad-modal-sub');
    const fillEl = document.getElementById('ad-progress-fill');
    const skipBtn = document.getElementById('ad-btn-skip');
    const claimBtn = document.getElementById('ad-btn-claim');

    kindEl.textContent = type === 'rewarded' ? 'REWARDED AD PREVIEW' : 'INTERSTITIAL AD PREVIEW';
    titleEl.textContent = title;
    subEl.textContent = subtitle;
    fillEl.style.width = '0%';
    claimBtn.classList.add('hidden');
    skipBtn.textContent = type === 'rewarded' ? 'Cancel' : 'Skip';
    skipBtn.disabled = type === 'interstitial';
    overlay.classList.remove('hidden');

    return new Promise((resolve) => {
      const start = performance.now();
      const totalMs = durationSec * 1000;
      let finished = false;
      let raf = null;

      const finish = (completed) => {
        if (finished) return;
        finished = true;
        if (raf) cancelAnimationFrame(raf);
        overlay.classList.add('hidden');
        skipBtn.removeEventListener('click', onSkip);
        claimBtn.removeEventListener('click', onClaim);
        resolve({ shown: true, completed, provider: 'mock' });
      };

      const onSkip = () => finish(false);
      const onClaim = () => finish(true);

      skipBtn.addEventListener('click', onSkip);
      claimBtn.addEventListener('click', onClaim);

      const tick = (now) => {
        if (finished) return;
        const elapsed = now - start;
        const pct = Math.min(100, (elapsed / totalMs) * 100);
        const rem = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
        fillEl.style.width = `${pct}%`;
        timerEl.textContent = rem > 0 ? `${rem}s` : 'DONE';

        if (elapsed >= 1500 && type === 'interstitial') {
          skipBtn.disabled = false;
        }

        if (elapsed >= totalMs) {
          if (type === 'rewarded') {
            claimBtn.classList.remove('hidden');
            skipBtn.classList.add('hidden');
            return;
          }
          finish(true);
          return;
        }
        raf = requestAnimationFrame(tick);
      };

      skipBtn.classList.remove('hidden');
      raf = requestAnimationFrame(tick);
    });
  }

  showConsentBanner() {
    if (document.getElementById('consent-banner')) return;
    const bar = document.createElement('div');
    bar.id = 'consent-banner';
    bar.className = 'consent-banner';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Privacy and ad preferences');
    bar.innerHTML = `
      <div class="consent-copy">
        <strong>Ad &amp; Storage Preferences</strong>
        <span>We save high scores locally and reserve ad slots to keep games free.</span>
      </div>
      <div class="consent-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-consent-essential">Essential Only</button>
        <button type="button" class="btn btn-primary btn-sm" id="btn-consent-accept">Allow Ads</button>
      </div>
    `;
    document.body.appendChild(bar);
    document.getElementById('btn-consent-essential')?.addEventListener('click', () => this.setConsent('essential'));
    document.getElementById('btn-consent-accept')?.addEventListener('click', () => this.setConsent('accepted'));
  }
}

export const adManager = new ArcadeAdManager();
