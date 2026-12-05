// analytics.js - Standalone Firebase Analytics initializer for secondary pages (loaded only after explicit user consent)

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAnalytics, isSupported, logEvent, setAnalyticsCollectionEnabled } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-analytics.js";

const defaultFirebaseConfig = {
    apiKey: "AIzaSyA3KVyicVW1wqLjhNmJf3g9hJUAaovhDv0",
    authDomain: "schachlive.firebaseapp.com",
    projectId: "schachlive",
    storageBucket: "schachlive.firebasestorage.app",
    messagingSenderId: "729285821168",
    appId: "1:729285821168:web:6d3fc2d942c8b8d101b835",
    measurementId: "G-184X8Q73WV"
};

let analyticsInstance = null;

async function initStandaloneAnalytics() {
    const consented = window.SchachConsent && typeof window.SchachConsent.hasAnalyticsConsent === 'function'
        ? window.SchachConsent.hasAnalyticsConsent()
        : false;
    if (!consented) return;

    try {
        window['ga-disable-G-184X8Q73WV'] = false;
        if (!(await isSupported())) return;

        let config = defaultFirebaseConfig;
        try {
            const res = await fetch('/firebase-applet-config.json');
            if (res.ok) {
                const loaded = await res.json();
                if (loaded && loaded.apiKey) config = { ...defaultFirebaseConfig, ...loaded };
            }
        } catch (e) {}

        const app = getApps().length ? getApps()[0] : initializeApp(config);
        analyticsInstance = getAnalytics(app);
        setAnalyticsCollectionEnabled(analyticsInstance, true);
        window.fbAnalytics = analyticsInstance;

        window.__schachLogAnalyticsEvent = function (eventName, params) {
            if (!analyticsInstance) return;
            try {
                logEvent(analyticsInstance, eventName, params || {});
            } catch (e) {}
        };

        window.disableFirebaseAnalyticsIfPresent = function () {
            try {
                window['ga-disable-G-184X8Q73WV'] = true;
                if (analyticsInstance) setAnalyticsCollectionEnabled(analyticsInstance, false);
            } catch (e) {}
        };

        window.enableFirebaseAnalyticsIfConsented = async function () {
            if (!analyticsInstance) {
                await initStandaloneAnalytics();
                return;
            }
            try {
                window['ga-disable-G-184X8Q73WV'] = false;
                setAnalyticsCollectionEnabled(analyticsInstance, true);
                if (typeof window.__flushAnalyticsQueue === 'function') {
                    window.__flushAnalyticsQueue();
                }
            } catch (e) {}
        };

        if (typeof window.__flushAnalyticsQueue === 'function') {
            window.__flushAnalyticsQueue();
        }
    } catch (e) {}
}

initStandaloneAnalytics();
