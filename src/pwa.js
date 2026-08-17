/**
 * Adnazo - PWA Integration Module
 * Handles: Install prompt, Service Worker registration, Push notifications, Splash screen, Online/Offline detection
 */

class PWAManager {
    constructor() {
        this.deferredPrompt = null;
        this.swRegistration = null;
        this.isInstalled = false;
        this.isOnline = navigator.onLine;
        this.pushSubscription = null;
        this.vapidPublicKey = "BEl62iUYgU8iR5v0lKc7lVl_1yZQx7Yz9X0f8g4h3i2j1k0l9m8n7o6p5q4r3s2t1u0v9w8x7y6z";

        // Initialize
        this.init();
    }

    async init() {
        this.detectInstallation();
        this.listenForInstallPrompt();
        this.listenForAppInstalled();
        this.listenForOnlineStatus();
        // Service Worker disabled to prevent stale cache serving old files.
        // this.registerServiceWorker();
        this.showSplashScreen();
    }

    // ===== Splash Screen =====
    showSplashScreen() {
        // Only show splash on first load or when coming from external
        if (sessionStorage.getItem("splashShown")) return;

        const splash = document.createElement("div");
        splash.id = "pwa-splash";
        splash.innerHTML = `
            <div class="splash-content">
                <div class="splash-logo">
                    <svg viewBox="0 0 100 100" width="80" height="80">
                        <rect x="5" y="5" width="90" height="90" rx="20" fill="#635BFF"/>
                        <text x="50" y="65" text-anchor="middle" fill="white" font-size="45" font-weight="bold" font-family="Arial">AM</text>
                    </svg>
                </div>
                <h1 class="splash-title">Adnazo</h1>
                <p class="splash-subtitle">Digital Adnazoplace</p>
                <div class="splash-loader">
                    <div class="splash-loader-bar"></div>
                </div>
            </div>
        `;

        // Splash styles
        const style = document.createElement("style");
        style.textContent = `
            #pwa-splash {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                bottom: 0;
                background: linear-gradient(135deg, #635BFF 0%, #5148E5 100%);
                display: flex;
                align-items: center;
                justify-content: center;
                z-index: 999999;
                animation: splashFadeIn 0.3s ease-out;
            }
            #pwa-splash.fade-out {
                animation: splashFadeOut 0.5s ease-in forwards;
            }
            .splash-content {
                text-align: center;
                padding: 2rem;
            }
            .splash-logo {
                margin-bottom: 1.5rem;
                animation: splashPulse 1.5s ease-in-out infinite;
            }
            .splash-title {
                color: white;
                font-size: 2rem;
                font-weight: 700;
                margin: 0 0 0.5rem 0;
                font-family: system-ui, -apple-system, sans-serif;
            }
            .splash-subtitle {
                color: rgba(255,255,255,0.8);
                font-size: 1rem;
                margin: 0 0 2rem 0;
                font-family: system-ui, -apple-system, sans-serif;
            }
            .splash-loader {
                width: 200px;
                height: 4px;
                background: rgba(255,255,255,0.2);
                border-radius: 4px;
                overflow: hidden;
                margin: 0 auto;
            }
            .splash-loader-bar {
                height: 100%;
                width: 0;
                background: white;
                border-radius: 4px;
                animation: splashLoad 1.5s ease-in-out;
            }
            @keyframes splashFadeIn {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes splashFadeOut {
                from { opacity: 1; }
                to { opacity: 0; }
            }
            @keyframes splashPulse {
                0%, 100% { transform: scale(1); }
                50% { transform: scale(1.05); }
            }
            @keyframes splashLoad {
                0% { width: 0; }
                50% { width: 70%; }
                100% { width: 100%; }
            }
        `;

        document.head.appendChild(style);
        document.body.appendChild(splash);

        // Remove splash after animation
        setTimeout(() => {
            splash.classList.add("fade-out");
            setTimeout(() => {
                splash.remove();
                style.remove();
                sessionStorage.setItem("splashShown", "true");
            }, 500);
        }, 2000);
    }

    // ===== Detect Installation =====
    detectInstallation() {
        if (window.matchMedia("(display-mode: standalone)").matches ||
            window.navigator.standalone === true) {
            this.isInstalled = true;
            document.body.classList.add("pwa-installed");
        }
    }

    // ===== Listen for Install Prompt =====
    listenForInstallPrompt() {
        window.addEventListener("beforeinstallprompt", (e) => {
            e.preventDefault();
            this.deferredPrompt = e;
            this.showInstallButton();
        });
    }

    listenForAppInstalled() {
        window.addEventListener("appinstalled", () => {
            this.isInstalled = true;
            this.deferredPrompt = null;
            document.body.classList.add("pwa-installed");
            this.hideInstallButton();
            // Track install event
            if (typeof gtag !== "undefined") {
                gtag("event", "install", { event_category: "PWA" });
            }
        });
    }

    // ===== Online/Offline Detection =====
    listenForOnlineStatus() {
        window.addEventListener("online", () => {
            this.isOnline = true;
            document.body.classList.remove("pwa-offline");
            this.showToast("Back online!", "success");
        });

        window.addEventListener("offline", () => {
            this.isOnline = false;
            document.body.classList.add("pwa-offline");
            this.showToast("You are offline. Some features may be unavailable.", "warning");
        });
    }

    // ===== Service Worker Registration =====
    // DISABLED: Service worker registration commented out to prevent stale cache
    // serving old files (e.g. old /api/stats relative URL). Uncomment to re-enable PWA.
    async registerServiceWorker() {
        // if (!("serviceWorker" in navigator)) return;

        // try {
        //     this.swRegistration = await navigator.serviceWorker.register("/service-worker.js", {
        //         scope: "/"
        //     });

        //     console.log("Service Worker registered:", this.swRegistration.scope);

        //     // Check for updates
        //     this.swRegistration.addEventListener("updatefound", () => {
        //         const newWorker = this.swRegistration.installing;
        //         newWorker.addEventListener("statechange", () => {
        //             if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
        //                 this.showUpdateNotification();
        //             }
        //         });
        //     });

        //     // Register periodic sync if available
        //     if ("periodicSync" in navigator.serviceWorker) {
        //         try {
        //             await navigator.serviceWorker.ready.then((reg) => {
        //                 return reg.periodicSync.register("update-content", {
        //                     minInterval: 24 * 60 * 60 * 1000 // 24 hours
        //                 });
        //             });
        //         } catch (e) {
        //             console.log("Periodic sync not supported");
        //         }
        //     }

        //     // Initialize push notifications
        //     this.initPushNotifications();

        // } catch (err) {
        //     console.error("Service Worker registration failed:", err);
        // }
    }

    // ===== Push Notifications =====
    async initPushNotifications() {
        if (!("Notification" in window)) return;
        if (!("PushManager" in window)) return;

        const permission = await this.requestNotificationPermission();
        if (permission !== "granted") return;

        try {
            const registration = await navigator.serviceWorker.ready;
            let subscription = await registration.pushManager.getSubscription();

            if (!subscription) {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: this.urlBase64ToUint8Array(this.vapidPublicKey)
                });
            }

            this.pushSubscription = subscription;
            this.sendPushSubscriptionToServer(subscription);

        } catch (err) {
            console.error("Push notification setup failed:", err);
        }
    }

    async requestNotificationPermission() {
        if (Notification.permission === "granted") return "granted";
        if (Notification.permission === "denied") return "denied";

        const result = await Notification.requestPermission();
        return result;
    }

    async sendPushSubscriptionToServer(subscription) {
        try {
            const response = await fetch("/api/push/subscribe", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    subscription: subscription,
                    deviceInfo: this.getDeviceInfo()
                })
            });
            const data = await response.json();
            console.log("Push subscription saved:", data);
        } catch (err) {
            console.error("Failed to send push subscription:", err);
        }
    }

    getDeviceInfo() {
        return {
            userAgent: navigator.userAgent,
            platform: navigator.platform,
            language: navigator.language,
            screenSize: `${window.screen.width}x${window.screen.height}`,
            isMobile: /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent),
            isTablet: /iPad|Android(?!.*Mobile)/i.test(navigator.userAgent),
            isStandalone: this.isInstalled
        };
    }

    urlBase64ToUint8Array(base64String) {
        const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + padding)
            .replace(/\-/g, "+")
            .replace(/_/g, "/");

        const rawData = window.atob(base64);
        const outputArray = new Uint8Array(rawData.length);

        for (let i = 0; i < rawData.length; ++i) {
            outputArray[i] = rawData.charCodeAt(i);
        }
        return outputArray;
    }

    // ===== Install Button =====
    showInstallButton() {
        const existingBtn = document.getElementById("installAppBtn");
        if (existingBtn) return;

        const btn = document.createElement("button");
        btn.id = "installAppBtn";
        btn.className = "pwa-install-button";
        btn.innerHTML = `Install Adnazo App`;
        btn.addEventListener("click", () => this.installApp());
        document.body.appendChild(btn);

        // Add install button styles
        this.addInstallButtonStyles();
    }

    hideInstallButton() {
        const btn = document.getElementById("installAppBtn");
        if (btn) btn.remove();
    }

    addInstallButtonStyles() {
        if (document.getElementById("pwa-install-styles")) return;

        const style = document.createElement("style");
        style.id = "pwa-install-styles";
        style.textContent = `
            .pwa-install-button {
                position: fixed;
                bottom: 80px;
                right: 16px;
                z-index: 9999;
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 12px 20px;
                background: #635BFF;
                color: white;
                border: none;
                border-radius: 50px;
                font-size: 14px;
                font-weight: 600;
                cursor: pointer;
                box-shadow: 0 4px 12px rgba(13,110,253,0.4);
                transition: all 0.3s ease;
                animation: installBtnSlideUp 0.5s ease-out;
            }
            .pwa-install-button:hover {
                transform: translateY(-2px);
                box-shadow: 0 6px 16px rgba(13,110,253,0.5);
                background: #5148E5;
            }
            .pwa-install-button:active {
                transform: translateY(0);
            }
            @keyframes installBtnSlideUp {
                from {
                    opacity: 0;
                    transform: translateY(20px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                }
            }
            @media (max-width: 600px) {
                .pwa-install-button {
                    bottom: 70px;
                    right: 10px;
                    padding: 10px 16px;
                    font-size: 13px;
                }
                .pwa-install-button span {
                    display: none;
                }
            }
            .pwa-installed .pwa-install-button {
                display: none;
            }
        `;
        document.head.appendChild(style);
    }

    async installApp() {
        if (!this.deferredPrompt) return;

        this.deferredPrompt.prompt();
        const result = await this.deferredPrompt.userChoice;

        if (result.outcome === "accepted") {
            console.log("User accepted install prompt");
            this.trackInstallEvent();
        } else {
            console.log("User dismissed install prompt");
        }

        this.deferredPrompt = null;
    }

    trackInstallEvent() {
        // Track install event for analytics
        try {
            if (navigator.sendBeacon) {
                navigator.sendBeacon("/api/pwa/track-install", JSON.stringify({
                    installedAt: new Date().toISOString(),
                    deviceInfo: this.getDeviceInfo()
                }));
            }
        } catch (e) {
            console.log("Install tracking failed:", e);
        }
    }

    // ===== Update Notification =====
    showUpdateNotification() {
        const notification = document.createElement("div");
        notification.className = "pwa-update-notification";
        notification.innerHTML = `
            <div class="update-content">
                <span class="update-icon">🔄</span>
                <span class="update-text">New update available!</span>
                <button class="update-btn" onclick="location.reload()">Refresh</button>
                <button class="update-close" onclick="this.parentElement.parentElement.remove()">✕</button>
            </div>
        `;

        const style = document.createElement("style");
        style.textContent = `
            .pwa-update-notification {
                position: fixed;
                top: 0;
                left: 0;
                right: 0;
                z-index: 99999;
                background: #635BFF;
                color: white;
                padding: 12px 16px;
                animation: slideDown 0.3s ease-out;
            }
            .update-content {
                display: flex;
                align-items: center;
                gap: 10px;
                max-width: 600px;
                margin: 0 auto;
            }
            .update-icon { font-size: 1.2rem; }
            .update-text { flex: 1; font-size: 0.9rem; }
            .update-btn {
                background: var(--bg-card, #fff);
                color: var(--accent-primary, #635BFF);
                border: none;
                padding: 6px 16px;
                border-radius: 6px;
                font-weight: 600;
                cursor: pointer;
                font-size: 0.85rem;
            }
            .update-close {
                background: transparent;
                color: rgba(255,255,255,0.8);
                border: none;
                font-size: 1.1rem;
                cursor: pointer;
                padding: 4px;
            }
            @keyframes slideDown {
                from { transform: translateY(-100%); }
                to { transform: translateY(0); }
            }
        `;

        document.head.appendChild(style);
        document.body.insertBefore(notification, document.body.firstChild);
    }

    // ===== Toast Notifications =====
    showToast(message, type = "info") {
        const toast = document.createElement("div");
        toast.className = `pwa-toast pwa-toast-${type}`;
        toast.textContent = message;

        const style = document.createElement("style");
        style.textContent = `
            .pwa-toast {
                position: fixed;
                bottom: 140px;
                left: 50%;
                transform: translateX(-50%);
                padding: 12px 24px;
                border-radius: 8px;
                color: white;
                font-size: 0.9rem;
                font-weight: 500;
                z-index: 99998;
                animation: toastIn 0.3s ease-out;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                max-width: 90%;
            }
            .pwa-toast-success { background: #16A34A; }
            .pwa-toast-warning { background: var(--warning, #F59E0B); color: var(--text-primary, #333); }
            .pwa-toast-info { background: #635BFF; }
            .pwa-toast-error { background: #DC2626; }
            @keyframes toastIn {
                from { opacity: 0; transform: translateX(-50%) translateY(20px); }
                to { opacity: 1; transform: translateX(-50%) translateY(0); }
            }
            @keyframes toastOut {
                from { opacity: 1; }
                to { opacity: 0; transform: translateX(-50%) translateY(-20px); }
            }
        `;

        document.head.appendChild(style);
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = "toastOut 0.3s ease-in forwards";
            setTimeout(() => {
                toast.remove();
                style.remove();
            }, 300);
        }, 3000);
    }

    // ===== Public API Methods =====
    isAppInstalled() {
        return this.isInstalled;
    }

    isUserOnline() {
        return this.isOnline;
    }

    getPushSubscription() {
        return this.pushSubscription;
    }

    async checkForUpdates() {
        if (this.swRegistration) {
            await this.swRegistration.update();
        }
    }

    async clearCache() {
        if (navigator.serviceWorker.controller) {
            navigator.serviceWorker.controller.postMessage({ type: "CLEAR_CACHE" });
        }
    }
}

// Initialize PWA Manager
const pwaManager = new PWAManager();

// Export for use in other modules
if (typeof module !== "undefined" && module.exports) {
    module.exports = { PWAManager, pwaManager };
}