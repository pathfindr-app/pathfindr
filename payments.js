/**
 * Pathfindr & Map of the Heavens — Payments Module
 *
 * Strictly enforces platform store commerce compliance:
 * - Digital goods (Apple Guideline 3.1.1 & Google Play Billing):
 *   - iOS / Android native: RevenueCat IAP ONLY (Apple IAP / Google Play Billing) + Restore Purchases.
 *     Products:
 *       - heavens_full_folio ($12.99 one-time)
 *       - heavens_daily_oracle_monthly ($3.99/mo)
 *       - heavens_daily_oracle_annual ($29.99/yr)
 *       - pathfindr_premium (legacy web game)
 *   - Web: Stripe Checkout
 * - Physical goods (Apple Guideline 3.1.3(e) & Google Play Payments Policy):
 *   - Fine-art prints, framed editions, and heavyweight cotton apparel:
 *     Stripe Checkout / Apple Pay on ALL platforms (web, iOS, Android) — 0% Apple/Google fee.
 *     In-App Purchase is strictly prohibited for physical goods.
 */

const PathfindrPayments = {
  initialized: false,
  products: [],
  Purchases: null, // RevenueCat SDK reference
  activeEntitlements: {
    heavens_full_folio: false,
    heavens_daily_oracle: false,
    premium: false,
  },

  /**
   * Returns true when running inside a native iOS or Android app shell.
   */
  isNativeStorePlatform() {
    if (typeof window !== 'undefined') {
      if (window.Capacitor?.isNativePlatform?.()) return true;
      if (window.location?.protocol === 'capacitor:') return true;
    }
    const platform = PathfindrConfig?.platform || 'web';
    return platform === 'ios' || platform === 'android';
  },

  /**
   * Resolve digital product metadata from PathfindrConfig.catalog.digital.
   */
  getDigitalProductMeta(productKey = 'heavens_full_folio') {
    const catalog = PathfindrConfig?.catalog?.digital || {};
    if (catalog[productKey]) return catalog[productKey];
    if (productKey === 'premium') return catalog.pathfindr_premium || null;
    return null;
  },

  /**
   * Initialize payments based on platform
   */
  async init() {
    if (this.initialized) return;

    const platform = PathfindrConfig.platform;
    console.log('[Payments] Initializing for platform:', platform);

    try {
      if (platform === 'web') {
        await this.initStripe();
        this.initialized = true;
      } else if (platform === 'ios' || platform === 'android') {
        const ok = await this.initRevenueCat();
        if (ok) this.initialized = true;
      } else {
        this.initialized = true;
      }
    } catch (error) {
      console.error('[Payments] Failed to initialize:', error);
    }
  },

  /**
   * Initialize Stripe for web digital & all-platform physical checkout
   */
  async initStripe() {
    // Checkout uses the server-provided URL; no browser Stripe SDK is required.
    console.log('[Payments] Stripe ready for web digital & physical checkout');
  },

  /**
   * Resolve native RevenueCat Purchases plugin from Capacitor bridge (never bare npm import in dist/)
   */
  _resolveNativePurchasesPlugin() {
    if (typeof window === 'undefined') return null;
    return window.Capacitor?.Plugins?.Purchases || window.Purchases || null;
  },

  /**
   * Initialize RevenueCat for native IAP (Apple IAP / Google Play Billing)
   */
  async initRevenueCat() {
    try {
      const Purchases = this._resolveNativePurchasesPlugin();
      if (!Purchases) {
        console.warn('[Payments] Native RevenueCat Purchases plugin not found on Capacitor bridge');
        return false;
      }

      const platform = PathfindrConfig.platform;
      const apiKey = platform === 'ios'
        ? PathfindrConfig.revenuecat.apiKey.ios
        : PathfindrConfig.revenuecat.apiKey.android;

      // Check if API key is configured
      if (!apiKey || apiKey.startsWith('YOUR_')) {
        console.warn('[Payments] RevenueCat API key not configured for platform:', platform);
        return false;
      }

      // Configure RevenueCat BEFORE exposing this.Purchases (prevents calling methods on unconfigured native SDK)
      await Purchases.configure({
        apiKey: apiKey,
      });
      this.Purchases = Purchases;

      // Set user ID if logged in (for cross-platform purchase sync)
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.currentUser?.id) {
        await this.syncUserWithRevenueCat(PathfindrAuth.currentUser.id);
      }

      // Refresh cached entitlements and load offerings
      await this.refreshNativeEntitlements();
      await this.loadProducts();

      console.log('[Payments] RevenueCat initialized successfully');
      return true;
    } catch (error) {
      this.Purchases = null;
      console.error('[Payments] RevenueCat initialization failed:', error);
      return false;
    }
  },

  /**
   * Return the active native RevenueCat appUserID (supports anonymous Guest IAP verification for iOS Leda audio)
   */
  async getRevenueCatAppUserId() {
    if (!this.isNativeStorePlatform()) return null;
    try {
      if (!this.initialized || !this.Purchases) await this.init();
      if (!this.Purchases) return null;
      if (typeof this.Purchases.getAppUserID === 'function') {
        const res = await this.Purchases.getAppUserID();
        const id = typeof res === 'string' ? res : res?.appUserID;
        if (id) return String(id);
      }
      if (typeof this.Purchases.getCustomerInfo === 'function') {
        const res = await this.Purchases.getCustomerInfo();
        const id = res?.customerInfo?.originalAppUserId || res?.originalAppUserId;
        if (id) return String(id);
      }
    } catch (_) {}
    return null;
  },

  /**
   * Bind authenticated Supabase user ID to RevenueCat on native platforms
   */
  async syncUserWithRevenueCat(userId) {
    if (!this.isNativeStorePlatform() || !this.Purchases || !userId) return;
    try {
      const { customerInfo } = await this.Purchases.logIn({ appUserID: String(userId) });
      const ents = this._applyCustomerInfo(customerInfo);
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('pathfindr:entitlement-updated', { detail: { activeEntitlements: ents } }));
      }
    } catch (error) {
      console.warn('[Payments] RevenueCat logIn sync failed:', error);
    }
  },

  /**
   * Clear RevenueCat identity on sign-out or account deletion
   */
  async logOutRevenueCat() {
    this.activeEntitlements = {
      heavens_full_folio: false,
      heavens_daily_oracle: false,
      premium: false,
    };
    if (!this.isNativeStorePlatform() || !this.Purchases) return;
    try {
      await this.Purchases.logOut();
    } catch (_) {
      // Safe no-op if already anonymous in RevenueCat
    }
  },

  /**
   * Resolve canonical Heavens tier from an entitlements map.
   * @param {Object} ents
   * @returns {'daily_oracle' | 'full_folio' | 'free'}
   */
  resolveTier(ents = this.activeEntitlements) {
    if (ents?.heavens_daily_oracle) return 'daily_oracle';
    if (ents?.heavens_full_folio || ents?.premium) return 'full_folio';
    return 'free';
  },

  /**
   * Update local entitlement cache from a RevenueCat CustomerInfo payload
   */
  _applyCustomerInfo(customerInfo) {
    const active = customerInfo?.entitlements?.active || {};
    const ent = PathfindrConfig?.revenuecat?.entitlements || {};
    this.activeEntitlements = {
      heavens_full_folio: !!active[ent.heavens_full_folio || 'heavens_full_folio'],
      heavens_daily_oracle: !!active[ent.heavens_daily_oracle || 'heavens_daily_oracle'],
      premium: !!active[ent.premium || 'premium'],
    };
    return { ...this.activeEntitlements };
  },

  /**
   * Fetch current CustomerInfo from RevenueCat and update cache
   */
  async refreshNativeEntitlements() {
    if (!this.Purchases) return { ...this.activeEntitlements, authoritative: false };
    try {
      const { customerInfo } = await this.Purchases.getCustomerInfo();
      return { ...this._applyCustomerInfo(customerInfo), authoritative: true };
    } catch (error) {
      console.warn('[Payments] Failed to refresh native entitlements:', error);
      return { ...this.activeEntitlements, authoritative: false };
    }
  },

  /**
   * Load available digital products from store (RevenueCat on native, config catalog on web)
   */
  async loadProducts() {
    const platform = PathfindrConfig.platform;

    if (platform === 'web') {
      const catalog = PathfindrConfig?.catalog?.digital || {};
      this.products = [
        {
          id: 'heavens_full_folio',
          title: catalog.heavens_full_folio?.title || 'Map of the Heavens — Early Access Pass',
          description: catalog.heavens_full_folio?.description || 'All 10 themes, sky veils, multiple birth charts & 10% lifetime store savings',
          price: catalog.heavens_full_folio?.priceDisplay || '$3.00',
          billingType: 'one_time',
          priceId: PathfindrConfig.stripe?.heavensPriceIds?.heavens_full_folio || '',
        },
        {
          id: 'heavens_daily_oracle_monthly',
          title: catalog.heavens_daily_oracle_monthly?.title || 'Daily Oracle — Monthly',
          description: catalog.heavens_daily_oracle_monthly?.description || 'Daily personalized AI + Leda walkthrough & 15% off physical goods',
          price: catalog.heavens_daily_oracle_monthly?.priceDisplay || '$3.99/mo',
          billingType: 'subscription',
          priceId: PathfindrConfig.stripe?.heavensPriceIds?.heavens_daily_oracle_monthly || '',
        },
        {
          id: 'heavens_daily_oracle_annual',
          title: catalog.heavens_daily_oracle_annual?.title || 'Daily Oracle — Annual',
          description: catalog.heavens_daily_oracle_annual?.description || 'Annual Daily Oracle subscription & 15% off physical goods',
          price: catalog.heavens_daily_oracle_annual?.priceDisplay || '$29.99/yr',
          billingType: 'subscription',
          priceId: PathfindrConfig.stripe?.heavensPriceIds?.heavens_daily_oracle_annual || '',
        },
        {
          id: 'pathfindr_premium',
          title: 'Pathfindr Premium',
          description: 'Remove ads + unlock Explorer & Visualizer modes',
          price: '$2',
          billingType: 'one_time',
          priceId: PathfindrConfig.stripe.priceId,
        },
      ];
    } else if (this.Purchases) {
      // Load products from RevenueCat offerings (current + named offerings)
      try {
        const offerings = await this.Purchases.getOfferings();
        const seen = new Set();
        const collected = [];

        const addPackages = (pkgs) => {
          if (!Array.isArray(pkgs)) return;
          for (const pkg of pkgs) {
            const productId = pkg?.product?.identifier;
            if (!productId || seen.has(productId)) continue;
            seen.add(productId);
            collected.push({
              id: productId,
              packageId: pkg.identifier,
              title: pkg.product.title,
              description: pkg.product.description,
              price: pkg.product.priceString,
              package: pkg,
            });
          }
        };

        if (offerings.current) {
          addPackages(offerings.current.availablePackages);
        }
        if (offerings.all) {
          Object.values(offerings.all).forEach((offering) => {
            addPackages(offering?.availablePackages);
          });
        }

        this.products = collected;
        console.log('[Payments] RevenueCat products loaded:', this.products.map((p) => p.id));
        if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
          window.dispatchEvent(new CustomEvent('pathfindr:products-loaded', { detail: { products: this.products } }));
        }
      } catch (error) {
        console.error('[Payments] Failed to load RevenueCat products:', error);
      }
    }
  },

  /**
   * Purchase a DIGITAL product strictly obeying Apple Guideline 3.1.1 & Google Play Billing:
   * - Native iOS/Android: ALWAYS routes through RevenueCat IAP (Stripe is blocked for digital goods).
   * - Web: Routes through Stripe Checkout.
   *
   * @param {string} productKey - 'heavens_full_folio' | 'heavens_daily_oracle_monthly' | 'heavens_daily_oracle_annual' | 'pathfindr_premium'
   * @param {Object} options - Optional { priceId, mode, successUrl, cancelUrl } for web Stripe
   * @returns {Promise<{success: boolean, channel?: string, entitlement?: string, error?: string}>}
   */
  async purchaseDigitalProduct(productKey = 'heavens_full_folio', options = {}) {
    if (!this.initialized) {
      await this.init();
    }

    if (this.isNativeStorePlatform()) {
      // Apple Guideline 3.1.1: Digital unlocks on iOS/Android MUST use native IAP via RevenueCat.
      return await this.purchaseRevenueCatProduct(productKey);
    }

    const HEAVENS_WEB_DIGITAL_KEYS = new Set([
      'heavens_full_folio',
      'heavens_daily_oracle_monthly',
      'heavens_daily_oracle_annual',
    ]);
    if (HEAVENS_WEB_DIGITAL_KEYS.has(productKey)) {
      return await this.purchaseHeavensStripe({
        productKey,
        successUrl: options.successUrl,
        cancelUrl: options.cancelUrl,
      });
    }

    const meta = this.getDigitalProductMeta(productKey);
    const priceId = options.priceId ||
      PathfindrConfig?.stripe?.heavensPriceIds?.[productKey] ||
      (productKey === 'pathfindr_premium' ? PathfindrConfig?.stripe?.priceId : '');

    if (!priceId) {
      return {
        success: false,
        channel: 'stripe',
        error: `Web Stripe priceId is not yet configured for ${productKey}.`,
      };
    }

    return await this.purchaseStripe({
      priceId,
      productKey,
      mode: options.mode || (meta?.billingType === 'subscription' ? 'subscription' : 'payment'),
      successUrl: options.successUrl,
      cancelUrl: options.cancelUrl,
    });
  },

  /**
   * Purchase a PHYSICAL product (fine-art print, framed map, or heavyweight cotton shirt).
   * Explicitly compliant with Apple Guideline 3.1.3(e) & Google Play Payments Policy:
   * Physical goods shipped to the customer MUST use Stripe Checkout / Apple Pay on ALL platforms
   * (0% Apple/Google IAP fee; In-App Purchase is prohibited for physical goods).
   *
   * @param {Object} options - { checkoutUrl?: string, checkoutEndpoint?: string, payload?: Object }
   * @returns {Promise<{success: boolean, channel: string, url?: string, error?: string}>}
   */
  async purchasePhysicalProduct(options = {}) {
    try {
      let checkoutUrl = options.checkoutUrl || '';

      if (!checkoutUrl) {
        const endpoint = options.checkoutEndpoint || PathfindrConfig?.stripe?.physicalCheckoutEndpoint;
        if (!endpoint) {
          return { success: false, channel: 'stripe_physical', error: 'Physical checkout endpoint not configured.' };
        }

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(options.payload || {}),
            product_class: 'physical',
            apple_guideline: '3.1.3(e)',
            platform: PathfindrConfig?.platform || 'web',
          }),
        });

        const data = await response.json();
        if (!response.ok || !data?.url) {
          return {
            success: false,
            channel: 'stripe_physical',
            error: data?.error || 'Unable to create physical checkout session.',
          };
        }
        checkoutUrl = data.url;
      }

      // Security: validate HTTPS checkout origin before opening browser/redirect
      let parsed;
      try {
        parsed = new URL(checkoutUrl);
      } catch (_) {
        return { success: false, channel: 'stripe_physical', error: 'Invalid physical checkout URL.' };
      }

      const allowedOrigins = PathfindrConfig?.catalog?.physical?.allowedCheckoutOrigins || [
        'https://checkout.stripe.com',
        'https://www.pathfindr.world',
        'https://pathfindr.world',
      ];
      if (parsed.protocol !== 'https:' || !allowedOrigins.includes(parsed.origin)) {
        return { success: false, channel: 'stripe_physical', error: 'Untrusted physical checkout origin blocked.' };
      }

      if (this.isNativeStorePlatform()) {
        // Open Stripe Checkout (with Apple Pay / Google Pay support) in system browser sheet
        if (window.Capacitor?.Plugins?.Browser) {
          await window.Capacitor.Plugins.Browser.open({
            url: checkoutUrl,
            presentationStyle: 'popover',
          });
        } else {
          window.open(checkoutUrl, '_blank', 'noopener,noreferrer');
        }
      } else {
        window.location.href = checkoutUrl;
      }

      return { success: true, channel: 'stripe_physical', url: checkoutUrl };
    } catch (error) {
      console.error('[Payments] Physical checkout failed:', error);
      return { success: false, channel: 'stripe_physical', error: error.message };
    }
  },

  /**
   * Purchase legacy Pathfindr premium (removes ads + unlocks web game modes)
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async purchasePremium() {
    if (!this.isNativeStorePlatform()) {
      return await this.purchaseStripe();
    } else {
      return await this.purchaseRevenueCatProduct('pathfindr_premium');
    }
  },

  /**
   * Backward-compatible entry point used by existing account buttons.
   */
  async purchaseRemoveAds() {
    return await this.showPurchasePrompt();
  },

  /**
   * Web ONLY: Start authenticated Map of the Heavens digital Stripe Checkout
   * via `/api/heavens-checkout` (Full Folio one-time + Daily Oracle subscriptions).
   */
  async purchaseHeavensStripe(options = {}) {
    if (this.isNativeStorePlatform()) {
      console.error('[Payments] Blocked Stripe digital checkout on native platform (Apple 3.1.1 / Play Billing)');
      return {
        success: false,
        channel: 'stripe',
        error: 'Digital purchases on iOS and Android must use native In-App Purchase.',
      };
    }

    const productKey = String(options.productKey || 'heavens_full_folio').trim();
    try {
      let accessToken = options.accessToken || null;
      if (!accessToken && typeof PathfindrAuth !== 'undefined') {
        if (!PathfindrAuth.initialized && typeof PathfindrAuth.init === 'function') {
          try { await PathfindrAuth.init(); } catch (_) {}
        }
        if (PathfindrAuth.client?.auth?.getSession) {
          const { data } = await PathfindrAuth.client.auth.getSession();
          accessToken = data?.session?.access_token || null;
        }
      }

      if (!accessToken) {
        return {
          success: false,
          channel: 'stripe',
          requiresAuth: true,
          error: 'Please sign in to your Map of the Heavens account before upgrading.',
        };
      }

      const rawEndpoint = options.endpoint || PathfindrConfig?.stripe?.heavensCheckoutEndpoint || '/api/heavens-checkout';
      const isNativeShell = Boolean(
        window.Capacitor?.isNativePlatform?.() || window.location?.protocol === 'capacitor:'
      );
      const endpoint =
        isNativeShell && rawEndpoint.startsWith('/')
          ? `${(PathfindrConfig?.heavensApiOrigin || 'https://www.pathfindr.world').replace(/\/$/, '')}${rawEndpoint}`
          : rawEndpoint;
      const successUrl = options.successUrl || `${window.location.origin}/heavens/?checkout=success&sku=${encodeURIComponent(productKey)}&session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = options.cancelUrl || `${window.location.origin}/heavens/?checkout=cancelled`;

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          productKey,
          successUrl,
          cancelUrl,
        }),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.url) {
        return {
          success: false,
          channel: 'stripe',
          requiresAuth: response.status === 401,
          error: data?.error || 'Unable to start checkout. Please try again.',
        };
      }

      let parsed;
      try {
        parsed = new URL(data.url);
      } catch (_) {
        return { success: false, channel: 'stripe', error: 'Invalid checkout redirect URL.' };
      }
      if (parsed.protocol !== 'https:' || parsed.origin !== 'https://checkout.stripe.com') {
        return { success: false, channel: 'stripe', error: 'Untrusted checkout redirect blocked.' };
      }

      window.location.href = data.url;
      return {
        success: true,
        channel: 'stripe',
        redirected: true,
        pending: true,
        sessionId: data.sessionId || null,
        message: 'Redirecting to Stripe Checkout...',
      };
    } catch (error) {
      console.error('[Payments] Heavens Stripe purchase failed:', error);
      return { success: false, channel: 'stripe', error: error.message || 'Unable to start checkout.' };
    }
  },

  /**
   * Web ONLY: Redirect to Stripe Checkout via Edge Function for digital goods.
   * Refuses to run for digital goods inside native iOS/Android shells (Apple 3.1.1 guard).
   */
  async purchaseStripe(options = {}) {
    if (this.isNativeStorePlatform()) {
      console.error('[Payments] Blocked Stripe digital checkout on native platform (Apple 3.1.1 / Play Billing)');
      return {
        success: false,
        error: 'Digital purchases on iOS and Android must use native In-App Purchase.',
      };
    }

    try {
      console.log('[Payments] Starting Stripe checkout...');

      // Get user email for webhook to identify purchase
      const customerEmail = PathfindrAuth?.currentProfile?.email ||
                           PathfindrAuth?.currentUser?.email;

      const priceId = options.priceId || PathfindrConfig.stripe.priceId;
      const successUrl = options.successUrl || (window.location.origin + window.location.pathname + '?purchase=success');
      const cancelUrl = options.cancelUrl || (window.location.origin + window.location.pathname + '?purchase=cancelled');

      const sbCfg = (typeof PathfindrConfig.getSupabaseConfig === 'function'
        ? PathfindrConfig.getSupabaseConfig()
        : PathfindrConfig.supabase) || PathfindrConfig.supabase;

      // Create checkout session via Edge Function
      const response = await fetch(`${sbCfg.url}/functions/v1/create-checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${sbCfg.anonKey}`,
        },
        body: JSON.stringify({
          priceId: priceId,
          customerEmail: customerEmail,
          successUrl: successUrl,
          cancelUrl: cancelUrl,
          ...(options.productKey ? { productKey: options.productKey } : {}),
          ...(options.mode ? { mode: options.mode } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('[Payments] Checkout session error:', data.error);
        if (typeof alert === 'function') alert('Unable to start checkout. Please try again.');
        return { success: false, error: data.error };
      }

      if (data.url) {
        console.log('[Payments] Redirecting to Stripe checkout...');
        window.location.href = data.url;
        return {
          success: true,
          redirected: true,
          pending: true,
          message: 'Redirecting to Stripe Checkout...',
        };
      } else {
        console.error('[Payments] No checkout URL returned');
        if (typeof alert === 'function') alert('Unable to start checkout. Please try again.');
        return { success: false, error: 'No checkout URL' };
      }
    } catch (error) {
      console.error('[Payments] Stripe purchase failed:', error);
      if (typeof alert === 'function') alert('Payment error: ' + error.message);
      return { success: false, error: error.message };
    }
  },

  /**
   * Native: Purchase a specific digital product via RevenueCat IAP
   * @param {string} productKey - Product key in PathfindrConfig.revenuecat.products
   */
  async purchaseRevenueCatProduct(productKey = 'heavens_full_folio') {
    if (!this.Purchases) {
      console.error('[Payments] RevenueCat not initialized');
      return { success: false, channel: 'revenuecat_iap', error: 'In-App Purchase system not available' };
    }

    try {
      const targetProductId = PathfindrConfig?.revenuecat?.products?.[productKey] || productKey;
      const meta = this.getDigitalProductMeta(productKey);
      const targetEntitlement = meta?.entitlement ||
        PathfindrConfig?.revenuecat?.entitlements?.[productKey] ||
        PathfindrConfig?.revenuecat?.entitlements?.premium ||
        'premium';

      const offerings = await this.Purchases.getOfferings();
      const allPackages = [];
      if (offerings.current?.availablePackages) {
        allPackages.push(...offerings.current.availablePackages);
      }
      if (offerings.all) {
        Object.values(offerings.all).forEach((offering) => {
          if (offering?.availablePackages) allPackages.push(...offering.availablePackages);
        });
      }

      if (allPackages.length === 0) {
        return { success: false, channel: 'revenuecat_iap', error: 'No store products available yet.' };
      }

      // Match by exact store product identifier or RevenueCat package identifier
      const pkg = allPackages.find(
        (p) => p?.product?.identifier === targetProductId || p?.identifier === targetProductId || p?.identifier === productKey
      );

      if (!pkg) {
        return {
          success: false,
          channel: 'revenuecat_iap',
          error: `Product "${targetProductId}" not found in active store offerings.`,
        };
      }

      console.log('[Payments] Purchasing RevenueCat package:', pkg.product.identifier);
      const { customerInfo } = await this.Purchases.purchasePackage({ aPackage: pkg });
      const entitlements = this._applyCustomerInfo(customerInfo);
      const tier = this.resolveTier(entitlements);

      if (entitlements[targetEntitlement] || customerInfo?.entitlements?.active?.[targetEntitlement]) {
        await this.handlePurchaseSuccess({
          customerInfo,
          activeEntitlements: entitlements,
          source: 'revenuecat',
        });
        return {
          success: true,
          channel: 'revenuecat_iap',
          productId: pkg.product.identifier,
          entitlement: targetEntitlement,
          tier,
          activeEntitlements: entitlements,
        };
      }

      return {
        success: false,
        channel: 'revenuecat_iap',
        tier,
        error: 'Purchase completed but entitlement not yet active. Try Restore Purchases.',
      };
    } catch (error) {
      const errCode = String(error?.code ?? '');
      if (
        errCode === '20' ||
        errCode === 'PAYMENT_PENDING' ||
        errCode === 'PAYMENT_PENDING_ERROR'
      ) {
        console.log('[Payments] Purchase is pending StoreKit approval (Ask to Buy / deferred)');
        return {
          success: false,
          pending: true,
          channel: 'revenuecat_iap',
          error: 'Purchase is pending approval.',
        };
      }
      if (
        errCode === '1' ||
        errCode === 'PURCHASE_CANCELLED' ||
        errCode === 'PURCHASE_CANCELLED_ERROR' ||
        error?.userCancelled === true ||
        /user\s*cancel|purchase\s+(?:was\s+)?cancel/i.test(String(error?.message || ''))
      ) {
        console.log('[Payments] Purchase cancelled by user');
        return { success: false, channel: 'revenuecat_iap', error: 'cancelled', cancelled: true };
      }

      console.error('[Payments] RevenueCat purchase failed:', error);
      return { success: false, channel: 'revenuecat_iap', error: error.message };
    }
  },

  /**
   * Backward-compatible alias for legacy callers
   */
  async purchaseRevenueCat() {
    return await this.purchaseRevenueCatProduct('pathfindr_premium');
  },

  /**
   * Check whether a specific entitlement is active across native RevenueCat or web Supabase profile.
   * @param {'heavens_full_folio' | 'heavens_daily_oracle' | 'premium'} entitlementKey
   * @returns {Promise<boolean>}
   */
  async checkEntitlement(entitlementKey = 'heavens_full_folio') {
    if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.isAdmin?.()) {
      return true;
    }

    if (!this.isNativeStorePlatform()) {
      if (typeof PathfindrAuth === 'undefined') return false;
      if (entitlementKey === 'heavens_full_folio') return !!PathfindrAuth.hasHeavensFullFolio?.();
      if (entitlementKey === 'heavens_daily_oracle') return !!PathfindrAuth.hasHeavensDailyOracle?.();
      return !!PathfindrAuth.hasPurchased?.();
    }

    const ents = await this.refreshNativeEntitlements();
    return !!ents[entitlementKey];
  },

  /**
   * Return all active digital entitlements for the current user.
   */
  async getActiveEntitlements() {
    if (!this.isNativeStorePlatform()) {
      return {
        heavens_full_folio: !!(typeof PathfindrAuth !== 'undefined' && PathfindrAuth.hasHeavensFullFolio?.()),
        heavens_daily_oracle: !!(typeof PathfindrAuth !== 'undefined' && PathfindrAuth.hasHeavensDailyOracle?.()),
        premium: !!(typeof PathfindrAuth !== 'undefined' && PathfindrAuth.hasPurchased?.()),
      };
    }
    return await this.refreshNativeEntitlements();
  },

  /**
   * Check if user has any active premium entitlement
   * @returns {Promise<boolean>}
   */
  async checkPremiumStatus() {
    const ents = await this.getActiveEntitlements();
    return !!(ents.premium || ents.heavens_full_folio || ents.heavens_daily_oracle);
  },

  /**
   * Restore previous In-App Purchases (Mandatory for Apple Guideline 3.1.1 & Google Play Billing)
   * Restores all entitlements: heavens_full_folio, heavens_daily_oracle, and premium.
   * @returns {Promise<{success: boolean, tier: 'daily_oracle'|'full_folio'|'free', isPremium: boolean, hasFullFolio: boolean, hasDailyOracle: boolean, activeEntitlements: Object, error?: string}>}
   */
  async restorePurchases() {
    if (!this.isNativeStorePlatform()) {
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.refreshProfile) {
        await PathfindrAuth.refreshProfile();
      }
      const ents = await this.getActiveEntitlements();
      const anyActive = !!(ents.premium || ents.heavens_full_folio || ents.heavens_daily_oracle);
      const tier = ents.heavens_daily_oracle
        ? 'daily_oracle'
        : (ents.heavens_full_folio || anyActive ? 'full_folio' : 'free');
      return {
        success: true,
        tier,
        isPremium: anyActive,
        hasFullFolio: ents.heavens_full_folio,
        hasDailyOracle: ents.heavens_daily_oracle,
        activeEntitlements: ents,
      };
    }

    if (!this.Purchases) {
      await this.initRevenueCat();
    }
    if (!this.Purchases) {
      const ents = { ...this.activeEntitlements };
      return {
        success: false,
        tier: 'free',
        isPremium: false,
        hasFullFolio: false,
        hasDailyOracle: false,
        activeEntitlements: ents,
        error: 'Store billing SDK not available.',
      };
    }

    try {
      console.log('[Payments] Restoring purchases via RevenueCat...');
      const { customerInfo } = await this.Purchases.restorePurchases();
      const ents = this._applyCustomerInfo(customerInfo);
      const anyActive = !!(ents.premium || ents.heavens_full_folio || ents.heavens_daily_oracle);
      const tier = ents.heavens_daily_oracle
        ? 'daily_oracle'
        : (ents.heavens_full_folio || anyActive ? 'full_folio' : 'free');

      if (anyActive) {
        await this.handlePurchaseSuccess({
          customerInfo,
          activeEntitlements: ents,
          source: 'revenuecat',
        });
      }

      console.log('[Payments] Restore complete, tier:', tier, ents);
      return {
        success: true,
        tier,
        isPremium: anyActive,
        hasFullFolio: ents.heavens_full_folio,
        hasDailyOracle: ents.heavens_daily_oracle,
        activeEntitlements: ents,
      };
    } catch (error) {
      console.error('[Payments] Restore failed:', error);
      return {
        success: false,
        tier: 'free',
        isPremium: false,
        hasFullFolio: false,
        hasDailyOracle: false,
        activeEntitlements: { ...this.activeEntitlements },
        error: error.message,
      };
    }
  },

  /**
   * Handle successful purchase
   * - On native RevenueCat IAP: immediately honors live verified RevenueCat CustomerInfo
   *   entitlements (syncing Heavens entitlement state & emitting `pathfindr:entitlement-updated`)
   *   without blocking on a Supabase webhook.
   * - On web Stripe: refreshes server profile to read webhook-updated purchase status.
   */
  async handlePurchaseSuccess(options = {}) {
    const isNativeRC =
      options.source === 'revenuecat' ||
      (this.isNativeStorePlatform() && (options.customerInfo || options.activeEntitlements));

    if (options.customerInfo) {
      this._applyCustomerInfo(options.customerInfo);
    } else if (options.activeEntitlements) {
      this.activeEntitlements = { ...this.activeEntitlements, ...options.activeEntitlements };
    }

    if (isNativeRC) {
      const ents = { ...this.activeEntitlements };
      const tier = this.resolveTier(ents);
      const unlocked = tier !== 'free';

      // Mirror verified native RevenueCat entitlements into local Heavens state & session cache
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(
            'pathfindr_heavens_entitlement_v1',
            JSON.stringify({
              tier,
              hasFullFolio: ents.heavens_full_folio,
              hasDailyOracle: ents.heavens_daily_oracle,
              isPremium: unlocked,
              source: 'revenuecat',
              updatedAt: new Date().toISOString(),
            })
          );
        }
      } catch (_) {
        // Ignore private storage errors
      }

      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.currentProfile && unlocked) {
        if (ents.heavens_full_folio || ents.heavens_daily_oracle) {
          PathfindrAuth.currentProfile.heavens_full_folio = true;
        }
        if (ents.heavens_daily_oracle && !PathfindrAuth.currentProfile.heavens_daily_oracle_expires_at) {
          // Verified live by RevenueCat SDK for the current session
          PathfindrAuth.currentProfile.heavens_daily_oracle_expires_at = new Date(
            Date.now() + 24 * 60 * 60 * 1000
          ).toISOString();
        }
        if (ents.premium || unlocked) {
          PathfindrAuth.currentProfile.has_purchased = true;
        }
      }

      // Broadcast entitlement update so Heavens UI unlocks immediately
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        const eventDetail = {
          tier,
          isPremium: unlocked,
          hasFullFolio: ents.heavens_full_folio,
          hasDailyOracle: ents.heavens_daily_oracle,
          activeEntitlements: ents,
          source: 'revenuecat',
        };
        try {
          if (typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('pathfindr:entitlement-updated', { detail: eventDetail }));
          } else {
            window.dispatchEvent({ type: 'pathfindr:entitlement-updated', detail: eventDetail });
          }
        } catch (_) {
          // Non-DOM test environment
        }
      }

      // Best-effort profile refresh in background (never blocks RevenueCat unlock)
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.refreshProfile && PathfindrAuth.isLoggedIn?.()) {
        PathfindrAuth.refreshProfile().catch(() => {});
      }

      if (unlocked) {
        if (typeof PathfindrAds !== 'undefined' && PathfindrAds.removeAllAds) {
          await PathfindrAds.removeAllAds();
        }
        if (typeof updateProUserStatus === 'function') {
          updateProUserStatus();
        }
        if (typeof window !== 'undefined' && typeof window.refreshPremiumUI === 'function') {
          await window.refreshPremiumUI();
        }
        console.log('[Payments] Native RevenueCat entitlement active — unlocked tier:', tier);
      }
      return { unlocked, tier, activeEntitlements: ents };
    }

    // Web Stripe path: refresh profile from server to get webhook-updated purchase status
    // NOTE: has_purchased is ONLY set by server webhooks for security
    if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.refreshProfile) {
      console.log('[Payments] Refreshing profile to get purchase status...');
      await PathfindrAuth.refreshProfile();

      // Give webhook a moment to process if not yet done
      if (!PathfindrAuth.hasPurchased()) {
        console.log('[Payments] Waiting for webhook to process...');
        await new Promise(resolve => setTimeout(resolve, 2000));
        await PathfindrAuth.refreshProfile();
      }
    }

    // Remove ads if now premium
    if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.hasPurchased && PathfindrAuth.hasPurchased()) {
      const ents = await this.getActiveEntitlements();
      const tier = this.resolveTier(ents);
      if (typeof PathfindrAds !== 'undefined' && PathfindrAds.removeAllAds) {
        await PathfindrAds.removeAllAds();
      }

      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        try {
          if (typeof CustomEvent === 'function') {
            window.dispatchEvent(new CustomEvent('pathfindr:entitlement-updated', {
              detail: {
                tier,
                isPremium: true,
                hasFullFolio: ents.heavens_full_folio,
                hasDailyOracle: ents.heavens_daily_oracle,
                activeEntitlements: ents,
                source: 'stripe',
              },
            }));
          }
        } catch (_) {
          // Ignore non-DOM env
        }
      }

      // Update Pro user status in UI
      if (typeof updateProUserStatus === 'function') {
        updateProUserStatus();
      }
      if (typeof window.refreshPremiumUI === 'function') {
        await window.refreshPremiumUI();
      }

      console.log('[Payments] Purchase verified - premium unlocked');
      return { unlocked: true, tier, activeEntitlements: ents };
    } else {
      console.log('[Payments] Purchase pending verification - refresh page if not unlocked');
      return { unlocked: false, tier: 'free', activeEntitlements: { ...this.activeEntitlements } };
    }
  },

  /**
   * Check URL params for Stripe redirect result
   * Call this on page load, AFTER auth is initialized
   */
  async checkStripeRedirect() {
    if (this.isNativeStorePlatform()) return;
    const params = new URLSearchParams(window.location.search);
    const purchaseResult = params.get('purchase');

    if (purchaseResult === 'success') {
      // Clear the URL param
      window.history.replaceState({}, '', window.location.pathname);

      console.log('[Payments] Processing successful purchase redirect...');

      // Wait a moment for auth to initialize
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Check if user is logged in
      const isLoggedIn = typeof PathfindrAuth !== 'undefined' && PathfindrAuth.isLoggedIn();

      if (isLoggedIn) {
        // User is logged in - normal flow
        await this.handlePurchaseSuccess();

        // Force refresh user profile from database to get webhook-updated status
        if (PathfindrAuth.refreshProfile) {
          await PathfindrAuth.refreshProfile();
        }

        return 'success';
      } else {
        // User is NOT logged in - store pending purchase and prompt sign up
        localStorage.setItem('pathfindr_pending_purchase', 'true');
        console.log('[Payments] User not logged in - stored pending purchase, prompting sign up');

        // Show sign up prompt after a brief delay
        setTimeout(() => {
          this.showSignUpPromptAfterPurchase();
        }, 500);

        return 'pending_signup';
      }
    } else if (purchaseResult === 'cancelled') {
      window.history.replaceState({}, '', window.location.pathname);
      return 'cancelled';
    }

    return null;
  },

  /**
   * Show sign up prompt after anonymous purchase
   */
  showSignUpPromptAfterPurchase() {
    // Create a custom modal prompting sign up
    const existingModal = document.getElementById('purchase-signup-modal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'purchase-signup-modal';
    modal.innerHTML = `
      <div class="purchase-signup-backdrop"></div>
      <div class="purchase-signup-card">
        <div class="purchase-signup-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
            <polyline points="22 4 12 14.01 9 11.01"/>
          </svg>
        </div>
        <h2>Payment Successful!</h2>
        <p>Sign up to activate your Pro access and sync across devices.</p>
        <button id="purchase-signup-btn" class="purchase-signup-cta">
          <span>Create Account</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
        </button>
        <button id="purchase-signin-btn" class="purchase-signup-secondary">Already have an account? Sign in</button>
      </div>
    `;

    // Add styles
    const styles = document.createElement('style');
    styles.id = 'purchase-signup-styles';
    styles.textContent = `
      #purchase-signup-modal {
        position: fixed;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10001;
        animation: fadeIn 0.3s ease;
      }
      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      .purchase-signup-backdrop {
        position: absolute;
        inset: 0;
        background: rgba(13, 10, 20, 0.9);
        backdrop-filter: blur(8px);
      }
      .purchase-signup-card {
        position: relative;
        background: linear-gradient(165deg, rgba(25, 20, 40, 0.98) 0%, rgba(15, 12, 28, 0.99) 100%);
        border: 1px solid rgba(65, 217, 217, 0.2);
        border-radius: 20px;
        padding: 2.5rem 2rem;
        max-width: 360px;
        width: 90%;
        text-align: center;
        box-shadow: 0 25px 80px rgba(0, 0, 0, 0.6), 0 0 60px rgba(65, 217, 217, 0.1);
      }
      .purchase-signup-icon {
        width: 64px;
        height: 64px;
        margin: 0 auto 1.25rem;
        background: linear-gradient(135deg, rgba(57, 255, 20, 0.2), rgba(65, 217, 217, 0.2));
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 2px solid rgba(57, 255, 20, 0.4);
      }
      .purchase-signup-icon svg {
        width: 32px;
        height: 32px;
        color: #39ff14;
      }
      .purchase-signup-card h2 {
        font-size: 1.5rem;
        font-weight: 700;
        color: #fef8f4;
        margin: 0 0 0.75rem;
      }
      .purchase-signup-card p {
        font-size: 0.95rem;
        color: rgba(254, 248, 244, 0.6);
        margin: 0 0 1.5rem;
        line-height: 1.5;
      }
      .purchase-signup-cta {
        width: 100%;
        padding: 0.875rem 1.5rem;
        background: linear-gradient(135deg, #41d9d9, #00b8d4);
        border: none;
        border-radius: 12px;
        font-size: 1rem;
        font-weight: 600;
        color: #0d0a14;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        transition: all 0.2s ease;
        margin-bottom: 0.75rem;
      }
      .purchase-signup-cta:hover {
        transform: translateY(-2px);
        box-shadow: 0 8px 25px rgba(65, 217, 217, 0.4);
      }
      .purchase-signup-cta svg {
        width: 18px;
        height: 18px;
      }
      .purchase-signup-secondary {
        width: 100%;
        padding: 0.75rem 1rem;
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 10px;
        font-size: 0.85rem;
        color: rgba(254, 248, 244, 0.5);
        cursor: pointer;
        transition: all 0.2s ease;
      }
      .purchase-signup-secondary:hover {
        background: rgba(255, 255, 255, 0.05);
        color: rgba(254, 248, 244, 0.8);
      }
    `;
    document.head.appendChild(styles);
    document.body.appendChild(modal);

    // Button handlers
    document.getElementById('purchase-signup-btn').addEventListener('click', () => {
      modal.remove();
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.showAuthModal) {
        PathfindrAuth.showAuthModal('signup');
      }
    });

    document.getElementById('purchase-signin-btn').addEventListener('click', () => {
      modal.remove();
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.showAuthModal) {
        PathfindrAuth.showAuthModal('login');
      }
    });
  },

  /**
   * Check and handle pending purchase after user signs in/up
   * Call this from auth.js after successful authentication
   */
  async handlePendingPurchase() {
    const hasPending = localStorage.getItem('pathfindr_pending_purchase');
    if (!hasPending) return false;

    console.log('[Payments] Found pending purchase, processing...');

    // Clear the pending flag
    localStorage.removeItem('pathfindr_pending_purchase');

    // Refresh profile to get the webhook-linked purchase status
    if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.refreshProfile) {
      await PathfindrAuth.refreshProfile();
    }

    // Check if purchase was linked by webhook
    const isPremium = await this.checkPremiumStatus();
    if (isPremium) {
      await this.handlePurchaseSuccess();
      return true;
    }

    // If not yet linked, it might still be processing
    // The webhook trigger will link it when user signs up with same email
    console.log('[Payments] Purchase pending webhook processing');
    return false;
  },

  /**
   * Show purchase UI
   * Call this when user taps a premium feature or "Remove Ads" button
   */
  async showPurchasePrompt() {
    // Check if already premium
    const isPremium = await this.checkPremiumStatus();
    if (isPremium) {
      console.log('[Payments] User already has premium');
      return { success: true, alreadyPremium: true };
    }

    // Check if user is logged in - require auth first
    const isLoggedIn = typeof PathfindrAuth !== 'undefined' && PathfindrAuth.isLoggedIn();
    if (!isLoggedIn) {
      console.log('[Payments] User not logged in, showing auth first');
      // Store intent to purchase after auth
      localStorage.setItem('pathfindr_purchase_after_auth', 'true');
      // Show auth modal
      this.showAuthRequiredForPurchase();
      return { success: false, requiresAuth: true };
    }

    // Trigger purchase flow
    return await this.purchasePremium();
  },

  /**
   * Show auth modal with message about needing account for purchase
   */
  showAuthRequiredForPurchase() {
    // Create a custom modal explaining they need to sign in
    const existingModal = document.getElementById('auth-for-purchase-modal');
    if (existingModal) existingModal.remove();

    const modal = document.createElement('div');
    modal.id = 'auth-for-purchase-modal';
    modal.innerHTML = `
      <div class="auth-purchase-backdrop"></div>
      <div class="auth-purchase-card">
        <button class="auth-purchase-close" id="auth-purchase-close">&times;</button>
        <div class="auth-purchase-icon">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
          </svg>
        </div>
        <h2>Create Account to Go Pro</h2>
        <p>Sign up to purchase Pro and sync your progress across devices.</p>
        <div class="auth-purchase-benefits">
          <div class="auth-benefit"><span class="benefit-check">✓</span> Remove all ads forever</div>
          <div class="auth-benefit"><span class="benefit-check">✓</span> Unlock Explorer & Visualizer modes</div>
          <div class="auth-benefit"><span class="benefit-check">✓</span> Sync progress across devices</div>
        </div>
        <button id="auth-purchase-signup-btn" class="auth-purchase-cta">
          <span>Create Account</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
        </button>
        <button id="auth-purchase-signin-btn" class="auth-purchase-secondary">Already have an account? Sign in</button>
      </div>
    `;

    // Add styles
    if (!document.getElementById('auth-purchase-styles')) {
      const styles = document.createElement('style');
      styles.id = 'auth-purchase-styles';
      styles.textContent = `
        #auth-for-purchase-modal {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 10001;
          animation: authPurchaseFadeIn 0.3s ease;
        }
        @keyframes authPurchaseFadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .auth-purchase-backdrop {
          position: absolute;
          inset: 0;
          background: rgba(13, 10, 20, 0.9);
          backdrop-filter: blur(8px);
        }
        .auth-purchase-card {
          position: relative;
          background: linear-gradient(165deg, rgba(25, 20, 40, 0.98) 0%, rgba(15, 12, 28, 0.99) 100%);
          border: 1px solid rgba(65, 217, 217, 0.2);
          border-radius: 20px;
          padding: 2rem 1.75rem;
          max-width: 360px;
          width: 90%;
          text-align: center;
          box-shadow: 0 25px 80px rgba(0, 0, 0, 0.6), 0 0 60px rgba(65, 217, 217, 0.1);
        }
        .auth-purchase-close {
          position: absolute;
          top: 12px;
          right: 12px;
          width: 32px;
          height: 32px;
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          color: rgba(255, 255, 255, 0.5);
          font-size: 20px;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all 0.2s ease;
        }
        .auth-purchase-close:hover {
          background: rgba(255, 255, 255, 0.1);
          color: #fff;
        }
        .auth-purchase-icon {
          width: 56px;
          height: 56px;
          margin: 0 auto 1rem;
          background: linear-gradient(135deg, rgba(65,217,217,0.2), rgba(255,107,157,0.2));
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 2px solid rgba(65,217,217,0.3);
        }
        .auth-purchase-icon svg {
          width: 26px;
          height: 26px;
          color: #41d9d9;
          filter: drop-shadow(0 0 6px rgba(65,217,217,0.6));
        }
        .auth-purchase-card h2 {
          font-size: 1.35rem;
          font-weight: 700;
          color: #fef8f4;
          margin: 0 0 0.5rem;
        }
        .auth-purchase-card p {
          font-size: 0.9rem;
          color: rgba(254, 248, 244, 0.6);
          margin: 0 0 1.25rem;
          line-height: 1.4;
        }
        .auth-purchase-benefits {
          text-align: left;
          margin-bottom: 1.25rem;
          padding: 0.75rem 1rem;
          background: rgba(65, 217, 217, 0.05);
          border-radius: 10px;
          border: 1px solid rgba(65, 217, 217, 0.1);
        }
        .auth-benefit {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.85rem;
          color: rgba(254, 248, 244, 0.8);
          padding: 0.35rem 0;
        }
        .benefit-check {
          color: #41d9d9;
          font-weight: bold;
        }
        .auth-purchase-cta {
          width: 100%;
          padding: 0.8rem 1.25rem;
          background: linear-gradient(135deg, #41d9d9, #00b8d4);
          border: none;
          border-radius: 12px;
          font-size: 0.95rem;
          font-weight: 600;
          color: #0d0a14;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          transition: all 0.2s ease;
          margin-bottom: 0.6rem;
        }
        .auth-purchase-cta:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 25px rgba(65, 217, 217, 0.4);
        }
        .auth-purchase-cta svg {
          width: 16px;
          height: 16px;
        }
        .auth-purchase-secondary {
          width: 100%;
          padding: 0.65rem 1rem;
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 10px;
          font-size: 0.8rem;
          color: rgba(254, 248, 244, 0.5);
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .auth-purchase-secondary:hover {
          background: rgba(255, 255, 255, 0.05);
          color: rgba(254, 248, 244, 0.8);
        }
      `;
      document.head.appendChild(styles);
    }
    document.body.appendChild(modal);

    // Close button
    document.getElementById('auth-purchase-close').addEventListener('click', () => {
      localStorage.removeItem('pathfindr_purchase_after_auth');
      modal.remove();
    });

    // Backdrop click to close
    modal.querySelector('.auth-purchase-backdrop').addEventListener('click', () => {
      localStorage.removeItem('pathfindr_purchase_after_auth');
      modal.remove();
    });

    // Sign up button
    document.getElementById('auth-purchase-signup-btn').addEventListener('click', () => {
      modal.remove();
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.showAuthModal) {
        PathfindrAuth.showAuthModal('signup');
      }
    });

    // Sign in button
    document.getElementById('auth-purchase-signin-btn').addEventListener('click', () => {
      modal.remove();
      if (typeof PathfindrAuth !== 'undefined' && PathfindrAuth.showAuthModal) {
        PathfindrAuth.showAuthModal('login');
      }
    });
  },

  /**
   * Check if user wanted to purchase after auth and proceed
   * Call this from auth.js after successful authentication
   */
  async proceedWithPurchaseAfterAuth() {
    const wantsPurchase = localStorage.getItem('pathfindr_purchase_after_auth');
    if (!wantsPurchase) return false;

    console.log('[Payments] User authenticated, showing Stripe confirmation...');
    localStorage.removeItem('pathfindr_purchase_after_auth');

    // Small delay to let auth UI close
    await new Promise(resolve => setTimeout(resolve, 500));

    // Show confirmation dialog before proceeding to Stripe
    const shouldProceed = await this.showStripeConfirmationDialog();
    if (shouldProceed) {
      await this.purchasePremium();
    }
    return true;
  },

  /**
   * Show a confirmation dialog before redirecting to Stripe
   */
  showStripeConfirmationDialog() {
    if (this.isNativeStorePlatform()) {
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      // Create modal overlay
      const overlay = document.createElement('div');
      overlay.className = 'overlay stripe-confirm-overlay';
      overlay.innerHTML = `
        <div class="overlay-content stripe-confirm-modal">
          <div class="stripe-confirm-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <h2>Account Created!</h2>
          <p class="stripe-confirm-subtitle">Continue to Stripe to complete your Pro purchase</p>
          <div class="stripe-confirm-details">
            <div class="stripe-confirm-item">
              <span class="stripe-confirm-label">Pathfindr Pro</span>
              <span class="stripe-confirm-price">$2.00</span>
            </div>
            <div class="stripe-confirm-features">
              <div>Ad-free experience</div>
              <div>Explorer & Visualizer modes</div>
              <div>Search any location in Classic mode</div>
              <div>One-time payment</div>
            </div>
          </div>
          <div class="stripe-confirm-buttons">
            <button class="btn btn-primary btn-glow stripe-confirm-continue">
              <span>Continue to Payment</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:18px;height:18px;margin-left:8px;">
                <path d="M5 12h14M12 5l7 7-7 7"/>
              </svg>
            </button>
            <button class="btn btn-secondary stripe-confirm-cancel">Maybe Later</button>
          </div>
        </div>
      `;

      document.body.appendChild(overlay);

      // Handle button clicks
      overlay.querySelector('.stripe-confirm-continue').addEventListener('click', () => {
        overlay.remove();
        resolve(true);
      });

      overlay.querySelector('.stripe-confirm-cancel').addEventListener('click', () => {
        overlay.remove();
        resolve(false);
      });
    });
  },
};

// Check for Stripe redirect on load
document.addEventListener('DOMContentLoaded', async () => {
  const result = await PathfindrPayments.checkStripeRedirect();
  if (result === 'success') {
    // Show success message for logged-in users
    setTimeout(() => {
      if (typeof showToast === 'function') {
        showToast('Thank you! You are now Pro.');
      } else {
        alert('Thank you for your purchase! You are now Pro.');
      }
    }, 500);
  }
  // 'pending_signup' result is handled by showSignUpPromptAfterPurchase()
});

// Expose globally on window for scripts/modules accessing window.PathfindrPayments
if (typeof window !== 'undefined') {
  window.PathfindrPayments = PathfindrPayments;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PathfindrPayments;
}
