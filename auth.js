/**
 * Pathfindr Authentication Module
 *
 * Handles user authentication and profile management via Supabase.
 * Provides: signup, login, logout, session persistence, profile data
 */

// =============================================================================
// LOCAL DEV MODE
// =============================================================================
// Set to true to bypass OAuth and simulate being logged in.
// Database operations still work normally - only auth is mocked.
// IMPORTANT: Set to false before committing/deploying!

const DEV_MODE = {
  enabled: false,  // SET TO FALSE BEFORE DEPLOYING!

  // Mock user - simulates being logged in as this user
  // Using a generated UUID for local testing. To use your real user ID:
  // Go to Supabase Dashboard → Authentication → Users → Copy your UUID
  mockUser: {
    id: 'e9b29cef-50c6-4134-afaa-d7c203a1b4ca',
    email: 'pathfindr.game@gmail.com',
    user_metadata: {
      full_name: 'Dev Admin',
      avatar_url: null,
    }
  },

  // Mock profile - simulates user profile data
  mockProfile: {
    id: 'e9b29cef-50c6-4134-afaa-d7c203a1b4ca',
    callsign: 'DevAdmin',
    has_purchased: true,  // Set to true to test premium features
    games_played: 100,
    total_score: 50000,
    best_efficiency: 98.5,
  }
};

const PathfindrAuth = {
  client: null,
  currentUser: null,
  currentProfile: null,
  initialized: false,
  listeners: [],
  needsCallsign: false,
  supabaseUrl: null,
  surface: null,

  isHeavensSurface() {
    if (typeof PathfindrConfig !== 'undefined' && typeof PathfindrConfig.getAppSurface === 'function') {
      return PathfindrConfig.getAppSurface() === 'heavens';
    }
    if (typeof window !== 'undefined') {
      if (window.__PATHFINDR_APP_SURFACE__ === 'heavens') return true;
      if (typeof document !== 'undefined') {
        const meta = document.querySelector?.('meta[name="pathfindr-app-surface"]');
        if (meta?.getAttribute('content') === 'heavens') return true;
        if (document.getElementById?.('heavens-account-drawer')) return true;
      }
      if (/^\/heavens(\/|$)/i.test(String(window.location?.pathname || ''))) return true;
    }
    return false;
  },

  _getSupabaseConfig() {
    const isHeavens = this.isHeavensSurface();
    this.surface = isHeavens ? 'heavens' : 'game';
    if (typeof PathfindrConfig !== 'undefined') {
      if (typeof PathfindrConfig.getSupabaseConfig === 'function') {
        return PathfindrConfig.getSupabaseConfig(this.surface);
      }
      if (isHeavens) {
        const hs = PathfindrConfig.heavensSupabase;
        if (hs?.url && hs?.anonKey) return hs;
        return { url: '', anonKey: '', isolatedMissing: true };
      }
      if (PathfindrConfig.supabase) return PathfindrConfig.supabase;
    }
    return { url: '', anonKey: '', isolatedMissing: isHeavens };
  },

  _getRedirectUrl() {
    const isNativeMobile = typeof window !== 'undefined' &&
      Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const isCapacitorWebView = typeof window !== 'undefined' &&
      (String(window.location?.origin || '').includes('capacitor://') ||
       window.location?.protocol === 'capacitor:');
    const shouldOpenExternal = isNativeMobile || isCapacitorWebView;
    const isHeavens = this.isHeavensSurface();

    if (shouldOpenExternal) {
      return isHeavens
        ? 'https://www.pathfindr.world/auth-callback?app=heavens&native=1'
        : 'https://www.pathfindr.world/auth-callback?native=1';
    }
    return (window.location.origin || '') + (window.location.pathname || '/');
  },

  _notifyListeners(event, payload) {
    this.listeners.forEach((cb) => {
      try {
        cb(event, payload);
      } catch (_) {
        // Ignore listener errors
      }
    });
  },

  setAuthModalInteractivity(isOpen) {
    const authModal = document.getElementById('auth-modal');
    const mapContainer = document.getElementById('map-container');

    if (authModal) {
      authModal.classList.toggle('hidden', !isOpen);
    }

    document.body.classList.toggle('auth-modal-open', !!isOpen);
    if (mapContainer) {
      mapContainer.classList.toggle('auth-modal-open', !!isOpen);
    }
  },

  /**
   * Initialize Supabase client and restore session
   */
  async init() {
    if (this.initialized) return;

    try {
      // Use global supabase from CDN
      // Supabase v2 CDN exposes createClient directly on window.supabase
      if (!window.supabase) {
        console.error('[Auth] Supabase library not loaded. Check CDN script.');
        return;
      }

      const createClient = window.supabase.createClient;
      if (!createClient) {
        console.error('[Auth] createClient not found on window.supabase');
        return;
      }

      const sbConfig = this._getSupabaseConfig();
      if (!sbConfig || !sbConfig.url || !sbConfig.anonKey || sbConfig.isolatedMissing) {
        console.error('[Auth] Isolated Supabase configuration missing for surface:', this.surface);
        return;
      }

      const clientOptions = this.surface === 'heavens'
        ? {
            auth: {
              flowType: 'pkce',
              detectSessionInUrl: true,
              persistSession: true,
              autoRefreshToken: true,
            },
          }
        : undefined;

      this.supabaseUrl = sbConfig.url;
      this.client = clientOptions
        ? createClient(sbConfig.url, sbConfig.anonKey, clientOptions)
        : createClient(sbConfig.url, sbConfig.anonKey);

      // DEV MODE: Skip OAuth, use mock user
      if (DEV_MODE.enabled) {
        console.log('[Auth] 🔧 DEV MODE ENABLED - Using mock user');
        this.currentUser = DEV_MODE.mockUser;
        this.currentProfile = DEV_MODE.mockProfile;
        window.pathfindrUser = DEV_MODE.mockProfile;
        this.initialized = true;

        // Still notify listeners so UI updates
        this.listeners.forEach(cb => cb('SIGNED_IN', { user: DEV_MODE.mockUser }));
        return;
      }

      // Listen for auth state changes
      this.client.auth.onAuthStateChange((event, session) => {
        console.log('[Auth] State changed:', event);

        if (session?.user) {
          this.currentUser = session.user;
          try { window.PathfindrTelemetry?.identifyUser?.(session.user); } catch {}
          this.loadProfile(session.user.id);
        } else {
          this.currentUser = null;
          this.currentProfile = null;
          window.pathfindrUser = null;
          if (event === 'SIGNED_OUT') {
            this._clearCachedHeavensEntitlement('signed_out');
          }
        }

        // Notify listeners
        this.listeners.forEach(cb => cb(event, session));
      });

      // Check for existing session
      const { data: { session } } = await this.client.auth.getSession();
      if (session?.user) {
        this.currentUser = session.user;
        try { window.PathfindrTelemetry?.identifyUser?.(session.user); } catch {}
        await this.loadProfile(session.user.id);
      }

      // Set up deep link handler for mobile OAuth callback
      this.setupDeepLinkHandler();

      this.initialized = true;
      console.log('[Auth] Initialized');
    } catch (error) {
      console.error('[Auth] Failed to initialize:', error);
    }
  },

  /**
   * Set up deep link handler for mobile OAuth callback
   * Strictly validates pathfindr://auth URLs (blocks host-prefix spoofing like pathfindr://auth.evil.com)
   * Supports both PKCE (?code=) and implicit (#access_token=&refresh_token=) flows.
   */
  setupDeepLinkHandler() {
    // Only set up on native mobile
    if (!window.Capacitor?.isNativePlatform()) {
      return;
    }

    const App = window.Capacitor?.Plugins?.App;
    if (!App) {
      console.log('[Auth] App plugin not available for deep links');
      return;
    }

    App.addListener('appUrlOpen', async (event) => {
      const rawUrl = typeof event?.url === 'string' ? event.url : '';
      if (!rawUrl) return;

      let parsed;
      try {
        parsed = new URL(rawUrl);
      } catch (_) {
        console.warn('[Auth] Malformed deep link ignored');
        return;
      }

      // Strict scheme + host match (prevents pathfindr://auth.evil.com spoofing)
      if (parsed.protocol !== 'pathfindr:' || parsed.hostname !== 'auth') {
        console.log('[Auth] Non-auth deep link ignored:', parsed.protocol + '//' + parsed.hostname);
        return;
      }

      try {
        const deepError = parsed.searchParams.get('error');
        if (deepError) {
          const errDesc = parsed.searchParams.get('error_description') || deepError;
          console.error('[Auth] OAuth error in deep link:', errDesc);
          this._notifyListeners('AUTH_ERROR', { error: errDesc });
          await window.Capacitor?.Plugins?.Browser?.close?.().catch?.(() => {});
          return;
        }

        // 1) Preferred PKCE flow: pathfindr://auth?code=...
        const pkceCode = parsed.searchParams.get('code');
        if (pkceCode) {
          const { error } = await this.client.auth.exchangeCodeForSession(pkceCode);
          if (error) {
            console.error('[Auth] Failed to exchange OAuth code from deep link:', error);
            this._notifyListeners('AUTH_ERROR', { error: error.message });
            await window.Capacitor?.Plugins?.Browser?.close?.().catch?.(() => {});
            return;
          }
          console.log('[Auth] PKCE session established from deep link');
          await window.Capacitor?.Plugins?.Browser?.close?.().catch?.(() => {});
          return;
        }

        // 2) Implicit hash flow: pathfindr://auth#access_token=...&refresh_token=...
        const hashFragment = parsed.hash ? parsed.hash.replace(/^#/, '') : '';
        if (!hashFragment) {
          console.log('[Auth] No OAuth payload in deep link');
          return;
        }

        const params = new URLSearchParams(hashFragment);
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');

        if (!accessToken || !refreshToken) {
          console.warn('[Auth] Incomplete OAuth tokens in deep link');
          return;
        }

        const { error } = await this.client.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) {
          console.error('[Auth] Failed to set session from deep link:', error);
          return;
        }

        console.log('[Auth] Session set successfully from deep link');
        await window.Capacitor?.Plugins?.Browser?.close?.().catch?.(() => {});
      } catch (error) {
        console.error('[Auth] Error processing deep link:', error);
      }
    });

    console.log('[Auth] Deep link handler set up');
  },

  /**
   * Sign up a new user
   * @param {string} email
   * @param {string} password
   * @param {string} username - Display name for leaderboards
   * @returns {Object} - { success, error, user }
   */
  async signUp(email, password, username) {
    if (!this.client) {
      return { success: false, error: 'Auth not initialized' };
    }

    try {
      // Check if username is taken
      const { data: existingUser } = await this.client
        .from('users')
        .select('username')
        .eq('username', username)
        .single();

      if (existingUser) {
        return { success: false, error: 'Username already taken' };
      }

      // Create auth user
      const isHeavens = this.isHeavensSurface();
      const { data, error } = await this.client.auth.signUp({
        email,
        password,
        options: {
          data: {
            username,
            display_name: username,
          },
          emailRedirectTo: this._getRedirectUrl(),
        },
      });

      if (error) {
        return { success: false, error: error.message };
      }

      // Create or update user profile only when a session is active (auto-trigger also provisions on Heavens)
      if (data?.user && (data?.session || !isHeavens)) {
        const { data: existingProfile } = await this.client
          .from('users')
          .select('id')
          .eq('id', data.user.id)
          .single();

        if (existingProfile?.id) {
          const { error: updateErr } = await this.client
            .from('users')
            .update({
              username: username,
              ...(isHeavens ? { display_name: username } : {}),
            })
            .eq('id', data.user.id);
          if (updateErr) {
            console.error('[Auth] Failed to update signup profile:', updateErr);
          }
        } else {
          const { error: profileError } = await this.client
            .from('users')
            .insert({
              id: data.user.id,
              email: email,
              username: username,
              ...(isHeavens ? { display_name: username, auth_provider: 'email' } : {}),
              has_purchased: false,
              created_at: new Date().toISOString(),
            });

          if (profileError) {
            console.error('[Auth] Failed to create profile:', profileError);
          }
        }
      }

      return { success: true, user: data.user, session: data.session || null };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  /**
   * Log in existing user
   * @param {string} email
   * @param {string} password
   * @returns {Object} - { success, error, user }
   */
  async login(email, password) {
    if (!this.client) {
      return { success: false, error: 'Auth not initialized' };
    }

    try {
      const { data, error } = await this.client.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      await this.loadProfile(data.user.id);
      return { success: true, user: data.user };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  /**
   * Reset cached Heavens entitlement state to free and remove the localStorage cache key
   * so paid entitlements never leak to a subsequent user on the same device.
   */
  _clearCachedHeavensEntitlement(source = 'signed_out') {
    try {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('pathfindr:entitlement-updated', {
          detail: { tier: 'free', reset: true, source },
        }));
      }
    } catch (_) {
      // Ignore event dispatch errors in non-DOM runtimes
    }
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('pathfindr_heavens_entitlement_v1');
      }
    } catch (_) {
      // Ignore storage errors in private browsing contexts
    }
  },

  /**
   * Remove all local PII, cached entitlements, and Supabase auth keys for the active surface.
   */
  _clearLocalAccountStorage() {
    try {
      if (typeof localStorage === 'undefined') return [];
      let sbPrefix = 'sb-';
      if (this.supabaseUrl) {
        try {
          const host = new URL(this.supabaseUrl).hostname;
          const ref = host.split('.')[0];
          if (ref) sbPrefix = `sb-${ref}-`;
        } catch (_) {}
      }
      const isHeavens = this.surface === 'heavens' || this.isHeavensSurface();
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        if (isHeavens) {
          if (
            key.startsWith('heavens_') ||
            key.startsWith('heavens.') ||
            key.startsWith('pathfindr_heavens_') ||
            key.startsWith('pathfindr.heavens.') ||
            key.startsWith('pathfindr_consent_') ||
            key === 'pathfindr-ads-consent-v1' ||
            key === 'pathfindr_pending_invite_code_v1' ||
            key === 'pathfindr_pending_purchase' ||
            key === 'pathfindr_purchase_after_auth' ||
            key.startsWith('pf_') ||
            key.startsWith(sbPrefix)
          ) {
            keysToRemove.push(key);
          }
        } else if (
          key.startsWith('pathfindr_') ||
          key.startsWith('pathfindr.') ||
          key.startsWith('heavens_') ||
          key.startsWith('heavens.') ||
          key.startsWith(sbPrefix)
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
      try {
        if (typeof sessionStorage !== 'undefined') {
          for (const sk of [
            'pathfindr_pending_guest_birth_v1',
            'pathfindr_pending_birth_after_auth_v1',
            'pf_sid_v1',
            'pf_attr_last_v1',
          ]) {
            sessionStorage.removeItem(sk);
          }
        }
      } catch (_) {}
      return keysToRemove;
    } catch (_) {
      // Ignore storage errors in private browsing contexts
      return [];
    }
  },

  /**
   * Log out current user
   */
  async logout() {
    if (this.client) {
      if (typeof PathfindrPayments !== 'undefined' && typeof PathfindrPayments.logOutRevenueCat === 'function') {
        await PathfindrPayments.logOutRevenueCat().catch(() => {});
      }

      await this.client.auth.signOut();
    }
    this.currentUser = null;
    this.currentProfile = null;
    window.pathfindrUser = null;
    this._clearCachedHeavensEntitlement('signed_out');
  },

  /**
   * Record a timestamped privacy consent receipt for the signed-in user
   * (GDPR Art. 7(1), India DPDP Act Sec. 6, Brazil LGPD Art. 8 §2).
   */
  async recordPrivacyConsent(details = {}) {
    if (!this.client || !this.currentUser) {
      return { success: false, skipped: true };
    }
    try {
      const { data, error } = await this.client.rpc('record_privacy_consent', {
        p_policy_version: String(details.policyVersion || '2026-12-19'),
        p_region_hint: String(details.region || 'GLOBAL'),
        p_analytics: Boolean(details.analytics),
        p_advertising: Boolean(details.advertising),
        p_is_minor: Boolean(details.isMinor),
        p_gpc_applied: Boolean(details.gpcApplied),
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true, receipt: data };
    } catch (error) {
      return { success: false, error: error.message || 'Consent sync failed.' };
    }
  },

  /**
   * Export the authenticated user's personal data in machine-readable JSON
   * (GDPR Art. 15/20, Brazil LGPD Art. 18(V), India DPDP Sec. 11, CCPA/CPRA).
   */
  async exportUserData() {
    if (!this.client || !this.currentUser) {
      return { success: false, error: 'Sign in to export synced account data.' };
    }
    try {
      const { data, error } = await this.client.rpc('export_own_data');
      if (error) {
        console.error('[Auth] Data export RPC failed:', error);
        return { success: false, error: error.message || 'Failed to export account data.' };
      }
      return { success: true, data };
    } catch (error) {
      console.error('[Auth] Data export error:', error);
      return { success: false, error: error.message || 'Failed to export account data.' };
    }
  },

  /**
   * Permanently delete the currently authenticated user's account and personal data.
   * Implements Apple App Store Guideline 5.1.1(v) and Google Play Data Deletion Policy.
   * Backed by Supabase RPC `public.delete_own_account()` which strictly scopes to auth.uid().
   *
   * @param {Object} options - { confirmed: boolean }
   * @returns {Promise<{success: boolean, deletedAt?: string, error?: string}>}
   */
  async deleteAccount(options = {}) {
    if (!this.client || !this.currentUser) {
      return { success: false, error: 'You must be signed in to delete your account.' };
    }

    if (options.confirmed !== true) {
      return {
        success: false,
        error: 'Explicit confirmation ({ confirmed: true }) is required to delete your account.',
      };
    }

    try {
      // Apple Guideline 5.1.1(v): Revoke Sign in with Apple token server-side BEFORE deleting Supabase user
      const hasAppleIdentity = Boolean(
        this.currentUser?.app_metadata?.provider === 'apple' ||
        (Array.isArray(this.currentUser?.identities) && this.currentUser.identities.some((id) => id?.provider === 'apple'))
      );
      if (hasAppleIdentity && this.client?.auth?.getSession) {
        try {
          const { data: sessData } = await this.client.auth.getSession();
          const accessToken = sessData?.session?.access_token;
          if (accessToken) {
            const apiOrigin = (typeof PathfindrConfig !== 'undefined' && PathfindrConfig?.heavensApiOrigin) || 'https://www.pathfindr.world';
            const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 3000) : null;
            try {
              await fetch(`${apiOrigin.replace(/\/$/, '')}/api/heavens-apple-revoke`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${accessToken}`,
                },
                body: JSON.stringify({ action: 'revoke' }),
                ...(ctrl ? { signal: ctrl.signal } : {}),
              });
            } catch (_) {}
            finally {
              if (timer) clearTimeout(timer);
            }
          }
        } catch (_) {}
      }

      const { data, error } = await this.client.rpc('delete_own_account');

      if (error) {
        console.error('[Auth] Account deletion RPC failed:', error);
        return { success: false, error: error.message || 'Failed to delete account.' };
      }

      // Log out of RevenueCat on native platforms
      if (typeof PathfindrPayments !== 'undefined' && typeof PathfindrPayments.logOutRevenueCat === 'function') {
        await PathfindrPayments.logOutRevenueCat().catch(() => {});
      }

      // Sign out local Supabase session (user is already deleted server-side)
      await this.client.auth.signOut({ scope: 'local' }).catch(() => {});

      // Clear local client-side profile, dot-prefixed PII & preference storage (scoped to active Supabase project ref!)
      this._clearCachedHeavensEntitlement('account_deleted');
      this._clearLocalAccountStorage();

      this.currentUser = null;
      this.currentProfile = null;
      window.pathfindrUser = null;

      // Notify listeners so UI returns to signed-out state
      this.listeners.forEach((cb) => {
        try {
          cb('ACCOUNT_DELETED', null);
        } catch (_) {
          // Ignore listener errors
        }
      });

      // Re-sweep storage after listener notifications so no reset handler leaves a cached key behind
      this._clearLocalAccountStorage();

      return {
        success: true,
        deletedAt: data?.deleted_at || new Date().toISOString(),
      };
    } catch (error) {
      console.error('[Auth] Account deletion error:', error);
      return { success: false, error: error.message || 'Account deletion failed.' };
    }
  },

  /**
   * Present a compliant 2-step in-app Account Deletion confirmation modal
   * (Apple Guideline 5.1.1(v) & Google Play Data Deletion).
   */
  showDeleteAccountModal() {
    if (!this.isLoggedIn()) {
      return;
    }

    const existing = document.getElementById('delete-account-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'delete-account-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const isIosNative = Boolean(
      typeof window !== 'undefined' && (
        window.Capacitor?.getPlatform?.() === 'ios' ||
        window.location?.protocol === 'capacitor:' ||
        (window.Capacitor?.isNativePlatform?.() && window.PathfindrConfig?.platform === 'ios')
      )
    );
    modal.style.cssText = isIosNative
      ? 'position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;background:rgba(8,10,18,0.86);backdrop-filter:blur(6px);padding:max(16px,env(safe-area-inset-top,0px)) max(16px,env(safe-area-inset-right,0px)) max(16px,env(safe-area-inset-bottom,0px)) max(16px,env(safe-area-inset-left,0px));'
      : 'position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;background:rgba(8,10,18,0.86);backdrop-filter:blur(6px);padding:16px;';

    const card = document.createElement('div');
    card.style.cssText = isIosNative
      ? 'background:#121521;border:1px solid rgba(255,107,157,0.35);border-radius:16px;max-width:400px;width:100%;max-height:calc(100dvh - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px) - 32px);overflow-y:auto;padding:24px;color:#f5f2eb;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,0.65);'
      : 'background:#121521;border:1px solid rgba(255,107,157,0.35);border-radius:16px;max-width:400px;width:100%;padding:24px;color:#f5f2eb;font-family:system-ui,-apple-system,sans-serif;box-shadow:0 24px 64px rgba(0,0,0,0.65);';

    const title = document.createElement('h2');
    title.textContent = 'Delete Account Permanently';
    title.style.cssText = 'margin:0 0 10px;font-size:1.25rem;color:#ff6b9d;';

    const desc = document.createElement('p');
    desc.textContent = isIosNative
      ? 'This permanently deletes your Pathfindr account, saved profiles, and synced data, and revokes Sign in with Apple access when applicable. Any active App Store subscriptions must also be cancelled in Apple ID Settings. Type DELETE below to confirm.'
      : 'This permanently deletes your Pathfindr / Map of the Heavens account, saved profiles, and synced data. Active App Store or Google Play subscriptions must also be cancelled in your Apple ID or Google Play subscription settings. Type DELETE below to confirm.';
    desc.style.cssText = 'margin:0 0 16px;font-size:0.9rem;line-height:1.5;color:rgba(245,242,235,0.78);';

    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'Type DELETE to confirm';
    input.autocomplete = 'off';
    input.style.cssText = 'width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:#fff;font-size:16px;margin-bottom:12px;';

    const errorEl = document.createElement('div');
    errorEl.style.cssText = 'min-height:18px;font-size:0.82rem;color:#ff8aa8;margin-bottom:12px;';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = 'padding:10px 16px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:transparent;color:#f5f2eb;cursor:pointer;';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.textContent = 'Delete Forever';
    confirmBtn.disabled = true;
    confirmBtn.style.cssText = 'padding:10px 16px;border-radius:10px;border:none;background:#e03e6d;color:#fff;font-weight:600;cursor:pointer;opacity:0.45;';

    input.addEventListener('input', () => {
      const ok = input.value.trim().toUpperCase() === 'DELETE';
      confirmBtn.disabled = !ok;
      confirmBtn.style.opacity = ok ? '1' : '0.45';
    });

    cancelBtn.addEventListener('click', () => modal.remove());

    confirmBtn.addEventListener('click', async () => {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Deleting...';
      errorEl.textContent = '';
      const result = await this.deleteAccount({ confirmed: true });
      if (result.success) {
        modal.remove();
        if (typeof showToast === 'function') {
          showToast('Your account has been permanently deleted.');
        }
      } else {
        errorEl.textContent = result.error || 'Could not delete account. Contact hello@pathfindr.world.';
        confirmBtn.disabled = input.value.trim().toUpperCase() !== 'DELETE';
        confirmBtn.textContent = 'Delete Forever';
      }
    });

    btnRow.appendChild(cancelBtn);
    btnRow.appendChild(confirmBtn);
    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(input);
    card.appendChild(errorEl);
    card.appendChild(btnRow);
    modal.appendChild(card);
    document.body.appendChild(modal);
    input.focus();
  },

  /**
   * Load user profile from database
   * Creates a new profile if one doesn't exist (for OAuth users)
   * @param {string} userId
   */
  async loadProfile(userId) {
    if (!this.client) return;

    try {
      const { data, error } = await this.client
        .from('users')
        .select('*')
        .eq('id', userId)
        .single();

      if (error && error.code === 'PGRST116') {
        // No profile exists - create one for OAuth user
        console.log('[Auth] No profile found, creating one for OAuth user...');
        await this.createOAuthProfile(userId);
        return;
      }

      if (error) {
        console.error('[Auth] Failed to load profile:', error);
        return;
      }

      this.currentProfile = data;

      // Make profile available globally for legacy UI checks (never used for admin/entitlement trust)
      window.pathfindrUser = data;

      // Keep RevenueCat synced with authenticated Supabase user ID on native builds before emitting PROFILE_LOADED
      if (typeof PathfindrPayments !== 'undefined' && typeof PathfindrPayments.syncUserWithRevenueCat === 'function') {
        try {
          await PathfindrPayments.syncUserWithRevenueCat(userId);
        } catch (_) {}
      }

      console.log('[Auth] Profile loaded:', data.username);

      // Check for pending purchase from pre-auth Stripe payment
      if (typeof PathfindrPayments !== 'undefined' && PathfindrPayments.handlePendingPurchase) {
        const hadPending = await PathfindrPayments.handlePendingPurchase();
        if (hadPending) {
          console.log('[Auth] Pending purchase processed');
          if (typeof showToast === 'function') {
            showToast('Pro access activated!');
          }
        }
      }

      // Check if user wanted to purchase after signing in
      if (typeof PathfindrPayments !== 'undefined' && PathfindrPayments.proceedWithPurchaseAfterAuth) {
        await PathfindrPayments.proceedWithPurchaseAfterAuth();
      }

      this._notifyListeners('PROFILE_LOADED', { user: this.currentUser, profile: data });
    } catch (error) {
      console.error('[Auth] Error loading profile:', error);
    }
  },

  /**
   * Save & enforce single-birthday free-tier natal lock on Map of the Heavens.
   * Paid users (Full Folio / Daily Oracle) can update/save arbitrary birth dates;
   * free users are locked to their first saved natal birthday server-side.
   * @param {Object} profile - { birthDate, birthTime, locationName, latDeg, lonDeg, ianaTz }
   */
  async saveNatalProfile(profile = {}) {
    if (!this.client || !this.currentUser) {
      return { success: false, guest: true };
    }
    try {
      const { data, error } = await this.client.rpc('save_natal_profile', {
        p_birth_date: profile.birthDate || profile.dateStr,
        p_birth_time: profile.birthTime || profile.timeStr || null,
        p_location: profile.locationName || profile.label || null,
        p_lat: Number.isFinite(profile.latDeg) ? profile.latDeg : null,
        p_lon: Number.isFinite(profile.lonDeg) ? profile.lonDeg : null,
        p_tz: profile.ianaTz || null,
      });
      if (error) {
        return { success: false, error: error.message };
      }
      if (data?.upgrade_required) {
        return {
          success: false,
          locked: Boolean(data?.locked),
          upgradeRequired: true,
          lockedBirthDate: data.locked_birth_date || null,
          error: data.message || 'Free tier accounts are limited to 10 saved skies.',
        };
      }
      await this.refreshProfile();
      return { success: true, locked: Boolean(data?.locked), data };
    } catch (error) {
      return { success: false, error: error.message || 'Could not save natal profile.' };
    }
  },

  /**
   * Create a profile for OAuth users who don't have one yet
   * @param {string} userId
   */
  async createOAuthProfile(userId) {
    if (!this.client || !this.currentUser) return;

    try {
      const isHeavens = this.isHeavensSurface();
      const email = this.currentUser.email || '';
      const meta = this.currentUser.user_metadata || {};
      const tempUsername = `${isHeavens ? 'stargazer' : 'player'}_${Math.random().toString(36).substring(2, 8)}`;
      const displayName = meta.full_name || meta.name || meta.preferred_username || meta.user_name || null;
      const avatarUrl = meta.avatar_url || meta.picture || null;
      const provider = this.currentUser.app_metadata?.provider || 'oauth';

      const { data, error } = await this.client
        .from('users')
        .insert({
          id: userId,
          email: email,
          username: tempUsername,
          ...(isHeavens ? { display_name: displayName, avatar_url: avatarUrl, auth_provider: provider } : {}),
          has_purchased: false,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        console.error('[Auth] Failed to create OAuth profile:', error);
        return;
      }

      this.currentProfile = data;
      window.pathfindrUser = data;
      this.needsCallsign = true;

      console.log('[Auth] Created OAuth profile, showing callsign prompt...');

      // Check for pending purchase from pre-auth Stripe payment
      // The database trigger should have linked the transaction, but we still need to refresh
      if (typeof PathfindrPayments !== 'undefined' && PathfindrPayments.handlePendingPurchase) {
        const hadPending = await PathfindrPayments.handlePendingPurchase();
        if (hadPending) {
          console.log('[Auth] Pending purchase linked to new OAuth profile');
          // Refresh profile to get updated has_purchased status
          await this.refreshProfile();
          if (typeof showToast === 'function') {
            showToast('Pro access activated!');
          }
        }
      }

      // Check if user wanted to purchase after signing up
      if (typeof PathfindrPayments !== 'undefined' && PathfindrPayments.proceedWithPurchaseAfterAuth) {
        const wantsPurchase = await PathfindrPayments.proceedWithPurchaseAfterAuth();
        if (wantsPurchase) {
          // Skip callsign modal for now - they're going to Stripe
          return;
        }
      }

      // Show callsign modal for new user (only on surfaces that include #callsign-modal; skipped cleanly on /heavens/)
      if (typeof document !== 'undefined' && document.getElementById('callsign-modal')) {
        this.showCallsignModal();
      }
      this._notifyListeners('PROFILE_LOADED', { user: this.currentUser, profile: this.currentProfile });
    } catch (error) {
      console.error('[Auth] Error creating OAuth profile:', error);
    }
  },

  /**
   * Show the auth modal for signup or login
   * @param {string} mode - 'signup' or 'login'
   */
  showAuthModal(mode = 'login') {
    const authModal = document.getElementById('auth-modal');
    if (!authModal) {
      console.error('[Auth] Auth modal not found');
      return;
    }

    // Show the modal and disable map interaction beneath it.
    this.setAuthModalInteractivity(true);

    // Configure for signup or login mode
    const isSignUp = mode === 'signup';

    const titleEl = document.getElementById('auth-title');
    const submitBtn = document.getElementById('auth-submit-btn');
    const switchText = document.getElementById('auth-switch-text');
    const switchBtn = document.getElementById('auth-switch-btn');
    const usernameGroup = document.getElementById('username-group');
    const errorEl = document.getElementById('auth-error');

    if (titleEl) titleEl.textContent = isSignUp ? 'Sign Up' : 'Sign In';
    if (submitBtn) submitBtn.textContent = isSignUp ? 'Sign Up' : 'Sign In';
    if (switchText) switchText.textContent = isSignUp ? 'Already have an account?' : "Don't have an account?";
    if (switchBtn) switchBtn.textContent = isSignUp ? 'Sign In' : 'Sign Up';
    if (usernameGroup) usernameGroup.style.display = isSignUp ? 'block' : 'none';
    if (errorEl) errorEl.textContent = '';

    // Update the global isSignUp state used by index.html handlers
    // This is a bit hacky but necessary to sync with inline script
    window._pathfindrAuthIsSignUp = isSignUp;

    console.log('[Auth] Showing auth modal in', mode, 'mode');
  },

  hideAuthModal() {
    this.setAuthModalInteractivity(false);
  },

  /**
   * Show the callsign modal for new users or editing
   * @param {boolean} isEditing - Whether this is editing an existing callsign
   */
  showCallsignModal(isEditing = false) {
    const modal = typeof document !== 'undefined' ? document.getElementById('callsign-modal') : null;
    if (!modal) {
      // Surface (e.g. /heavens/) does not render the game callsign modal — skip cleanly
      return;
    }

    modal.classList.remove('hidden');

    // Set up form handling
    const form = document.getElementById('callsign-form');
    const input = document.getElementById('callsign-input');
    const errorEl = document.getElementById('callsign-error');
    const submitBtn = document.getElementById('callsign-submit');
    const subtitle = modal.querySelector('.callsign-subtitle');
    const closeBtn = modal.querySelector('.callsign-close-btn');

    if (!form || !input) return;

    // Update UI based on mode
    if (isEditing) {
      if (subtitle) subtitle.textContent = 'Change your callsign';
      if (submitBtn) submitBtn.querySelector('span').textContent = 'Save Changes';
      input.value = this.getUsername() || '';
      // Show close button for editing mode
      if (closeBtn) closeBtn.style.display = 'flex';
    } else {
      if (subtitle) subtitle.textContent = 'Choose your callsign';
      if (submitBtn) submitBtn.querySelector('span').textContent = 'Confirm Callsign';
      input.value = '';
      // Hide close button for new users
      if (closeBtn) closeBtn.style.display = 'none';
    }

    // Clear any previous errors
    if (errorEl) errorEl.textContent = '';

    // Focus input and select text if editing
    setTimeout(() => {
      input.focus();
      if (isEditing) input.select();
    }, 100);

    // Store original callsign for comparison
    const originalCallsign = isEditing ? this.getUsername() : null;

    // Remove old event listeners by cloning
    const newForm = form.cloneNode(true);
    form.parentNode.replaceChild(newForm, form);

    // Get new references
    const newInput = newForm.querySelector('#callsign-input');
    const newErrorEl = newForm.querySelector('#callsign-error');
    const newSubmitBtn = newForm.querySelector('#callsign-submit');

    // Restore input value after clone
    if (isEditing && originalCallsign) {
      newInput.value = originalCallsign;
    }

    // Real-time validation
    newInput.addEventListener('input', () => {
      const value = newInput.value.trim();
      const validation = this.validateCallsign(value);

      if (newErrorEl) {
        newErrorEl.textContent = validation.error || '';
      }

      if (newSubmitBtn) {
        newSubmitBtn.disabled = !validation.valid;
      }
    });

    // Form submission
    newForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const callsign = newInput.value.trim();
      const validation = this.validateCallsign(callsign);

      if (!validation.valid) {
        if (newErrorEl) newErrorEl.textContent = validation.error;
        return;
      }

      // If editing and callsign unchanged, just close
      if (isEditing && callsign.toLowerCase() === originalCallsign?.toLowerCase()) {
        modal.classList.add('hidden');
        return;
      }

      // Disable form while submitting
      if (newSubmitBtn) {
        newSubmitBtn.disabled = true;
        newSubmitBtn.querySelector('span').textContent = 'Saving...';
      }

      // Check if callsign is available (skip if same as current)
      const available = await this.isCallsignAvailable(callsign);
      if (!available) {
        if (newErrorEl) newErrorEl.textContent = 'Callsign already taken';
        if (newSubmitBtn) {
          newSubmitBtn.disabled = false;
          newSubmitBtn.querySelector('span').textContent = isEditing ? 'Save Changes' : 'Confirm Callsign';
        }
        return;
      }

      // Update the callsign
      const result = await this.updateCallsign(callsign);

      if (result.success) {
        this.needsCallsign = false;
        modal.classList.add('hidden');
        console.log('[Auth] Callsign set:', callsign);

        // Update UI elements that show the callsign
        const profileUsername = document.getElementById('profile-username');
        const usernameDisplay = document.getElementById('username-display');
        if (profileUsername) profileUsername.textContent = callsign;
        if (usernameDisplay) usernameDisplay.textContent = callsign;
      } else {
        if (newErrorEl) newErrorEl.textContent = result.error || 'Failed to save callsign';
        if (newSubmitBtn) {
          newSubmitBtn.disabled = false;
          newSubmitBtn.querySelector('span').textContent = isEditing ? 'Save Changes' : 'Confirm Callsign';
        }
      }
    });

    // Set up close button handler for editing mode
    if (closeBtn && isEditing) {
      closeBtn.onclick = () => modal.classList.add('hidden');
    }
  },

  /**
   * Validate a callsign
   * @param {string} callsign
   * @returns {Object} - { valid, error }
   */
  validateCallsign(callsign) {
    if (!callsign || callsign.length < 2) {
      return { valid: false, error: 'Callsign must be at least 2 characters' };
    }

    if (callsign.length > 20) {
      return { valid: false, error: 'Callsign must be 20 characters or less' };
    }

    // Only allow alphanumeric, underscores, and hyphens
    if (!/^[a-zA-Z0-9_-]+$/.test(callsign)) {
      return { valid: false, error: 'Only letters, numbers, underscores, and hyphens allowed' };
    }

    // Must start with a letter
    if (!/^[a-zA-Z]/.test(callsign)) {
      return { valid: false, error: 'Must start with a letter' };
    }

    return { valid: true, error: null };
  },

  /**
   * Check if a callsign is available
   * @param {string} callsign
   * @returns {Promise<boolean>}
   */
  async isCallsignAvailable(callsign) {
    if (!this.client) return false;

    try {
      const { data } = await this.client
        .from('users')
        .select('username')
        .ilike('username', callsign)
        .neq('id', this.currentUser?.id || '')
        .single();

      return !data;
    } catch (error) {
      // PGRST116 = no rows found = available
      return true;
    }
  },

  /**
   * Update the current user's callsign (username)
   * @param {string} callsign
   * @returns {Object} - { success, error }
   */
  async updateCallsign(callsign) {
    if (!this.client || !this.currentUser) {
      return { success: false, error: 'Not logged in' };
    }

    try {
      const { data, error } = await this.client
        .from('users')
        .update({ username: callsign })
        .eq('id', this.currentUser.id)
        .select()
        .single();

      if (error) {
        console.error('[Auth] Failed to update callsign:', error);
        return { success: false, error: error.message };
      }

      this.currentProfile = data;
      window.pathfindrUser = data;

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  // NOTE: setPurchased removed for security - has_purchased is ONLY set by Stripe webhook
  // To update premium status, call refreshProfile() which fetches server-side state

  /**
   * Get current user's username
   * @returns {string|null}
   */
  getUsername() {
    return this.currentProfile?.username || null;
  },

  /**
   * Check if user is logged in
   * @returns {boolean}
   */
  isLoggedIn() {
    return this.currentUser !== null;
  },

  /**
   * Check if user has purchased ad-free / premium
   * @returns {boolean}
   */
  hasPurchased() {
    if (this.isAdmin()) return true;
    return this.currentProfile?.has_purchased === true ||
           this.hasHeavensFullFolio() ||
           this.hasHeavensDailyOracle();
  },

  /**
   * Check if user owns Map of the Heavens — Full Folio ($12.99 one-time or $49+ print unlock)
   * @returns {boolean}
   */
  hasHeavensFullFolio() {
    if (this.isAdmin()) return true;
    return this.currentProfile?.heavens_full_folio === true;
  },

  /**
   * Check if user has an active Map of the Heavens — Daily Oracle subscription
   * @returns {boolean}
   */
  hasHeavensDailyOracle() {
    if (this.isAdmin()) return true;
    const expiresAt = this.currentProfile?.heavens_daily_oracle_expires_at;
    if (!expiresAt) return false;
    const ts = Date.parse(expiresAt);
    return Number.isFinite(ts) && ts > Date.now();
  },

  /**
   * Check if current user is an admin (UI-only convenience; NEVER a server trust boundary).
   * SECURITY: Reads ONLY from verified Supabase Auth session (this.currentUser), NEVER mutable window.pathfindrUser.
   * Checks server-signed JWT app_metadata.role === 'admin' first, with verified session email fallback.
   * @returns {boolean}
   */
  isAdmin() {
    if (!this.currentUser) return false;
    if (this.currentUser.app_metadata?.role === 'admin') return true;
    const email = String(this.currentUser.email || '').toLowerCase();
    if (!email) return false;
    if (typeof PathfindrConfig !== 'undefined' && Array.isArray(PathfindrConfig.admin?.emails)) {
      return PathfindrConfig.admin.emails.includes(email);
    }
    return false;
  },

  /**
   * Refresh user profile from database
   * Useful after purchase to get webhook-updated status
   */
  async refreshProfile() {
    if (!this.client || !this.currentUser) {
      console.log('[Auth] Cannot refresh profile - not logged in');
      return;
    }

    try {
      console.log('[Auth] Refreshing profile from database...');
      const { data, error } = await this.client
        .from('users')
        .select('*')
        .eq('id', this.currentUser.id)
        .single();

      if (error) {
        console.error('[Auth] Failed to refresh profile:', error);
        return;
      }

      if (data) {
        this.currentProfile = data;
        window.pathfindrUser = data;
        console.log('[Auth] Profile refreshed, has_purchased:', data.has_purchased);

        // Update UI if purchase status changed
        if (data.has_purchased) {
          if (typeof this.updateProfileModal === 'function') {
            this.updateProfileModal();
          }
          if (typeof window.refreshPremiumUI === 'function') {
            window.refreshPremiumUI();
          }
          // Remove ads if now premium
          if (typeof PathfindrAds !== 'undefined' && PathfindrAds.removeAllAds) {
            PathfindrAds.removeAllAds();
          }
        }
        this._notifyListeners('PROFILE_LOADED', { user: this.currentUser, profile: data });
      }
    } catch (error) {
      console.error('[Auth] Error refreshing profile:', error);
    }
  },

  /**
   * Add auth state change listener
   * @param {Function} callback - (event, session) => void
   */
  onAuthStateChange(callback) {
    this.listeners.push(callback);
  },

  /**
   * Send password reset email
   * @param {string} email
   * @returns {Object} - { success, error }
   */
  async resetPassword(email) {
    if (!this.client) {
      return { success: false, error: 'Auth not initialized' };
    }

    try {
      const { error } = await this.client.auth.resetPasswordForEmail(email);

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  /**
   * Return available third-party OAuth providers for the current platform.
   * Enforces Apple Guideline 4.8: Sign in with Apple MUST appear with equal
   * prominence alongside Google, Facebook, and X Sign-In.
   * Explicitly excludes Discord and Twitch per owner directive.
   * @returns {Array<{id: string, label: string, requiredOnIOS: boolean}>}
   */
  getAvailableOAuthProviders() {
    return [
      { id: 'apple', label: 'Continue with Apple', requiredOnIOS: true },
      { id: 'google', label: 'Continue with Google', requiredOnIOS: false },
      { id: 'facebook', label: 'Continue with Facebook', requiredOnIOS: false },
      { id: 'x', label: 'Continue with X', requiredOnIOS: false },
    ];
  },

  /**
   * Pure-JS SHA-256 hex fallback for non-secure WebView contexts where `crypto.subtle` is absent.
   */
  _sha256HexFallback(ascii) {
    const K = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
    ];
    const H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const bytes = [];
    for (let i = 0; i < ascii.length; i += 1) bytes.push(ascii.charCodeAt(i) & 0xff);
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i -= 1) bytes.push(Math.floor(bitLen / Math.pow(2, i * 8)) & 0xff);
    const rrot = (v, n) => (v >>> n) | (v << (32 - n));
    const w = new Array(64);
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i += 1) {
        w[i] = ((bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3]) >>> 0;
      }
      for (let i = 16; i < 64; i += 1) {
        const s0 = rrot(w[i - 15], 7) ^ rrot(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rrot(w[i - 2], 17) ^ rrot(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i += 1) {
        const S1 = rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        const S0 = rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map((v) => v.toString(16).padStart(8, '0')).join('');
  },

  /**
   * Generate a cryptographically secure nonce and SHA-256 hex digest for Native Sign in with Apple.
   */
  async _createAppleNoncePair() {
    const bytes = new Uint8Array(24);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    const rawNonce = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    let hashedNonce = null;
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawNonce));
        hashedNonce = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {
      hashedNonce = null;
    }
    if (!hashedNonce) {
      hashedNonce = this._sha256HexFallback(rawNonce);
    }
    return { rawNonce, hashedNonce };
  },

  /**
   * Native iOS Sign in with Apple (Face ID / Touch ID sheet via @capacitor-community/apple-sign-in)
   * Exchanges Apple identityToken directly with Supabase Auth via signInWithIdToken.
   * Returns null if native plugin is unavailable so caller cleanly falls back to web OAuth.
   */
  async _tryNativeAppleSignIn() {
    if (typeof window === 'undefined') return null;
    const isIOS =
      window.Capacitor?.isNativePlatform?.() &&
      window.Capacitor?.getPlatform?.() === 'ios';
    const applePlugin = window.Capacitor?.Plugins?.SignInWithApple;
    if (!isIOS || !applePlugin || typeof applePlugin.authorize !== 'function') {
      return null;
    }
    if (!this.client?.auth?.signInWithIdToken) {
      return null;
    }
    try {
      const { rawNonce, hashedNonce } = await this._createAppleNoncePair();
      const response = await applePlugin.authorize({
        clientId: PathfindrConfig?.app?.bundleId || 'world.pathfindr.app',
        redirectURI: this._getRedirectUrl(),
        scopes: 'email name',
        nonce: hashedNonce,
      });
      const appleResp = response?.response || response || {};
      const identityToken = appleResp.identityToken;
      const authorizationCode = appleResp.authorizationCode || null;
      const fullName = [appleResp.givenName, appleResp.familyName].filter(Boolean).join(' ').trim();
      if (!identityToken) {
        return { success: false, error: 'Apple Sign-In did not return an identity token.' };
      }
      const { data, error } = await this.client.auth.signInWithIdToken({
        provider: 'apple',
        token: identityToken,
        nonce: rawNonce,
      });
      if (error) {
        return { success: false, error: error.message };
      }
      if (data?.user) {
        this.currentUser = data.user;
        // Persist first-sign-in Apple display name (Apple only provides givenName/familyName once!).
        // Supabase PostgrestFilterBuilder is a thenable WITHOUT .catch(), so always wrap with Promise.resolve()!
        if (fullName) {
          Promise.resolve(this.client.auth?.updateUser?.({ data: { full_name: fullName } })).catch(() => {});
          if (typeof this.client.from === 'function') {
            Promise.resolve(this.client.from('users').update({ display_name: fullName }).eq('id', data.user.id)).catch(() => {});
          }
        }
        // Store encrypted Apple refresh token server-side for Apple 5.1.1(v) /auth/revoke on account deletion (bounded 3s timeout)
        if (authorizationCode && data?.session?.access_token) {
          const apiOrigin = (typeof PathfindrConfig !== 'undefined' && PathfindrConfig?.heavensApiOrigin) || 'https://www.pathfindr.world';
          const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 3000) : null;
          try {
            await fetch(`${apiOrigin.replace(/\/$/, '')}/api/heavens-apple-revoke`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${data.session.access_token}`,
              },
              body: JSON.stringify({ action: 'store', authorizationCode }),
              ...(ctrl ? { signal: ctrl.signal } : {}),
            });
          } catch (_) {
            // Non-blocking if offline; account session stays valid
          } finally {
            if (timer) clearTimeout(timer);
          }
        }
        await this.loadProfile(data.user.id);
      }
      return { success: true, nativeApple: true, data };
    } catch (error) {
      const msg = String(error?.message || error || '');
      if (/cancel|1001|dismiss/i.test(msg)) {
        return { success: false, cancelled: true, error: 'Sign in with Apple was cancelled.' };
      }
      console.warn('[Auth] Native Apple Sign-In failed, falling back to web OAuth:', msg);
      return null;
    }
  },

  /**
   * Sign in with Apple (Apple Guideline 4.8 parity — uses native Face ID/Touch ID sheet on iOS)
   */
  async signInWithApple() {
    const nativeRes = await this._tryNativeAppleSignIn();
    if (nativeRes) return nativeRes;
    return await this.signInWithProvider('apple', { skipNativeApple: true });
  },

  /**
   * Sign in with Google
   */
  async signInWithGoogle() {
    return await this.signInWithProvider('google');
  },

  /**
   * Sign in with Facebook
   */
  async signInWithFacebook() {
    return await this.signInWithProvider('facebook');
  },

  /**
   * Sign in with X (OAuth 2.0)
   */
  async signInWithX() {
    return await this.signInWithProvider('x');
  },

  /**
   * Passwordless Email Magic Link & 6-digit OTP fallback (zero-password sign-in)
   * @param {string} email
   */
  async signInWithMagicLink(email) {
    if (!this.client) {
      return { success: false, error: 'Auth not initialized' };
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return { success: false, error: 'Enter a valid email address.' };
    }
    try {
      const { error } = await this.client.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: this._getRedirectUrl(),
          shouldCreateUser: true,
        },
      });
      if (error) {
        return { success: false, error: error.message };
      }
      return { success: true, email: cleanEmail };
    } catch (error) {
      return { success: false, error: error.message || 'Could not send magic link.' };
    }
  },

  /**
   * Verify 6-digit Email OTP code (convenient in-app fallback on native mobile)
   * @param {string} email
   * @param {string} token
   */
  async verifyEmailOtp(email, token) {
    if (!this.client) {
      return { success: false, error: 'Auth not initialized' };
    }
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanToken = String(token || '').trim();
    if (!cleanEmail || !/^\d{6,8}$/.test(cleanToken)) {
      return { success: false, error: 'Enter the 6-digit code from your email.' };
    }
    try {
      const { data, error } = await this.client.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: 'email',
      });
      if (error) {
        return { success: false, error: error.message };
      }
      if (data?.user) {
        this.currentUser = data.user;
        await this.loadProfile(data.user.id);
      }
      return { success: true, user: data?.user || null };
    } catch (error) {
      return { success: false, error: error.message || 'Code verification failed.' };
    }
  },

  /**
   * Sign in with OAuth provider (Apple, Google, Facebook, X)
   * Explicitly excludes Discord & Twitch.
   * @param {string} provider - 'apple', 'google', 'facebook', or 'x'
   * @returns {Object} - { success, error }
   */
  async signInWithProvider(provider, { skipNativeApple = false } = {}) {
    if (!this.client) {
      return { success: false, error: 'Auth not initialized' };
    }

    const rawProvider = String(provider || '').toLowerCase().trim();
    const normalizedProvider = rawProvider === 'twitter' ? 'x' : rawProvider;
    if (normalizedProvider === 'apple' && !skipNativeApple) {
      const nativeRes = await this._tryNativeAppleSignIn();
      if (nativeRes) return nativeRes;
    }
    const allowedProviders = ['apple', 'google', 'facebook', 'x'];
    if (!allowedProviders.includes(normalizedProvider)) {
      return { success: false, error: 'Unsupported OAuth provider' };
    }

    try {
      const isNativeMobile = typeof window !== 'undefined' &&
                             window.Capacitor &&
                             window.Capacitor.isNativePlatform();

      const isCapacitorWebView = window.location.origin.includes('capacitor://') ||
                                  window.location.protocol === 'capacitor:';

      const redirectUrl = this._getRedirectUrl();
      const shouldOpenExternal = isNativeMobile || isCapacitorWebView;

      console.log('[Auth] OAuth redirect URL:', redirectUrl, '(provider:', normalizedProvider, ', surface:', this.surface, ', isNative:', isNativeMobile, ')');

      const oauthOptions = {
        redirectTo: redirectUrl,
        // On mobile/Capacitor, open in external browser / ASWebAuthenticationSession (required for OAuth)
        skipBrowserRedirect: shouldOpenExternal,
      };

      // Request minimal Apple scopes (name + email) for Guideline 4.8 compliance
      if (normalizedProvider === 'apple') {
        oauthOptions.scopes = 'name email';
      } else if (normalizedProvider === 'google') {
        oauthOptions.queryParams = { access_type: 'offline', prompt: 'select_account' };
      } else if (normalizedProvider === 'facebook') {
        oauthOptions.scopes = 'email,public_profile';
      }

      const { data, error } = await this.client.auth.signInWithOAuth({
        provider: normalizedProvider,
        options: oauthOptions,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      // On mobile/Capacitor, manually open the OAuth URL in external browser
      if (shouldOpenExternal && data?.url) {
        console.log('[Auth] Opening OAuth URL in external browser');
        if (window.Capacitor?.Plugins?.Browser) {
          await window.Capacitor.Plugins.Browser.open({
            url: data.url,
            presentationStyle: 'popover',
          });
        } else {
          window.open(data.url, '_blank', 'noopener,noreferrer');
        }
      }

      return { success: true, data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  // ===========================================
  // SCORE SUBMISSION
  // ===========================================

  /**
   * Submit a game score
   * @param {Object} gameData - { efficiency, location, roundNumber, userPath, optimalPath, etc. }
   */
  async submitScore(gameData) {
    if (!this.client || !this.currentUser) {
      console.log('[Auth] Cannot submit score - not logged in');
      return { success: false, error: 'Not logged in' };
    }

    try {
      const { error } = await this.client
        .from('games')
        .insert({
          user_id: this.currentUser.id,
          efficiency_percentage: gameData.efficiency,
          location_name: gameData.locationName || 'Unknown',
          center_lat: gameData.centerLat,
          center_lng: gameData.centerLng,
          zoom_level: gameData.zoomLevel,
          round_number: gameData.roundNumber,
          user_path: gameData.userPath,
          optimal_path: gameData.optimalPath,
          created_at: new Date().toISOString(),
        });

      if (error) {
        console.error('[Auth] Failed to submit score:', error);
        return { success: false, error: error.message };
      }

      // Update leaderboard
      await this.updateLeaderboard();

      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  /**
   * Update user's leaderboard entry
   */
  async updateLeaderboard() {
    if (!this.client || !this.currentUser) return;

    try {
      // Get user's best and average efficiency
      const { data: scores } = await this.client
        .from('games')
        .select('efficiency_percentage')
        .eq('user_id', this.currentUser.id);

      if (!scores || scores.length === 0) return;

      const efficiencies = scores.map(s => s.efficiency_percentage);
      const bestEfficiency = Math.max(...efficiencies);
      const avgEfficiency = efficiencies.reduce((a, b) => a + b, 0) / efficiencies.length;

      // Upsert leaderboard entry
      await this.client
        .from('leaderboards')
        .upsert({
          user_id: this.currentUser.id,
          username: this.currentProfile.username,
          best_efficiency: bestEfficiency,
          avg_efficiency: avgEfficiency,
          total_games: scores.length,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });

    } catch (error) {
      console.error('[Auth] Failed to update leaderboard:', error);
    }
  },

  // ===========================================
  // LEADERBOARD QUERIES
  // ===========================================

  /**
   * Get top players
   * @param {number} limit - Number of players to fetch
   * @returns {Array}
   */
  async getLeaderboard(limit = 100) {
    if (!this.client) return [];

    try {
      const { data, error } = await this.client
        .from('leaderboards')
        .select('username, best_efficiency, avg_efficiency, total_games')
        .order('best_efficiency', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('[Auth] Failed to fetch leaderboard:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('[Auth] Error fetching leaderboard:', error);
      return [];
    }
  },

  /**
   * Get current user's rank
   * @returns {number|null}
   */
  async getUserRank() {
    if (!this.client || !this.currentUser) return null;

    try {
      // Get all users ordered by efficiency
      const { data } = await this.client
        .from('leaderboards')
        .select('user_id')
        .order('best_efficiency', { ascending: false });

      if (!data) return null;

      const rank = data.findIndex(entry => entry.user_id === this.currentUser.id);
      return rank >= 0 ? rank + 1 : null;
    } catch (error) {
      return null;
    }
  },

  // ===========================================
  // PROFILE STATS
  // ===========================================

  /**
   * Get detailed profile stats for the current user
   * @returns {Object} - { cities, countries, distance, avgEfficiency, totalRounds, locations }
   */
  async getProfileStats() {
    if (!this.client || !this.currentUser) {
      return {
        cities: 0,
        countries: 0,
        distance: 0,
        avgEfficiency: 0,
        totalRounds: 0,
        locations: []
      };
    }

    try {
      // Fetch all games for this user
      const { data: games, error } = await this.client
        .from('games')
        .select('location_name, center_lat, center_lng, efficiency_percentage, user_path')
        .eq('user_id', this.currentUser.id);

      if (error || !games || games.length === 0) {
        return {
          cities: 0,
          countries: 0,
          distance: 0,
          avgEfficiency: 0,
          totalRounds: 0,
          locations: []
        };
      }

      // Parse unique locations (cities/countries from location_name)
      const locationSet = new Set();
      const countrySet = new Set();
      const locations = [];

      games.forEach(game => {
        if (game.location_name && game.location_name !== 'Unknown') {
          // Location name format is typically "City, State/Country" or "City, Country"
          const parts = game.location_name.split(',').map(p => p.trim());
          if (parts.length > 0) {
            locationSet.add(parts[0]); // City
          }
          if (parts.length > 1) {
            countrySet.add(parts[parts.length - 1]); // Last part (state/country)
          }
        }

        // Store location coordinates for journey map
        if (game.center_lat && game.center_lng) {
          locations.push({
            lat: game.center_lat,
            lng: game.center_lng,
            name: game.location_name
          });
        }
      });

      // Calculate total distance from user_path
      let totalDistance = 0;
      games.forEach(game => {
        if (game.user_path && Array.isArray(game.user_path)) {
          totalDistance += this.calculatePathDistance(game.user_path);
        }
      });

      // Calculate average efficiency
      const efficiencies = games.map(g => g.efficiency_percentage).filter(e => e != null);
      const avgEfficiency = efficiencies.length > 0
        ? efficiencies.reduce((a, b) => a + b, 0) / efficiencies.length
        : 0;

      return {
        cities: locationSet.size,
        countries: countrySet.size,
        distance: Math.round(totalDistance / 1000), // Convert to km
        avgEfficiency: Math.round(avgEfficiency),
        totalRounds: games.length,
        locations: locations
      };
    } catch (error) {
      console.error('[Auth] Error fetching profile stats:', error);
      return {
        cities: 0,
        countries: 0,
        distance: 0,
        avgEfficiency: 0,
        totalRounds: 0,
        locations: []
      };
    }
  },

  /**
   * Calculate the total distance of a path in meters
   * @param {Array} path - Array of {lat, lng} coordinates
   * @returns {number} - Distance in meters
   */
  calculatePathDistance(path) {
    if (!path || path.length < 2) return 0;

    let distance = 0;
    for (let i = 1; i < path.length; i++) {
      const prev = path[i - 1];
      const curr = path[i];
      if (prev && curr && prev.lat && prev.lng && curr.lat && curr.lng) {
        distance += this.haversineDistance(prev.lat, prev.lng, curr.lat, curr.lng);
      }
    }
    return distance;
  },

  /**
   * Calculate distance between two coordinates using Haversine formula
   * @returns {number} - Distance in meters
   */
  haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  /**
   * Update the profile UI with current stats
   */
  async updateProfileUI() {
    if (!this.isLoggedIn()) return;

    const stats = await this.getProfileStats();

    // Update stat values
    const citiesEl = document.getElementById('profile-cities');
    const countriesEl = document.getElementById('profile-countries');
    const distanceEl = document.getElementById('profile-distance');
    const avgEfficiencyEl = document.getElementById('profile-avg-efficiency');
    const journeyRoundsEl = document.getElementById('journey-rounds');
    const usernameEl = document.getElementById('profile-username');
    const statusBadge = document.getElementById('profile-status-badge');
    const statusText = document.getElementById('profile-status');
    const removeAdsBtn = document.getElementById('remove-ads-btn');

    if (citiesEl) citiesEl.textContent = stats.cities;
    if (countriesEl) countriesEl.textContent = stats.countries;
    if (distanceEl) {
      distanceEl.innerHTML = `${stats.distance}<span class="stat-unit">km</span>`;
    }
    if (avgEfficiencyEl) {
      avgEfficiencyEl.innerHTML = `${stats.avgEfficiency}<span class="stat-unit">%</span>`;
    }
    if (journeyRoundsEl) {
      journeyRoundsEl.textContent = `${stats.totalRounds} round${stats.totalRounds !== 1 ? 's' : ''}`;
    }
    if (usernameEl && this.currentProfile) {
      usernameEl.textContent = this.currentProfile.username;
    }

    // Update premium status badge
    const isPremium = this.hasPurchased();
    if (statusBadge) {
      statusBadge.classList.toggle('premium', isPremium);
    }
    if (statusText) {
      statusText.textContent = isPremium ? 'Pro' : 'Free';
    }
    if (removeAdsBtn) {
      removeAdsBtn.style.display = isPremium ? 'none' : 'flex';
    }

    // Update stat bar fill percentages (visual flair)
    const cityBar = document.querySelector('[data-stat="cities"] .stat-bar-fill');
    const regionBar = document.querySelector('[data-stat="regions"] .stat-bar-fill');
    const distanceBar = document.querySelector('[data-stat="distance"] .stat-bar-fill');
    const efficiencyBar = document.querySelector('[data-stat="efficiency"] .stat-bar-fill');

    if (cityBar) cityBar.style.setProperty('--fill-percent', `${Math.min(100, stats.cities * 10)}%`);
    if (regionBar) regionBar.style.setProperty('--fill-percent', `${Math.min(100, stats.countries * 20)}%`);
    if (distanceBar) distanceBar.style.setProperty('--fill-percent', `${Math.min(100, stats.distance / 10)}%`);
    if (efficiencyBar) efficiencyBar.style.setProperty('--fill-percent', `${stats.avgEfficiency}%`);

    // Update navigation log with visited locations
    this.renderNavigationLog(stats.locations);

    console.log('[Auth] Profile UI updated:', stats);
  },

  /**
   * Show the full-screen animated journey map
   * Zooms from current location to world view with pin drops
   */
  async showJourneyAnimation() {
    const stats = await this.getProfileStats();
    if (stats.locations.length === 0) {
      console.log('[Auth] No locations to show in journey animation');
      return;
    }

    // Create fullscreen overlay
    const overlay = document.createElement('div');
    overlay.id = 'journey-animation-overlay';
    overlay.innerHTML = `
      <canvas id="journey-animation-canvas"></canvas>
      <div class="journey-animation-header">
        <span class="journey-title">Your Journey</span>
        <span class="journey-stats">${stats.cities} cities • ${stats.countries} regions • ${stats.distance}km drawn</span>
      </div>
      <button class="journey-close-btn" id="journey-close-btn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M18 6L6 18M6 6l12 12"/>
        </svg>
      </button>
    `;

    document.body.appendChild(overlay);

    // Set up canvas
    const canvas = document.getElementById('journey-animation-canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth * 2;
    canvas.height = window.innerHeight * 2;

    // Close button
    document.getElementById('journey-close-btn').addEventListener('click', () => {
      overlay.classList.add('fade-out');
      setTimeout(() => overlay.remove(), 300);
    });

    // Animation state
    const locations = stats.locations;
    let animationPhase = 'zoom-out'; // zoom-out, pin-drop, idle
    let progress = 0;
    let droppedPins = 0;
    const pinDropDelay = 150;
    const zoomDuration = 1500;
    const startTime = Date.now();

    // Calculate world bounds
    const worldBounds = {
      minLat: -60,
      maxLat: 75,
      minLng: -170,
      maxLng: 170
    };

    // Current view bounds (start from recent location)
    const recentLoc = locations[locations.length - 1];
    let currentBounds = {
      minLat: recentLoc.lat - 2,
      maxLat: recentLoc.lat + 2,
      minLng: recentLoc.lng - 4,
      maxLng: recentLoc.lng + 4
    };

    // Easing function
    const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
    const easeOutElastic = t => {
      const c4 = (2 * Math.PI) / 3;
      return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
    };

    // Draw function
    const draw = () => {
      const width = canvas.width;
      const height = canvas.height;
      const elapsed = Date.now() - startTime;

      // Clear
      ctx.fillStyle = '#0d0a14';
      ctx.fillRect(0, 0, width, height);

      // Calculate current bounds based on animation phase
      if (animationPhase === 'zoom-out') {
        progress = Math.min(1, elapsed / zoomDuration);
        const t = easeOutCubic(progress);

        currentBounds = {
          minLat: recentLoc.lat - 2 + (worldBounds.minLat - (recentLoc.lat - 2)) * t,
          maxLat: recentLoc.lat + 2 + (worldBounds.maxLat - (recentLoc.lat + 2)) * t,
          minLng: recentLoc.lng - 4 + (worldBounds.minLng - (recentLoc.lng - 4)) * t,
          maxLng: recentLoc.lng + 4 + (worldBounds.maxLng - (recentLoc.lng + 4)) * t
        };

        if (progress >= 1) {
          animationPhase = 'pin-drop';
          progress = 0;
        }
      }

      // Convert lat/lng to canvas coords
      const toCanvas = (lat, lng) => {
        const x = ((lng - currentBounds.minLng) / (currentBounds.maxLng - currentBounds.minLng)) * width;
        const y = ((currentBounds.maxLat - lat) / (currentBounds.maxLat - currentBounds.minLat)) * height;
        return { x, y };
      };

      // Draw subtle grid
      ctx.strokeStyle = 'rgba(65, 217, 217, 0.05)';
      ctx.lineWidth = 1;
      for (let lat = -60; lat <= 80; lat += 20) {
        const start = toCanvas(lat, -180);
        const end = toCanvas(lat, 180);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      }
      for (let lng = -180; lng <= 180; lng += 30) {
        const start = toCanvas(-60, lng);
        const end = toCanvas(80, lng);
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      }

      // Draw connections
      if (locations.length > 1 && animationPhase !== 'zoom-out') {
        ctx.strokeStyle = 'rgba(65, 217, 217, 0.2)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 8]);
        ctx.beginPath();
        locations.forEach((loc, i) => {
          if (i >= droppedPins) return;
          const { x, y } = toCanvas(loc.lat, loc.lng);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw pins
      const pinsToDraw = animationPhase === 'zoom-out' ? locations.length :
                        animationPhase === 'pin-drop' ? droppedPins : locations.length;

      locations.forEach((loc, i) => {
        if (i >= pinsToDraw) return;

        const { x, y } = toCanvas(loc.lat, loc.lng);
        const isRecent = i === locations.length - 1;
        const pinAge = animationPhase === 'pin-drop' && i === droppedPins - 1 ?
                      (Date.now() - startTime - zoomDuration - (i * pinDropDelay)) : 1000;
        const pinScale = Math.min(1, pinAge / 200);
        const bounce = easeOutElastic(pinScale);

        // Glow
        const glowSize = 30 * bounce;
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, glowSize);
        gradient.addColorStop(0, isRecent ? 'rgba(255, 107, 157, 0.5)' : 'rgba(65, 217, 217, 0.4)');
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, glowSize, 0, Math.PI * 2);
        ctx.fill();

        // Pin
        const pinSize = 8 * bounce;
        ctx.fillStyle = isRecent ? '#ff6b9d' : '#41d9d9';
        ctx.beginPath();
        ctx.arc(x, y, pinSize, 0, Math.PI * 2);
        ctx.fill();

        // Border
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
      });

      // Handle pin drop animation
      if (animationPhase === 'pin-drop') {
        const pinDropElapsed = elapsed - zoomDuration;
        const expectedPins = Math.floor(pinDropElapsed / pinDropDelay) + 1;
        if (droppedPins < expectedPins && droppedPins < locations.length) {
          droppedPins = Math.min(expectedPins, locations.length);
        }
        if (droppedPins >= locations.length) {
          animationPhase = 'idle';
        }
      }

      // Continue animation
      if (animationPhase !== 'idle' || elapsed < zoomDuration + (locations.length * pinDropDelay) + 500) {
        requestAnimationFrame(draw);
      }
    };

    // Start animation
    requestAnimationFrame(draw);
  },

  /**
   * Render the navigation log with visited locations
   * Shows up to 25 locations in a scrollable list
   * @param {Array} locations - Array of {lat, lng, name} objects
   */
  renderNavigationLog(locations) {
    const listContainer = document.getElementById('nav-log-list');
    if (!listContainer) return;

    // Clear existing content
    listContainer.innerHTML = '';

    // If no locations, show empty state
    if (!locations || locations.length === 0) {
      listContainer.innerHTML = `
        <div class="nav-log-empty">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1">
            <circle cx="12" cy="12" r="10" stroke-dasharray="2 2"/>
            <circle cx="12" cy="12" r="2"/>
            <path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>
          </svg>
          <span>No navigation data yet</span>
        </div>
      `;
      return;
    }

    // Dedupe locations by name (keep most recent)
    const uniqueLocations = [];
    const seenNames = new Set();

    // Reverse to process most recent first, then reverse back
    for (let i = locations.length - 1; i >= 0; i--) {
      const loc = locations[i];
      const key = loc.name || `${loc.lat.toFixed(2)},${loc.lng.toFixed(2)}`;
      if (!seenNames.has(key)) {
        seenNames.add(key);
        uniqueLocations.unshift(loc);
      }
    }

    // Limit to 25 most recent unique locations (reversed so most recent is first)
    const displayLocations = uniqueLocations.slice(-25).reverse();

    // Create entries for each location
    displayLocations.forEach((loc) => {
      const entry = document.createElement('div');
      entry.className = 'nav-log-entry';

      // Format coordinates nicely
      const latDir = loc.lat >= 0 ? 'N' : 'S';
      const lngDir = loc.lng >= 0 ? 'E' : 'W';
      const latFormatted = Math.abs(loc.lat).toFixed(3);
      const lngFormatted = Math.abs(loc.lng).toFixed(3);

      // Use location name or "Unknown Location" (safe DOM textContent prevents XSS)
      const displayName = loc.name && loc.name !== 'Unknown' ? String(loc.name) : 'Unknown Location';

      const markerEl = document.createElement('div');
      markerEl.className = 'entry-marker';

      const infoEl = document.createElement('div');
      infoEl.className = 'entry-info';

      const nameEl = document.createElement('div');
      nameEl.className = 'entry-name';
      nameEl.textContent = displayName;

      const coordsEl = document.createElement('div');
      coordsEl.className = 'entry-coords';
      coordsEl.textContent = `${latFormatted}°${latDir} ${lngFormatted}°${lngDir}`;

      infoEl.appendChild(nameEl);
      infoEl.appendChild(coordsEl);
      entry.appendChild(markerEl);
      entry.appendChild(infoEl);

      listContainer.appendChild(entry);
    });
  },
};

// Expose globally on window for scripts/modules accessing window.PathfindrAuth
if (typeof window !== 'undefined') {
  window.PathfindrAuth = PathfindrAuth;
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = PathfindrAuth;
}
