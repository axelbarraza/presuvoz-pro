/**
 * PresuVoz Pro — Gestor de Cuentas, Equipos y SHA-256 Puro (file:// y https://)
 * Aislamiento real por tenantSlug para cuentas independientes y colaboración por equipo.
 */

(function (PV) {
  'use strict';

  const USERS_KEY = 'presuvoz_auth_users_v1';
  const SESSION_KEY = 'presuvoz_auth_session_v1';

  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str));
    }
    const encoded = unescape(encodeURIComponent(String(str)));
    const arr = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) {
      arr[i] = encoded.charCodeAt(i);
    }
    return arr;
  }

  function rotr(x, n) {
    return (x >>> n) | (x << (32 - n));
  }

  function sha256(message) {
    const bytes = utf8Bytes(message);
    const bitLen = bytes.length * 8;
    const withOne = bytes.length + 1;
    const padLen = (64 - ((withOne + 8) % 64)) % 64;
    const totalLen = withOne + padLen + 8;
    const padded = new Uint8Array(totalLen);
    padded.set(bytes, 0);
    padded[bytes.length] = 0x80;

    const view = new DataView(padded.buffer);
    const highBits = Math.floor(bitLen / 0x100000000);
    const lowBits = bitLen >>> 0;
    view.setUint32(totalLen - 8, highBits, false);
    view.setUint32(totalLen - 4, lowBits, false);

    let h0 = 0x6a09e667;
    let h1 = 0xbb67ae85;
    let h2 = 0x3c6ef372;
    let h3 = 0xa54ff53a;
    let h4 = 0x510e527f;
    let h5 = 0x9b05688c;
    let h6 = 0x1f83d9ab;
    let h7 = 0x5be0cd19;

    const w = new Uint32Array(64);
    for (let offset = 0; offset < totalLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      h0 = (h0 + a) >>> 0;
      h1 = (h1 + b) >>> 0;
      h2 = (h2 + c) >>> 0;
      h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0;
      h5 = (h5 + f) >>> 0;
      h6 = (h6 + g) >>> 0;
      h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((val) => val.toString(16).padStart(8, '0'))
      .join('');
  }

  function randomSaltHex(lenBytes = 12) {
    const arr = new Uint8Array(lenBytes);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
    } else {
      for (let i = 0; i < lenBytes; i++) {
        arr[i] = Math.floor(Math.random() * 256);
      }
    }
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function slugify(str) {
    return String(str || 'taller')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'taller';
  }

  function makeId() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'u-' + Date.now().toString(36) + '-' + randomSaltHex(4);
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  class AuthManager {
    constructor() {
      this.prefillEmail = '';
      if (typeof window !== 'undefined' && window.location) {
        const sp = new URLSearchParams(window.location.search);
        const em = sp.get('email');
        if (em && em.includes('@')) {
          this.prefillEmail = normalizeEmail(em);
        }
      }
    }

    _readUsers() {
      try {
        const raw = PV.Storage.get(USERS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    _writeUsers(users) {
      PV.Storage.set(USERS_KEY, JSON.stringify(users));
    }

    getSession() {
      try {
        const raw = PV.Storage.get(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && parsed.email && parsed.tenantSlug ? parsed : null;
      } catch (_) {
        return null;
      }
    }

    _saveSession(user, extra = {}) {
      const session = {
        userId: user.id,
        email: user.email,
        name: user.name,
        role: user.role || 'Admin',
        workshopName: user.workshopName,
        city: user.city || '',
        whatsapp: user.whatsapp || '',
        tenantSlug: user.tenantSlug,
        supabaseAccessToken: extra.supabaseAccessToken || ''
      };
      PV.Storage.set(SESSION_KEY, JSON.stringify(session));
      return session;
    }

    _uniqueTenantSlug(workshopName, email) {
      const users = this._readUsers();
      const base = slugify(workshopName || email.split('@')[0] || 'taller');
      const taken = users.some((u) => u.tenantSlug === base);
      if (!taken) return base;
      const suffix = sha256(email + ':' + Date.now()).slice(0, 5);
      return `${base}-${suffix}`;
    }

    async register({ name, email, password, workshopName, city = '', whatsapp = '', sbUrl = '', sbKey = '' }) {
      const cleanEmail = normalizeEmail(email);
      const cleanName = String(name || '').trim();
      const cleanWorkshop = String(workshopName || '').trim() || cleanName || 'Mi Taller';
      const cleanPassword = String(password || '');

      if (!cleanName) throw new Error('Ingresá tu nombre completo.');
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Ingresá un email válido.');
      }
      if (cleanPassword.length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres.');
      }

      const users = this._readUsers();
      if (users.some((u) => normalizeEmail(u.email) === cleanEmail)) {
        throw new Error('Ese email ya está registrado. Probá iniciar sesión.');
      }

      const tenantSlug = this._uniqueTenantSlug(cleanWorkshop, cleanEmail);
      const salt = randomSaltHex(12);
      const passwordHash = sha256(`${salt}:${cleanPassword}`);

      const newUser = {
        id: makeId(),
        email: cleanEmail,
        name: cleanName,
        role: 'Admin',
        workshopName: cleanWorkshop,
        city: String(city || '').trim(),
        whatsapp: String(whatsapp || '').trim(),
        tenantSlug,
        salt,
        passwordHash,
        active: true,
        createdAt: new Date().toISOString()
      };

      users.push(newUser);
      this._writeUsers(users);

      let accessToken = '';
      if (sbUrl && sbKey && navigator.onLine) {
        try {
          const signupRes = await this._supabaseAuthFetch(sbUrl, sbKey, 'signup', {
            email: cleanEmail,
            password: cleanPassword,
            data: {
              name: cleanName,
              workshop_name: cleanWorkshop,
              city: newUser.city,
              whatsapp: newUser.whatsapp,
              tenant_slug: tenantSlug,
              role: 'Admin'
            }
          });
          accessToken = signupRes?.access_token || '';
          await this._syncAppUserRow(sbUrl, sbKey, newUser);
        } catch (err) {
          console.warn('Registro Supabase opcional omitido (cuenta activa localmente):', err);
        }
      }

      const session = this._saveSession(newUser, { supabaseAccessToken: accessToken });
      return { user: newUser, session };
    }

    async login({ email, password, sbUrl = '', sbKey = '' }) {
      const cleanEmail = normalizeEmail(email);
      const cleanPassword = String(password || '');

      if (!cleanEmail || !cleanPassword) {
        throw new Error('Completá email y contraseña.');
      }

      const users = this._readUsers();
      let localUser = users.find((u) => normalizeEmail(u.email) === cleanEmail);
      let accessToken = '';

      if (sbUrl && sbKey && navigator.onLine) {
        try {
          const authData = await this._supabaseAuthFetch(sbUrl, sbKey, 'token?grant_type=password', {
            email: cleanEmail,
            password: cleanPassword
          });
          if (authData && authData.user) {
            accessToken = authData.access_token || '';
            const meta = authData.user.user_metadata || {};
            if (!localUser) {
              const salt = randomSaltHex(12);
              localUser = {
                id: authData.user.id || makeId(),
                email: cleanEmail,
                name: meta.name || cleanEmail.split('@')[0],
                role: meta.role || 'Admin',
                workshopName: meta.workshop_name || 'Mi Taller',
                city: meta.city || '',
                whatsapp: meta.whatsapp || '',
                tenantSlug: meta.tenant_slug || slugify(meta.workshop_name || cleanEmail),
                salt,
                passwordHash: sha256(`${salt}:${cleanPassword}`),
                active: true,
                createdAt: new Date().toISOString()
              };
              users.push(localUser);
              this._writeUsers(users);
            }
            const session = this._saveSession(localUser, { supabaseAccessToken: accessToken });
            return { user: localUser, session };
          }
        } catch (err) {
          // Si falló Supabase y tampoco existe usuario local, propagar error claro
          if (!localUser) {
            console.warn('Login Supabase falló:', err);
          }
        }
      }

      if (!localUser) {
        throw new Error('No encontramos una cuenta con ese email.');
      }
      if (localUser.active === false) {
        throw new Error('Este usuario fue desactivado por el administrador del taller.');
      }

      const checkHash = sha256(`${localUser.salt}:${cleanPassword}`);
      if (checkHash !== localUser.passwordHash) {
        throw new Error('Contraseña incorrecta.');
      }

      const session = this._saveSession(localUser, { supabaseAccessToken: accessToken });
      return { user: localUser, session };
    }

    logout() {
      PV.Storage.remove(SESSION_KEY);
    }

    listTeamMembers(tenantSlug) {
      if (!tenantSlug) return [];
      return this._readUsers()
        .filter((u) => u.tenantSlug === tenantSlug)
        .map((u) => ({
          id: u.id,
          email: u.email,
          name: u.name,
          role: u.role || 'Vendedor',
          tenantSlug: u.tenantSlug,
          active: u.active !== false,
          createdAt: u.createdAt
        }));
    }

    async addTeamMember({ tenantSlug, workshopName, city = '', whatsapp = '', name, email, password, role = 'Vendedor', sbUrl = '', sbKey = '' }) {
      if (!tenantSlug) {
        throw new Error('Iniciá sesión en tu cuenta antes de agregar usuarios del equipo.');
      }
      const cleanName = String(name || '').trim();
      const cleanEmail = normalizeEmail(email);
      const cleanPass = String(password || '');
      const validRole = ['Admin', 'Vendedor', 'Taller'].includes(role) ? role : 'Vendedor';

      if (!cleanName) throw new Error('Ingresá el nombre del colaborador.');
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Ingresá un email válido para el colaborador.');
      }
      if (cleanPass.length < 6) {
        throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
      }

      const users = this._readUsers();
      if (users.some((u) => normalizeEmail(u.email) === cleanEmail)) {
        throw new Error('Ese email ya pertenece a una cuenta existente.');
      }

      const salt = randomSaltHex(12);
      const member = {
        id: makeId(),
        email: cleanEmail,
        name: cleanName,
        role: validRole,
        workshopName: workshopName || 'Taller',
        city,
        whatsapp,
        tenantSlug,
        salt,
        passwordHash: sha256(`${salt}:${cleanPass}`),
        active: true,
        createdAt: new Date().toISOString()
      };

      users.push(member);
      this._writeUsers(users);

      if (sbUrl && sbKey && navigator.onLine) {
        try {
          await this._syncAppUserRow(sbUrl, sbKey, member);
        } catch (err) {
          console.warn('No se pudo sincronizar colaborador a Supabase:', err);
        }
      }

      return member;
    }

    async removeTeamMember(userId, { tenantSlug, sbUrl = '', sbKey = '' } = {}) {
      const session = this.getSession();
      if (session && session.userId === userId) {
        throw new Error('No podés eliminar tu propia cuenta mientras estás conectado.');
      }

      const users = this._readUsers();
      const target = users.find((u) => u.id === userId && (!tenantSlug || u.tenantSlug === tenantSlug));
      if (!target) return this.listTeamMembers(tenantSlug);

      const next = users.filter((u) => u.id !== userId);
      this._writeUsers(next);

      if (sbUrl && sbKey && navigator.onLine && tenantSlug) {
        try {
          const baseUrl = sbUrl.replace(/\/+$/, '');
          await fetch(`${baseUrl}/rest/v1/app_users?email=eq.${encodeURIComponent(target.email)}&tenant_slug=eq.${encodeURIComponent(tenantSlug)}`, {
            method: 'DELETE',
            headers: {
              apikey: sbKey,
              Authorization: `Bearer ${sbKey}`
            }
          });
        } catch (_) {}
      }

      return this.listTeamMembers(tenantSlug);
    }

    async _supabaseAuthFetch(sbUrl, sbKey, endpoint, body) {
      const baseUrl = sbUrl.replace(/\/+$/, '');
      const res = await fetch(`${baseUrl}/auth/v1/${endpoint}`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => '');
        throw new Error(`Supabase Auth ${res.status}: ${txt}`);
      }
      return res.json();
    }

    async _syncAppUserRow(sbUrl, sbKey, user) {
      const baseUrl = sbUrl.replace(/\/+$/, '');
      // Garantizar tenant padre antes de insertar app_users
      await fetch(`${baseUrl}/rest/v1/tenants?on_conflict=slug`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          slug: user.tenantSlug,
          name: user.workshopName,
          city: user.city || '',
          whatsapp: user.whatsapp || ''
        })
      });

      await fetch(`${baseUrl}/rest/v1/app_users?on_conflict=tenant_slug,email`, {
        method: 'POST',
        headers: {
          apikey: sbKey,
          Authorization: `Bearer ${sbKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates,return=minimal'
        },
        body: JSON.stringify({
          tenant_slug: user.tenantSlug,
          email: user.email,
          name: user.name,
          role: user.role,
          password_hash: `${user.salt}$${user.passwordHash}`,
          active: true
        })
      });
    }
  }

  PV.sha256 = sha256;
  PV.AuthManager = AuthManager;
})(window.PresuVoz = window.PresuVoz || {});
