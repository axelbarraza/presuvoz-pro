/**
 * PresuVoz Pro — Adaptador Multi-Tenant + Persistencia Local / Supabase REST API
 * Soporta personalización por URL (?n, ?c, ?wa, ?alias, ?cur, ?lic, ?cfg, ?sb_url, ?sb_key),
 * aislamiento por cuenta de usuario (tenantSlug) y sincronización opcional vía Supabase REST.
 */

(function (PV) {
  'use strict';

  const { DEFAULT_SETTINGS, CURRENCY_PRESETS } = PV.BOM;

  function slugify(str) {
    return String(str || 'default')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'default';
  }

  function decodeBase64UrlJson(token) {
    if (!token) return null;
    try {
      let b64 = String(token).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4 !== 0) b64 += '=';
      const binary = atob(b64);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      const jsonStr = new TextDecoder().decode(bytes);
      const parsed = JSON.parse(jsonStr);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (err) {
      console.warn('No se pudo decodificar cfg base64url:', err);
      return null;
    }
  }

  function encodeBase64UrlJson(obj) {
    const jsonStr = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(jsonStr);
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function generateUuid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'pv-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  class CloudAdapter {
    constructor() {
      this.guestTenantSlug = 'default';
      this.tenantSlug = 'default';
      this.urlOverrides = {};
      this.accountDefaults = null;
      this.isDemoPreview = false;
      this.syncStatus = 'local'; // 'local' | 'synced' | 'offline' | 'error'
      this.tenantSyncedRemote = false;
      this.settings = { ...DEFAULT_SETTINGS, accentColor: '#8B5A2B' };
      this._parseUrlParams();
    }

    _parseUrlParams() {
      if (typeof window === 'undefined' || !window.location) return;
      const sp = new URLSearchParams(window.location.search);

      const n = sp.get('n');
      const c = sp.get('c');
      const wa = sp.get('wa');
      const alias = sp.get('alias');
      const cur = sp.get('cur');
      const lic = sp.get('lic');
      const cfgRaw = sp.get('cfg');
      const sbUrl = sp.get('sb_url');
      const sbKey = sp.get('sb_key');

      this.isDemoPreview = Boolean(n && n.trim() && (!lic || !lic.trim()));

      const overrides = {};
      if (n) overrides.nombreTaller = n;
      if (c) overrides.ciudad = c;
      if (wa) overrides.whatsapp = wa;
      if (alias) overrides.aliasPago = alias;
      if (cur && CURRENCY_PRESETS[cur.toUpperCase()]) {
        Object.assign(overrides, CURRENCY_PRESETS[cur.toUpperCase()]);
      }
      if (lic) overrides.licencia = lic;
      if (sbUrl) overrides.sbUrl = sbUrl.replace(/\/+$/, '');
      if (sbKey) overrides.sbKey = sbKey;

      if (cfgRaw) {
        const cfg = decodeBase64UrlJson(cfgRaw);
        if (cfg) {
          if (typeof cfg.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(cfg.accentColor)) {
            overrides.accentColor = cfg.accentColor;
          }
          if (Number.isFinite(Number(cfg.laborRate))) overrides.valorHoraTaller = Number(cfg.laborRate);
          if (Number.isFinite(Number(cfg.marginPct))) overrides.margenPct = Number(cfg.marginPct);
          if (Number.isFinite(Number(cfg.depositPct))) overrides.senaPct = Number(cfg.depositPct);
          if (Number.isFinite(Number(cfg.melaminePrice))) overrides.placa18Precio = Number(cfg.melaminePrice);
          if (typeof cfg.pdfTerms === 'string' && cfg.pdfTerms.trim()) overrides.condiciones = cfg.pdfTerms.trim();

          const directKeys = [
            'mdf3Precio', 'tapacantoMetro', 'bisagraPrecio', 'correderaParPrecio',
            'tiradorPrecio', 'mesadaM2Precio', 'hierroEstructuraPrecio', 'barralPrecio',
            'kitCorredizoPrecio', 'desperdicioPct', 'validezDias', 'moneda', 'ciudad',
            'whatsapp', 'aliasPago', 'nombreTaller'
          ];
          for (const k of directKeys) {
            if (cfg[k] !== undefined && cfg[k] !== null && cfg[k] !== '') {
              overrides[k] = cfg[k];
            }
          }
        }
      }

      this.urlOverrides = overrides;
      this.guestTenantSlug = slugify(overrides.nombreTaller || 'default');
      this.tenantSlug = this.guestTenantSlug;
    }

    setActiveSession(session) {
      this.tenantSyncedRemote = false;
      if (session && session.tenantSlug) {
        this.tenantSlug = session.tenantSlug;
        this.accountDefaults = {
          nombreTaller: session.workshopName || 'Mi Taller',
          ciudad: session.city || '',
          whatsapp: session.whatsapp || ''
        };
      } else {
        this.tenantSlug = this.guestTenantSlug;
        this.accountDefaults = null;
      }
    }

    _storageKey(suffix) {
      return `presuvoz_${this.tenantSlug}_${suffix}`;
    }

    hasSupabase() {
      return Boolean(this.settings.sbUrl && this.settings.sbKey);
    }

    async loadSettings() {
      let saved = null;
      try {
        const raw = PV.Storage.get(this._storageKey('settings'));
        if (raw) saved = JSON.parse(raw);
      } catch (_) {}

      if (this.accountDefaults) {
        // Cuenta autenticada: su propio espacio aislado (mantiene sbUrl/sbKey de URL si aún no configuró propios)
        const baseCloud = {
          sbUrl: this.urlOverrides.sbUrl || '',
          sbKey: this.urlOverrides.sbKey || ''
        };
        this.settings = {
          ...DEFAULT_SETTINGS,
          accentColor: '#8B5A2B',
          ...baseCloud,
          ...this.accountDefaults,
          ...(saved || {})
        };
      } else {
        // Modo demo / invitado: aplica overrides de URL sobre guardado local
        this.settings = {
          ...DEFAULT_SETTINGS,
          accentColor: '#8B5A2B',
          ...(saved || {}),
          ...this.urlOverrides
        };
      }

      if (this.hasSupabase() && navigator.onLine) {
        try {
          const remote = await this._supabaseFetch(
            `tenants?slug=eq.${encodeURIComponent(this.tenantSlug)}&select=*&limit=1`
          );
          if (Array.isArray(remote) && remote.length > 0 && remote[0].config) {
            this.settings = {
              ...this.settings,
              ...remote[0].config,
              ...(this.accountDefaults ? {} : this.urlOverrides)
            };
            this.tenantSyncedRemote = true;
            this.syncStatus = 'synced';
          }
        } catch (err) {
          this.syncStatus = navigator.onLine ? 'error' : 'offline';
        }
      } else {
        this.syncStatus = this.hasSupabase() ? 'offline' : 'local';
      }

      PV.Storage.set(this._storageKey('settings'), JSON.stringify(this.settings));
      return this.settings;
    }

    async _upsertTenantRemote() {
      await this._supabaseFetch('tenants?on_conflict=slug', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          slug: this.tenantSlug,
          name: this.settings.nombreTaller,
          city: this.settings.ciudad,
          whatsapp: this.settings.whatsapp,
          alias_pago: this.settings.aliasPago,
          currency: this.settings.moneda,
          license_token: this.settings.licencia,
          config: {
            accentColor: this.settings.accentColor,
            placa18Precio: this.settings.placa18Precio,
            mdf3Precio: this.settings.mdf3Precio,
            tapacantoMetro: this.settings.tapacantoMetro,
            bisagraPrecio: this.settings.bisagraPrecio,
            correderaParPrecio: this.settings.correderaParPrecio,
            tiradorPrecio: this.settings.tiradorPrecio,
            mesadaM2Precio: this.settings.mesadaM2Precio,
            hierroEstructuraPrecio: this.settings.hierroEstructuraPrecio,
            barralPrecio: this.settings.barralPrecio,
            kitCorredizoPrecio: this.settings.kitCorredizoPrecio,
            valorHoraTaller: this.settings.valorHoraTaller,
            desperdicioPct: this.settings.desperdicioPct,
            margenPct: this.settings.margenPct,
            senaPct: this.settings.senaPct,
            validezDias: this.settings.validezDias,
            condiciones: this.settings.condiciones,
            logoDataUrl: this.settings.logoDataUrl || ''
          },
          updated_at: new Date().toISOString()
        })
      });
      this.tenantSyncedRemote = true;
    }

    async saveSettings(nextSettings) {
      this.settings = { ...this.settings, ...nextSettings };
      PV.Storage.set(this._storageKey('settings'), JSON.stringify(this.settings));

      if (this.hasSupabase()) {
        if (!navigator.onLine) {
          this.syncStatus = 'offline';
          return { settings: this.settings, status: this.syncStatus };
        }
        try {
          await this._upsertTenantRemote();
          this.syncStatus = 'synced';
        } catch (err) {
          console.warn('Error sincronizando tenant en Supabase:', err);
          this.syncStatus = 'error';
        }
      } else {
        this.syncStatus = 'local';
      }

      return { settings: this.settings, status: this.syncStatus };
    }

    loadDraft() {
      try {
        const raw = PV.Storage.get(this._storageKey('draft'));
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }

    saveDraft(draft) {
      PV.Storage.set(this._storageKey('draft'), JSON.stringify(draft));
    }

    _readLocalQuotes() {
      try {
        const raw = PV.Storage.get(this._storageKey('quotes'));
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    _writeLocalQuotes(quotes) {
      PV.Storage.set(this._storageKey('quotes'), JSON.stringify(quotes));
    }

    async listQuotes() {
      const localQuotes = this._readLocalQuotes();

      if (this.hasSupabase() && navigator.onLine) {
        try {
          const remote = await this._supabaseFetch(
            `quotes?tenant_slug=eq.${encodeURIComponent(this.tenantSlug)}&select=*&order=created_at.desc&limit=100`
          );
          if (Array.isArray(remote)) {
            this._writeLocalQuotes(remote);
            this.syncStatus = 'synced';
            return remote;
          }
        } catch (err) {
          console.warn('Usando historial local (Supabase no respondió):', err);
          this.syncStatus = 'error';
        }
      }
      return localQuotes;
    }

    async saveQuote(quotePayload) {
      const now = new Date().toISOString();
      const record = {
        id: quotePayload.id || generateUuid(),
        tenant_slug: this.tenantSlug,
        quote_number: quotePayload.quote_number,
        client_name: quotePayload.client_name || 'Cliente',
        client_phone: quotePayload.client_phone || '',
        template: quotePayload.params.template,
        params: quotePayload.params,
        bom_summary: quotePayload.bom_summary || {},
        total_amount: quotePayload.total_amount,
        currency: quotePayload.currency || this.settings.moneda,
        status: quotePayload.status || 'borrador',
        notes: quotePayload.notes || '',
        created_at: quotePayload.created_at || now,
        updated_at: now
      };

      const existing = this._readLocalQuotes();
      const idx = existing.findIndex((q) => q.id === record.id);
      if (idx >= 0) {
        existing[idx] = record;
      } else {
        existing.unshift(record);
      }
      this._writeLocalQuotes(existing);

      if (this.hasSupabase() && navigator.onLine) {
        try {
          if (!this.tenantSyncedRemote) {
            await this._upsertTenantRemote();
          }
          await this._supabaseFetch('quotes?on_conflict=id', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify(record)
          });
          this.syncStatus = 'synced';
        } catch (err) {
          console.warn('Presupuesto guardado offline (error Supabase):', err);
          this.syncStatus = 'error';
        }
      }

      return record;
    }

    async updateQuoteStatus(id, status) {
      const quotes = this._readLocalQuotes();
      const target = quotes.find((q) => q.id === id);
      if (!target) return null;
      target.status = status;
      target.updated_at = new Date().toISOString();
      this._writeLocalQuotes(quotes);

      if (this.hasSupabase() && navigator.onLine) {
        try {
          await this._supabaseFetch(`quotes?id=eq.${encodeURIComponent(id)}&tenant_slug=eq.${encodeURIComponent(this.tenantSlug)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status, updated_at: target.updated_at })
          });
          this.syncStatus = 'synced';
        } catch (_) {
          this.syncStatus = 'error';
        }
      }
      return target;
    }

    async deleteQuote(id) {
      const filtered = this._readLocalQuotes().filter((q) => q.id !== id);
      this._writeLocalQuotes(filtered);

      if (this.hasSupabase() && navigator.onLine) {
        try {
          await this._supabaseFetch(`quotes?id=eq.${encodeURIComponent(id)}&tenant_slug=eq.${encodeURIComponent(this.tenantSlug)}`, {
            method: 'DELETE'
          });
          this.syncStatus = 'synced';
        } catch (_) {
          this.syncStatus = 'error';
        }
      }
      return filtered;
    }

    generateTenantShareUrl(settings = this.settings) {
      const base = window.location.origin === 'null'
        ? window.location.href.split('?')[0]
        : (window.location.origin + window.location.pathname);
      const sp = new URLSearchParams();
      if (settings.nombreTaller) sp.set('n', settings.nombreTaller);
      if (settings.ciudad) sp.set('c', settings.ciudad);
      if (settings.whatsapp) sp.set('wa', settings.whatsapp);
      if (settings.aliasPago) sp.set('alias', settings.aliasPago);
      if (settings.moneda) sp.set('cur', settings.moneda);
      if (settings.licencia) sp.set('lic', settings.licencia);

      const cfgPayload = {
        accentColor: settings.accentColor || '#8B5A2B',
        laborRate: Number(settings.valorHoraTaller),
        marginPct: Number(settings.margenPct),
        depositPct: Number(settings.senaPct),
        melaminePrice: Number(settings.placa18Precio),
        pdfTerms: settings.condiciones
      };
      sp.set('cfg', encodeBase64UrlJson(cfgPayload));

      if (settings.sbUrl) sp.set('sb_url', settings.sbUrl);
      if (settings.sbKey) sp.set('sb_key', settings.sbKey);

      return `${base}?${sp.toString()}`;
    }

    async _supabaseFetch(path, options = {}) {
      const baseUrl = this.settings.sbUrl.replace(/\/+$/, '');
      const url = `${baseUrl}/rest/v1/${path}`;
      const headers = {
        apikey: this.settings.sbKey,
        Authorization: `Bearer ${this.settings.sbKey}`,
        'Content-Type': 'application/json',
        ...(options.headers || {})
      };
      const res = await fetch(url, { ...options, headers });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Supabase HTTP ${res.status}: ${txt}`);
      }
      if (res.status === 204) return null;
      const text = await res.text();
      return text ? JSON.parse(text) : null;
    }
  }

  PV.slugify = slugify;
  PV.CloudAdapter = CloudAdapter;
})(window.PresuVoz = window.PresuVoz || {});
