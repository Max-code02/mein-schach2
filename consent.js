// consent.js - DSGVO & TDDDG Cookie Consent Manager & Legal Banner (Strict CSP compliant)

(function () {
    'use strict';

    const CONSENT_KEY = 'schach_cookie_consent_v1';
    const CONSENT_VERSION = '2026-12';
    const GA_MEASUREMENT_ID = 'G-184X8Q73WV';

    function getDefaultConsent() {
        return {
            version: CONSENT_VERSION,
            necessary: true,
            preferences: false,
            analytics: false,
            agbAccepted: false,
            decided: false,
            timestamp: null
        };
    }

    function readConsent() {
        try {
            const raw = localStorage.getItem(CONSENT_KEY);
            if (!raw) {
                const legacyAgb = localStorage.getItem('agbAkzeptiert') === 'true';
                if (legacyAgb) {
                    return {
                        version: CONSENT_VERSION,
                        necessary: true,
                        preferences: true,
                        analytics: false,
                        agbAccepted: true,
                        decided: false,
                        timestamp: null
                    };
                }
                return getDefaultConsent();
            }
            const parsed = JSON.parse(raw);
            return {
                version: parsed.version || CONSENT_VERSION,
                necessary: true,
                preferences: Boolean(parsed.preferences),
                analytics: Boolean(parsed.analytics),
                agbAccepted: Boolean(parsed.agbAccepted),
                decided: Boolean(parsed.decided),
                timestamp: parsed.timestamp || null
            };
        } catch (e) {
            return getDefaultConsent();
        }
    }

    const pendingAnalyticsQueue = [];
    let pageMetricsTracked = false;
    let standaloneAnalyticsLoaded = false;

    function getDeviceTypeLabel() {
        return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '') || window.innerWidth <= 768
            ? 'mobile'
            : 'desktop';
    }

    function flushAnalyticsQueue() {
        if (typeof window.__schachLogAnalyticsEvent !== 'function') return;
        const current = readConsent();
        if (!current.decided || !current.analytics) {
            pendingAnalyticsQueue.length = 0;
            return;
        }
        while (pendingAnalyticsQueue.length > 0) {
            const item = pendingAnalyticsQueue.shift();
            try {
                window.__schachLogAnalyticsEvent(item.name, item.params);
            } catch (e) {}
        }
    }
    window.__flushAnalyticsQueue = flushAnalyticsQueue;

    function trackChessEvent(eventName, params) {
        if (!eventName || typeof eventName !== 'string') return;
        const current = readConsent();
        if (!current.decided || !current.analytics) return;

        const cleanParams = Object.assign({
            page_path: window.location.pathname || '/',
            device_type: getDeviceTypeLabel()
        }, params || {});

        if (typeof window.__schachLogAnalyticsEvent === 'function') {
            try {
                window.__schachLogAnalyticsEvent(eventName, cleanParams);
            } catch (e) {}
            return;
        }
        if (pendingAnalyticsQueue.length < 50) {
            pendingAnalyticsQueue.push({ name: eventName, params: cleanParams });
        }
    }
    window.trackChessEvent = trackChessEvent;

    function trackInitialPageAndPerformance() {
        if (pageMetricsTracked) return;
        pageMetricsTracked = true;

        trackChessEvent('page_view', {
            page_title: document.title || 'Schach Live',
            page_location: window.location.href
        });

        const sendPerf = () => {
            try {
                const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
                if (nav) {
                    const domLoadedMs = Math.max(0, Math.round(nav.domContentLoadedEventEnd));
                    const pageLoadMs = Math.max(0, Math.round(nav.loadEventEnd || nav.domComplete || nav.domContentLoadedEventEnd));
                    const ttfbMs = Math.max(0, Math.round(nav.responseStart));
                    trackChessEvent('page_performance', {
                        dom_content_loaded_ms: domLoadedMs,
                        page_load_ms: pageLoadMs,
                        ttfb_ms: ttfbMs
                    });
                }
            } catch (e) {}
        };

        if (document.readyState === 'complete') {
            setTimeout(sendPerf, 50);
        } else {
            window.addEventListener('load', () => setTimeout(sendPerf, 50), { once: true });
        }
    }

    function activateFirebaseAnalytics() {
        try {
            window['ga-disable-' + GA_MEASUREMENT_ID] = false;
        } catch (e) {}

        if (typeof window.enableFirebaseAnalyticsIfConsented === 'function') {
            window.enableFirebaseAnalyticsIfConsented();
        } else if (!standaloneAnalyticsLoaded && !document.querySelector('script[src*="script2.js"]')) {
            standaloneAnalyticsLoaded = true;
            const mod = document.createElement('script');
            mod.type = 'module';
            mod.src = '/analytics.js';
            document.head.appendChild(mod);
        }

        trackInitialPageAndPerformance();
        flushAnalyticsQueue();
    }

    function deactivateFirebaseAnalytics() {
        pendingAnalyticsQueue.length = 0;
        try {
            window['ga-disable-' + GA_MEASUREMENT_ID] = true;
        } catch (e) {}
        if (typeof window.disableFirebaseAnalyticsIfPresent === 'function') {
            window.disableFirebaseAnalyticsIfPresent();
        }
    }

    function applyConsentEffects(consent) {
        if (consent.decided && consent.analytics) {
            activateFirebaseAnalytics();
        } else {
            deactivateFirebaseAnalytics();
        }

        if (consent.agbAccepted) {
            try {
                localStorage.setItem('agbAkzeptiert', 'true');
            } catch (e) {}
            const legacyAgbPopup = document.getElementById('agb-popup');
            if (legacyAgbPopup) legacyAgbPopup.style.display = 'none';
        }
    }

    function writeConsent(nextConsent) {
        const payload = {
            version: CONSENT_VERSION,
            necessary: true,
            preferences: Boolean(nextConsent.preferences),
            analytics: Boolean(nextConsent.analytics),
            agbAccepted: true,
            decided: true,
            timestamp: new Date().toISOString()
        };
        try {
            localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
            localStorage.setItem('agbAkzeptiert', 'true');
        } catch (e) {}
        applyConsentEffects(payload);
        if (payload.analytics) {
            trackChessEvent('consent_updated', {
                preferences_enabled: payload.preferences,
                analytics_enabled: true
            });
        }
        hideBanner();
        hideSettingsModal();
        try {
            window.dispatchEvent(new CustomEvent('schach:consent-updated', { detail: payload }));
        } catch (e) {}
        return payload;
    }

    function injectStyles() {
        if (document.getElementById('schach-consent-styles')) return;
        const style = document.createElement('style');
        style.id = 'schach-consent-styles';
        style.textContent = [
            '#cookie-consent-banner {',
            '  position: fixed; left: 16px; right: 16px; bottom: 16px; z-index: 999980;',
            '  max-width: 980px; margin: 0 auto;',
            '  background: rgba(18, 21, 32, 0.96); color: #eef2f7;',
            '  border: 1px solid rgba(255, 255, 255, 0.14); border-radius: 14px;',
            '  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.55);',
            '  backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);',
            '  padding: 16px 20px; display: none; gap: 16px; align-items: center; justify-content: space-between;',
            '  flex-wrap: wrap; font-family: "Segoe UI", Roboto, system-ui, sans-serif; box-sizing: border-box;',
            '}',
            'body.mobile-device #cookie-consent-banner { bottom: 72px; left: 10px; right: 10px; padding: 14px; }',
            '.cookie-banner-copy { flex: 1 1 360px; min-width: 240px; }',
            '.cookie-banner-title { font-size: 0.98rem; font-weight: 700; color: #ffffff; margin: 0 0 4px 0; }',
            '.cookie-banner-text { font-size: 0.84rem; line-height: 1.48; color: #cbd5e1; margin: 0; }',
            '.cookie-banner-links { margin-top: 6px; display: flex; gap: 12px; flex-wrap: wrap; font-size: 0.78rem; }',
            '.cookie-banner-links a { color: #60a5fa; text-decoration: none; font-weight: 600; }',
            '.cookie-banner-links a:hover { text-decoration: underline; }',
            '.cookie-banner-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }',
            '.cookie-btn { border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.08); color: #f8fafc; padding: 9px 14px; border-radius: 8px; font-size: 0.84rem; font-weight: 600; cursor: pointer; white-space: nowrap; transition: background 0.15s ease, transform 0.15s ease; }',
            '.cookie-btn:hover { background: rgba(255,255,255,0.15); }',
            '.cookie-btn:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }',
            '.cookie-btn-primary { background: #16a34a; border-color: #22c55e; color: #ffffff; }',
            '.cookie-btn-primary:hover { background: #15803d; }',
            '.cookie-btn-secondary { background: rgba(59, 130, 246, 0.16); border-color: rgba(96, 165, 250, 0.45); color: #e0f2fe; }',
            '.cookie-btn-secondary:hover { background: rgba(59, 130, 246, 0.28); }',
            '#cookie-settings-modal { position: fixed; inset: 0; z-index: 999990; display: none; align-items: center; justify-content: center; padding: 16px; background: rgba(0, 0, 0, 0.76); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }',
            '.cookie-modal-card { width: 100%; max-width: 540px; max-height: 88vh; overflow-y: auto; background: #161925; color: #f1f5f9; border: 1px solid rgba(255,255,255,0.16); border-radius: 14px; padding: 22px; box-shadow: 0 24px 60px rgba(0,0,0,0.7); font-family: "Segoe UI", Roboto, system-ui, sans-serif; text-align: left; }',
            '.cookie-modal-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 12px; margin-bottom: 14px; }',
            '.cookie-modal-header h2 { margin: 0; font-size: 1.15rem; color: #ffffff; }',
            '.cookie-modal-close { background: none; border: 1px solid rgba(255,255,255,0.14); color: #cbd5e1; border-radius: 8px; width: 34px; height: 34px; font-size: 1.2rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }',
            '.cookie-category { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.1); border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; }',
            '.cookie-category-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }',
            '.cookie-category-title { font-weight: 700; font-size: 0.92rem; color: #ffffff; }',
            '.cookie-category-desc { font-size: 0.8rem; color: #94a3b8; margin-top: 6px; line-height: 1.45; }',
            '.cookie-always-on { font-size: 0.76rem; color: #4ade80; font-weight: 700; white-space: nowrap; }',
            '.cookie-switch { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 0.82rem; color: #e2e8f0; }',
            '.cookie-switch input { width: 18px; height: 18px; accent-color: #22c55e; cursor: pointer; }',
            '.cookie-modal-footer { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; margin-top: 16px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.1); }'
        ].join('\n');
        document.head.appendChild(style);
    }

    function ensureBannerAndModal() {
        injectStyles();

        if (!document.getElementById('cookie-consent-banner')) {
            const banner = document.createElement('section');
            banner.id = 'cookie-consent-banner';
            banner.setAttribute('role', 'region');
            banner.setAttribute('aria-label', 'Cookie- und Datenschutzeinstellungen');
            banner.innerHTML = [
                '<div class="cookie-banner-copy">',
                '  <h2 class="cookie-banner-title">Datenschutz &amp; Cookie-Einstellungen</h2>',
                '  <p class="cookie-banner-text">',
                '    Wir nutzen technisch notwendigen Speicher (LocalStorage &amp; Session-Tokens) für Spielfortschritt, Sicherheit und Login.',
                '    Optionale Komfort-Speicherungen und <strong>Firebase Analytics</strong> werden nur mit deiner Einwilligung aktiviert (§ 25 TDDDG, Art. 6 DSGVO).',
                '    Mit deiner Auswahl bestätigst du auch unsere Nutzungsbedingungen.',
                '  </p>',
                '  <div class="cookie-banner-links">',
                '    <a href="/datenschutz.html" target="_blank" rel="noopener noreferrer">Datenschutzerklärung</a>',
                '    <a href="/AGB.html" target="_blank" rel="noopener noreferrer">AGB</a>',
                '    <a href="/impressum.html" target="_blank" rel="noopener noreferrer">Impressum</a>',
                '  </div>',
                '</div>',
                '<div class="cookie-banner-actions">',
                '  <button type="button" class="cookie-btn" id="cc-btn-necessary">Nur notwendige</button>',
                '  <button type="button" class="cookie-btn cookie-btn-secondary" id="cc-btn-settings">Einstellungen</button>',
                '  <button type="button" class="cookie-btn cookie-btn-primary" id="cc-btn-accept-all">Alle akzeptieren</button>',
                '</div>'
            ].join('');
            document.body.appendChild(banner);
        }

        if (!document.getElementById('cookie-settings-modal')) {
            const modal = document.createElement('div');
            modal.id = 'cookie-settings-modal';
            modal.setAttribute('role', 'dialog');
            modal.setAttribute('aria-modal', 'true');
            modal.setAttribute('aria-labelledby', 'cc-modal-title');
            modal.innerHTML = [
                '<div class="cookie-modal-card">',
                '  <div class="cookie-modal-header">',
                '    <h2 id="cc-modal-title">Cookie- &amp; Datenschutzeinstellungen</h2>',
                '    <button type="button" class="cookie-modal-close" id="cc-modal-close" aria-label="Schließen">&times;</button>',
                '  </div>',
                '  <p style="font-size:0.84rem; color:#cbd5e1; margin:0 0 14px 0; line-height:1.5;">',
                '    Verwalte hier deine Einwilligungen nach § 25 TDDDG und Art. 7 DSGVO. Du kannst deine Auswahl jederzeit im Footer über „Cookie-Einstellungen“ ändern oder widerrufen.',
                '  </p>',
                '  <div class="cookie-category">',
                '    <div class="cookie-category-top">',
                '      <span class="cookie-category-title">Technisch erforderlich</span>',
                '      <span class="cookie-always-on">Immer aktiv</span>',
                '    </div>',
                '    <div class="cookie-category-desc">Notwendig für Spielsitzung, Login-Status, CSRF-/Missbrauchsschutz, Chat-Verbindung und die Speicherung deiner Einwilligung.</div>',
                '  </div>',
                '  <div class="cookie-category">',
                '    <div class="cookie-category-top">',
                '      <label class="cookie-category-title" for="cc-toggle-preferences">Komfort &amp; Personalisierung</label>',
                '      <label class="cookie-switch"><input type="checkbox" id="cc-toggle-preferences"> Aktivieren</label>',
                '    </div>',
                '    <div class="cookie-category-desc">Speichert lokal im Browser dein bevorzugtes Brett-Design, Figuren-Set, Sound-Pack, PC/Handy-Ansicht und gespeicherte Partien.</div>',
                '  </div>',
                '  <div class="cookie-category">',
                '    <div class="cookie-category-top">',
                '      <label class="cookie-category-title" for="cc-toggle-analytics">Statistik &amp; Analyse (Firebase Analytics)</label>',
                '      <label class="cookie-switch"><input type="checkbox" id="cc-toggle-analytics"> Aktivieren</label>',
                '    </div>',
                '    <div class="cookie-category-desc">Hilft uns mittels pseudonymisierter Nutzungsstatistiken (Google Firebase Analytics), Ladezeiten und Spielfunktionen zu verbessern.</div>',
                '  </div>',
                '  <div class="cookie-banner-links" style="margin-top:8px;">',
                '    <a href="/datenschutz.html" target="_blank" rel="noopener noreferrer">Datenschutzerklärung lesen</a>',
                '    <a href="/AGB.html" target="_blank" rel="noopener noreferrer">AGB lesen</a>',
                '    <a href="/impressum.html" target="_blank" rel="noopener noreferrer">Impressum</a>',
                '  </div>',
                '  <div class="cookie-modal-footer">',
                '    <button type="button" class="cookie-btn" id="cc-modal-necessary">Nur notwendige</button>',
                '    <button type="button" class="cookie-btn cookie-btn-secondary" id="cc-modal-save">Auswahl speichern</button>',
                '    <button type="button" class="cookie-btn cookie-btn-primary" id="cc-modal-accept-all">Alle akzeptieren</button>',
                '  </div>',
                '</div>'
            ].join('');
            document.body.appendChild(modal);
        }

        bindControls();
    }

    function showBanner() {
        ensureBannerAndModal();
        const banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.style.display = 'flex';
    }

    function hideBanner() {
        const banner = document.getElementById('cookie-consent-banner');
        if (banner) banner.style.display = 'none';
    }

    function openSettingsModal() {
        ensureBannerAndModal();
        const current = readConsent();
        const prefCb = document.getElementById('cc-toggle-preferences');
        const anaCb = document.getElementById('cc-toggle-analytics');
        if (prefCb) prefCb.checked = current.decided ? current.preferences : true;
        if (anaCb) anaCb.checked = current.decided ? current.analytics : false;
        const modal = document.getElementById('cookie-settings-modal');
        if (modal) modal.style.display = 'flex';
    }

    function hideSettingsModal() {
        const modal = document.getElementById('cookie-settings-modal');
        if (modal) modal.style.display = 'none';
    }

    function bindControls() {
        const bindOnce = (id, fn) => {
            const el = document.getElementById(id);
            if (el && !el.dataset.ccBound) {
                el.dataset.ccBound = 'true';
                el.addEventListener('click', fn);
            }
        };

        bindOnce('cc-btn-necessary', () => {
            writeConsent({ preferences: false, analytics: false });
        });
        bindOnce('cc-btn-settings', openSettingsModal);
        bindOnce('cc-btn-accept-all', () => {
            writeConsent({ preferences: true, analytics: true });
        });

        bindOnce('cc-modal-close', hideSettingsModal);
        bindOnce('cc-modal-necessary', () => {
            writeConsent({ preferences: false, analytics: false });
        });
        bindOnce('cc-modal-save', () => {
            const pref = Boolean(document.getElementById('cc-toggle-preferences')?.checked);
            const ana = Boolean(document.getElementById('cc-toggle-analytics')?.checked);
            writeConsent({ preferences: pref, analytics: ana });
        });
        bindOnce('cc-modal-accept-all', () => {
            writeConsent({ preferences: true, analytics: true });
        });

        const modal = document.getElementById('cookie-settings-modal');
        if (modal && !modal.dataset.ccBackdropBound) {
            modal.dataset.ccBackdropBound = 'true';
            modal.addEventListener('click', (e) => {
                if (e.target === modal) hideSettingsModal();
            });
        }
    }

    document.addEventListener('click', (e) => {
        const trigger = e.target.closest('[data-open-cookie-settings], [data-action="openCookieSettings"]');
        if (trigger) {
            e.preventDefault();
            openSettingsModal();
        }
    });

    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') hideSettingsModal();
    });

    const api = {
        getConsent: readConsent,
        hasAnalyticsConsent: function () {
            const c = readConsent();
            return Boolean(c.decided && c.analytics);
        },
        hasPreferencesConsent: function () {
            const c = readConsent();
            return !c.decided || Boolean(c.preferences);
        },
        openSettings: openSettingsModal,
        trackEvent: trackChessEvent,
        acceptAll: function () {
            return writeConsent({ preferences: true, analytics: true });
        },
        acceptNecessaryOnly: function () {
            return writeConsent({ preferences: false, analytics: false });
        }
    };
    window.SchachConsent = api;

    window.acceptAGB = function () {
        api.acceptAll();
        if (typeof window.resetGame === 'function') {
            try { window.resetGame(); } catch (e) {}
        }
    };

    function onReady() {
        ensureBannerAndModal();
        const current = readConsent();
        applyConsentEffects(current);
        if (!current.decided) {
            showBanner();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onReady);
    } else {
        onReady();
    }
})();
