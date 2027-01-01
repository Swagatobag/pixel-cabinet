import { ARCADE_CONFIG } from './config.js';
import { storage } from './storage.js';

/**
 * PIXEL CABINET — Universal Game & Portal SDK
 *
 * Exposes window.PixelCabinetSDK for:
 *  - Lifecycle event hooks (gameStart, scoreUpdate, gameOver, rewardClaimed, ads)
 *  - Auto-forwarding to CrazyGames / Poki portals when available
 *  - Cross-origin iframe postMessage bridge for third-party embeds
 *  - Analytics dataLayer forwarding (GA4 / GTM ready)
 */
class PixelCabinetSDKImpl {
  constructor() {
    this.version = ARCADE_CONFIG.version;
    this.config = ARCADE_CONFIG;
    this.listeners = new Map();
    this.eventLog = [];
    this.initialized = false;
    this.adManager = null;
    this.hostController = null;
    this.gameCatalog = [];
    this.activeGameId = null;
    this.portal = 'standalone';
  }

  init({ adManager = null, hostController = null, games = [] } = {}) {
    if (adManager) this.adManager = adManager;
    if (hostController) this.hostController = hostController;
    if (games.length) {
      this.gameCatalog = games.map((g) => ({
        id: g.id,
        title: g.title,
        genre: g.genre,
        category: g.category,
        accent: g.accent
      }));
    }

    if (this.initialized) return this;
    this.initialized = true;
    this.portal = this.detectPortal();

    if (ARCADE_CONFIG.embed.allowPostMessage) {
      window.addEventListener('message', (e) => this.handleHostMessage(e));
    }

    this.emit('ready', {
      version: this.version,
      portal: this.portal,
      adProvider: ARCADE_CONFIG.adProvider,
      games: this.gameCatalog
    });
    return this;
  }

  detectPortal() {
    if (ARCADE_CONFIG.adProvider === 'crazygames' && window.CrazyGames?.SDK) return 'crazygames';
    if (ARCADE_CONFIG.adProvider === 'poki' && window.PokiSDK) return 'poki';
    if (window.CrazyGames?.SDK) return 'crazygames';
    if (window.PokiSDK) return 'poki';
    if (window.self !== window.top) return 'iframe';
    return 'standalone';
  }

  on(eventName, handler) {
    if (typeof handler !== 'function') return () => {};
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  off(eventName, handler) {
    this.listeners.get(eventName)?.delete(handler);
  }

  emit(eventName, payload = {}) {
    const record = {
      event: eventName,
      payload,
      at: Date.now()
    };
    this.eventLog.unshift(record);
    if (this.eventLog.length > 50) this.eventLog.pop();

    // Local listeners
    this.listeners.get(eventName)?.forEach((fn) => {
      try {
        fn(payload, record);
      } catch (err) {
        console.warn('[PixelCabinetSDK] listener error:', err);
      }
    });
    this.listeners.get('*')?.forEach((fn) => {
      try {
        fn(eventName, payload, record);
      } catch (err) {
        console.warn('[PixelCabinetSDK] wildcard listener error:', err);
      }
    });

    // Forward to GA4/GTM dataLayer if present
    if (ARCADE_CONFIG.analytics.useDataLayer && Array.isArray(window.dataLayer)) {
      window.dataLayer.push({
        event: `pixel_cabinet_${eventName}`,
        ...payload
      });
    }

    // Forward to external portal SDKs
    this.forwardToPortal(eventName, payload);

    // Forward to parent iframe host
    if (ARCADE_CONFIG.embed.allowPostMessage && window.self !== window.top) {
      try {
        window.parent.postMessage(
          {
            source: 'pixel-cabinet',
            version: this.version,
            event: eventName,
            payload
          },
          '*'
        );
      } catch {
        // Ignore restricted frame messaging errors
      }
    }

    if (ARCADE_CONFIG.analytics.debug) {
      console.log(`[PixelCabinetSDK] ${eventName}`, payload);
    }
  }

  forwardToPortal(eventName, payload) {
    try {
      if (this.portal === 'crazygames' && window.CrazyGames?.SDK?.game) {
        const g = window.CrazyGames.SDK.game;
        if (eventName === 'gameStart' || eventName === 'resume') g.gameplayStart?.();
        if (eventName === 'gameOver' || eventName === 'pause') g.gameplayStop?.();
        if (eventName === 'newHighScore') g.happytime?.();
      } else if (this.portal === 'poki' && window.PokiSDK) {
        if (eventName === 'gameStart' || eventName === 'resume') window.PokiSDK.gameplayStart?.();
        if (eventName === 'gameOver' || eventName === 'pause') window.PokiSDK.gameplayStop?.();
      }
    } catch {
      // Never break gameplay due to third-party portal errors
    }
    void payload;
  }

  handleHostMessage(event) {
    const data = event?.data;
    if (!data || data.source !== 'pixel-cabinet-host' || !this.hostController) return;
    switch (data.command) {
      case 'play':
        if (data.gameId) this.hostController.openCabinet(data.gameId);
        break;
      case 'pause':
        this.hostController.setPaused?.(true);
        break;
      case 'resume':
        this.hostController.setPaused?.(false);
        break;
      case 'close':
        this.hostController.closeCabinet?.();
        break;
      case 'mute':
        this.hostController.setMuted?.(Boolean(data.value));
        break;
      default:
        break;
    }
  }

  // Public helpers
  track(eventName, payload = {}) {
    this.emit(eventName, payload);
  }

  getGames() {
    return [...this.gameCatalog];
  }

  getBestScore(gameId) {
    return storage.getBest(gameId);
  }

  getAllBests() {
    return storage.getAllBests();
  }

  getEventLog() {
    return [...this.eventLog];
  }

  playGame(gameId) {
    this.activeGameId = gameId;
    this.hostController?.openCabinet(gameId);
  }

  async showInterstitial(placement = 'game_over') {
    if (!this.adManager) return { shown: false, provider: 'none' };
    return this.adManager.showInterstitial({ placement, force: true });
  }

  async showRewarded(reason = 'double_score') {
    if (!this.adManager) return { rewarded: false, provider: 'none' };
    return this.adManager.showRewarded({ reason });
  }

  getEmbedUrl(gameId, { crt = true, ads = true } = {}) {
    const base = `${window.location.origin}${window.location.pathname.replace(/\/[^/]*$/, '/')}`;
    const params = new URLSearchParams({ embed: '1', game: gameId });
    if (!crt) params.set('crt', '0');
    if (!ads) params.set('ads', '0');
    return `${base}?${params.toString()}`;
  }

  getEmbedCode(gameId, { width = 720, height = 600, crt = true, ads = true } = {}) {
    const url = this.getEmbedUrl(gameId, { crt, ads });
    return `<iframe src="${url}" width="${width}" height="${height}" style="border:0;border-radius:12px;overflow:hidden;max-width:100%;" allow="autoplay; fullscreen" loading="lazy" title="PIXEL CABINET — ${gameId}"></iframe>`;
  }
}

export const sdk = new PixelCabinetSDKImpl();
window.PixelCabinetSDK = sdk;
