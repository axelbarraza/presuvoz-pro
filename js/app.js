/**
 * PresuVoz Pro — Orquestador Principal (IIFE Clásico Cero-CORS)
 */

(function (PV) {
  'use strict';

  const {
    TEMPLATES,
    FINISHES,
    CURRENCY_PRESETS,
    clampParams,
    calculateBOM,
    formatMoney
  } = PV.BOM;
  const { parseVoiceCommand, VoiceController } = PV.Voice;
  const {
    exportQuotePDF,
    buildWhatsAppQuoteMessage,
    buildWhatsAppFollowupMessage,
    openWhatsApp
  } = PV.PDF;

  const STATUS_LABELS = {
    borrador: 'Borrador',
    enviado: 'Enviado',
    aprobado: 'Aprobado',
    perdido: 'Perdido'
  };

  function darkenHex(hex, factor = 0.8) {
    const clean = String(hex || '#8B5A2B').replace('#', '');
    if (clean.length !== 6) return '#6E451F';
    const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
    const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }

  function hexToSoftRgba(hex, alpha = 0.09) {
    const clean = String(hex || '#8B5A2B').replace('#', '');
    if (clean.length !== 6) return `rgba(139, 90, 43, ${alpha})`;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDateShort(iso) {
    try {
      return new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' }).format(new Date(iso));
    } catch (_) {
      return '';
    }
  }

  function resizeLogoFile(file, maxW = 260, maxH = 120) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('No se pudo leer la imagen del logo.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Formato de imagen no válido.'));
        img.onload = () => {
          const scale = Math.min(1, maxW / img.width, maxH / img.height);
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let dataUrl = canvas.toDataURL('image/png');
          if (dataUrl.length > 55000) {
            ctx.globalCompositeOperation = 'destination-over';
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, w, h);
            dataUrl = canvas.toDataURL('image/jpeg', 0.86);
          }
          resolve(dataUrl);
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  class PresuVozApp {
    constructor() {
      this.auth = new PV.AuthManager();
      this.cloud = new PV.CloudAdapter();
      this.studio3d = new PV.Studio3DEngine();
      this.voice = null;

      this.session = null;
      this.settings = null;
      this.params = clampParams(TEMPLATES.bajo_mesada.defaults);
      this.bom = null;
      this.quotes = [];
      this.activeQuoteId = null;
      this.quoteNumber = `PV-${String(Math.floor(1000 + Math.random() * 8999))}`;
      this.clientName = '';
      this.clientPhone = '';
      this.projectNotes = '';
      this.showBreakdown = false;
      this.clientMode = false;
      this.pendingLogoDataUrl = '';
      this.quoteFilter = 'todos';
      this.quoteSearch = '';

      this.els = {};
    }

    async init() {
      this._cacheElements();
      this.session = this.auth.getSession();
      this.cloud.setActiveSession(this.session);

      this._renderFinishSwatches();
      this._renderTemplateCards();
      this._bindEvents();
      this._initVoice();

      // Inicializar motor 3D de forma síncrona/inmediata (Three.js r147 local o fallback 2D)
      this.studio3d.init(this.els.studioCanvas);

      await this.reloadWorkspace();
      this._initBanners();
      this._registerServiceWorker();
    }

    _cacheElements() {
      const ids = [
        'brandName', 'brandCity', 'btnClientMode', 'btnClientModeLabel',
        'btnOpenTaller', 'quotesCountBadge', 'btnAuthOpen', 'authAvatar', 'btnAuthLabel',
        'demoPreviewBanner', 'demoBannerText', 'btnDismissDemoBanner',
        'emailActivateBanner', 'emailActivateText', 'btnActivateEmailAccount', 'btnDismissEmailBanner',
        'studioStage', 'studioCanvas', 'hudTemplate', 'hudDimensions', 'hudFinishLabel', 'hudFinishSwatches',
        'sceneThemeToggle', 'btnToggleInterior', 'btnToggleInteriorLabel',
        'btnVoiceMic', 'micLabel', 'voiceBars', 'voiceInput', 'btnApplyText', 'parsedFeedback', 'parsedFeedbackText',
        'templateGrid', 'quoteNumBadge', 'dimensionControls', 'moduleSteppers', 'extraToggles',
        'toggleShowBreakdown', 'breakdownToggleText', 'clientName', 'clientPhone', 'projectNotes',
        'btnSaveQuote', 'btnNewProject', 'btnExportPdf', 'btnSendWa',
        'livePlatesTag', 'liveTotalPrice', 'liveDepositTag',
        'tallerBackdrop', 'tallerDrawer', 'drawerWorkshopSub', 'btnCloseTaller', 'workspaceTabs',
        'bomKpiStrip', 'bomAreaTag', 'hardwarePills', 'bomTableBody', 'costBreakdownList',
        'quoteSearchInput', 'quoteStatusFilters', 'quotesListContainer',
        'settingsForm', 'setLogoFile', 'setLogoPreview', 'btnClearLogo', 'btnCopyShareUrl',
        'setMoneda', 'btnApplyCurrencyPreset',
        'teamAuthPrompt', 'btnOpenAuthFromTeam', 'teamManagerWrap', 'teamTenantBadge', 'teamListContainer',
        'teamAddForm', 'teamMemberName', 'teamMemberRole', 'teamMemberEmail', 'teamMemberPassword',
        'authBackdrop', 'authModal', 'authModalTitle', 'btnCloseAuth',
        'authLoggedOutView', 'authTabLogin', 'authTabRegister', 'authLoginForm', 'authLoginEmail', 'authLoginPassword',
        'authRegisterForm', 'authRegName', 'authRegWorkshop', 'authRegEmail', 'authRegPassword', 'authRegCity', 'authRegWhatsapp',
        'authProfileView', 'authProfileInitial', 'authProfileName', 'authProfileEmail',
        'authProfileWorkshop', 'authProfileRole', 'authProfileSlug', 'btnManageTeamFromProfile', 'btnLogout',
        'toastContainer'
      ];
      for (const id of ids) {
        this.els[id] = document.getElementById(id);
      }
    }

    async reloadWorkspace() {
      this.settings = await this.cloud.loadSettings();
      this.pendingLogoDataUrl = this.settings.logoDataUrl || '';
      this._applyBranding();

      const draft = this.cloud.loadDraft();
      if (draft && draft.params) {
        this.params = clampParams(draft.params);
        this.clientName = draft.clientName || '';
        this.clientPhone = draft.clientPhone || '';
        this.projectNotes = draft.projectNotes || '';
        this.quoteNumber = draft.quoteNumber || `PV-${String(Math.floor(1000 + Math.random() * 8999))}`;
        this.showBreakdown = Boolean(draft.showBreakdown);
        this.activeQuoteId = draft.activeQuoteId || null;
      } else {
        this.params = clampParams(TEMPLATES.bajo_mesada.defaults);
        this.clientName = '';
        this.clientPhone = '';
        this.projectNotes = '';
        this.quoteNumber = `PV-${String(Math.floor(1000 + Math.random() * 8999))}`;
        this.showBreakdown = false;
        this.activeQuoteId = null;
      }

      this.els.clientName.value = this.clientName;
      this.els.clientPhone.value = this.clientPhone;
      this.els.projectNotes.value = this.projectNotes;
      this.els.toggleShowBreakdown.checked = this.clientMode ? false : this.showBreakdown;

      this._populateSettingsForm();
      this._updateAll(true);

      this.quotes = await this.cloud.listQuotes();
      this._renderQuotesList();
      this._updateAuthHeader();
      this._renderTeamList();
    }

    _initBanners() {
      if (this.auth.prefillEmail && !this.session && this.els.emailActivateBanner) {
        this.els.emailActivateText.textContent = `Activá tu cuenta para ${this.auth.prefillEmail} en 1 clic`;
        this.els.emailActivateBanner.hidden = false;
        this.els.authLoginEmail.value = this.auth.prefillEmail;
        this.els.authRegEmail.value = this.auth.prefillEmail;
      } else if (this.els.emailActivateBanner) {
        this.els.emailActivateBanner.hidden = true;
      }

      if (this.cloud.isDemoPreview && !this.session && this.els.demoPreviewBanner) {
        const name = this.settings.nombreTaller || 'tu taller';
        this.els.demoBannerText.textContent = `Vista previa personalizada para ${name} · Guardado y PDF activos en demo`;
        this.els.demoPreviewBanner.hidden = false;
      } else if (this.els.demoPreviewBanner) {
        this.els.demoPreviewBanner.hidden = true;
      }
    }

    _applyBranding() {
      const s = this.settings;
      this.els.brandName.textContent = s.nombreTaller || 'Atelier Madera & Oficio';
      this.els.brandCity.textContent = s.ciudad || 'Carpintería a medida';
      this.els.drawerWorkshopSub.textContent = `${s.nombreTaller || 'Taller'} · ${this.cloud.tenantSlug}`;
      document.title = `${s.nombreTaller || 'PresuVoz Pro'} — PresuVoz Pro`;

      if (s.accentColor && /^#[0-9a-fA-F]{6}$/.test(s.accentColor)) {
        const root = document.documentElement.style;
        root.setProperty('--accent-nogal', s.accentColor);
        root.setProperty('--accent-nogal-dark', darkenHex(s.accentColor, 0.8));
        root.setProperty('--accent-nogal-soft', hexToSoftRgba(s.accentColor, 0.09));
      }
    }

    _updateAuthHeader() {
      const s = this.session;
      if (s) {
        const initial = (s.name || s.email || 'U').trim().charAt(0).toUpperCase();
        const firstName = (s.name || s.email.split('@')[0]).split(' ')[0];
        this.els.btnAuthOpen.classList.add('logged-in');
        this.els.authAvatar.textContent = initial;
        this.els.btnAuthLabel.textContent = firstName;
      } else {
        this.els.btnAuthOpen.classList.remove('logged-in');
        this.els.authAvatar.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
        this.els.btnAuthLabel.textContent = 'Cuenta';
      }
    }

    _bindEvents() {
      // Modo Cliente
      this.els.btnClientMode.addEventListener('click', () => this.toggleClientMode());

      // Banners
      this.els.btnDismissDemoBanner.addEventListener('click', () => {
        this.els.demoPreviewBanner.hidden = true;
      });
      this.els.btnDismissEmailBanner.addEventListener('click', () => {
        this.els.emailActivateBanner.hidden = true;
      });
      this.els.btnActivateEmailAccount.addEventListener('click', () => {
        this.openAuthModal('register');
      });

      // Drawer Panel Taller
      this.els.btnOpenTaller.addEventListener('click', () => this.openTallerDrawer('quotes'));
      this.els.btnCloseTaller.addEventListener('click', () => this.closeTallerDrawer());
      this.els.tallerBackdrop.addEventListener('click', () => this.closeTallerDrawer());

      this.els.workspaceTabs.addEventListener('click', (e) => {
        const btn = e.target.closest('.tab-btn');
        if (!btn) return;
        this.switchTab(btn.dataset.tab);
      });

      // Modal Auth
      this.els.btnAuthOpen.addEventListener('click', () => this.openAuthModal('login'));
      this.els.btnCloseAuth.addEventListener('click', () => this.closeAuthModal());
      this.els.authBackdrop.addEventListener('click', () => this.closeAuthModal());
      this.els.btnOpenAuthFromTeam.addEventListener('click', () => {
        this.closeTallerDrawer();
        this.openAuthModal('register');
      });

      this.els.authTabLogin.addEventListener('click', () => this._switchAuthTab('login'));
      this.els.authTabRegister.addEventListener('click', () => this._switchAuthTab('register'));

      this.els.authLoginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await this.auth.login({
            email: this.els.authLoginEmail.value,
            password: this.els.authLoginPassword.value,
            sbUrl: this.settings.sbUrl,
            sbKey: this.settings.sbKey
          });
          this.session = res.session;
          this.cloud.setActiveSession(this.session);
          this.els.authLoginPassword.value = '';
          this.closeAuthModal();
          await this.reloadWorkspace();
          this._initBanners();
          this.showToast(`Bienvenido, ${this.session.name}`, 'success');
        } catch (err) {
          this.showToast(err.message || 'No se pudo iniciar sesión.', 'error');
        }
      });

      this.els.authRegisterForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const res = await this.auth.register({
            name: this.els.authRegName.value,
            email: this.els.authRegEmail.value,
            password: this.els.authRegPassword.value,
            workshopName: this.els.authRegWorkshop.value,
            city: this.els.authRegCity.value,
            whatsapp: this.els.authRegWhatsapp.value,
            sbUrl: this.settings.sbUrl,
            sbKey: this.settings.sbKey
          });
          this.session = res.session;
          this.cloud.setActiveSession(this.session);
          this.els.authRegPassword.value = '';
          this.closeAuthModal();
          await this.reloadWorkspace();
          this._initBanners();
          this.showToast(`Cuenta creada para ${this.session.workshopName}`, 'success');
        } catch (err) {
          this.showToast(err.message || 'No se pudo crear la cuenta.', 'error');
        }
      });

      this.els.btnManageTeamFromProfile.addEventListener('click', () => {
        this.closeAuthModal();
        this.openTallerDrawer('users');
      });

      this.els.btnLogout.addEventListener('click', async () => {
        this.auth.logout();
        this.session = null;
        this.cloud.setActiveSession(null);
        this.closeAuthModal();
        await this.reloadWorkspace();
        this._initBanners();
        this.showToast('Sesión cerrada. Volviste al espacio demo.');
      });

      // Equipo de usuarios del taller
      this.els.teamAddForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!this.session) {
          this.showToast('Iniciá sesión primero para agregar colaboradores.', 'error');
          return;
        }
        try {
          await this.auth.addTeamMember({
            tenantSlug: this.session.tenantSlug,
            workshopName: this.settings.nombreTaller,
            city: this.settings.ciudad,
            whatsapp: this.settings.whatsapp,
            name: this.els.teamMemberName.value,
            email: this.els.teamMemberEmail.value,
            password: this.els.teamMemberPassword.value,
            role: this.els.teamMemberRole.value,
            sbUrl: this.settings.sbUrl,
            sbKey: this.settings.sbKey
          });
          this.els.teamAddForm.reset();
          this._renderTeamList();
          this.showToast('Colaborador agregado al equipo', 'success');
        } catch (err) {
          this.showToast(err.message || 'No se pudo agregar al colaborador.', 'error');
        }
      });

      // Tecla Escape para cerrar modal o drawer
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (!this.els.authModal.hidden) this.closeAuthModal();
          else if (this.els.tallerDrawer.classList.contains('open')) this.closeTallerDrawer();
        }
      });

      // Selector Showroom vs Plano Técnico
      this.els.sceneThemeToggle.addEventListener('click', (e) => {
        const btn = e.target.closest('.scene-theme-btn');
        if (!btn) return;
        const style = btn.dataset.sceneStyle;
        this.els.sceneThemeToggle.querySelectorAll('.scene-theme-btn').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        this.els.studioStage.classList.toggle('theme-blueprint', style === 'blueprint');
        this.studio3d.setSceneStyle(style);
      });

      // Vistas de cámara 3D
      document.querySelectorAll('.view-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.view-btn').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          this.studio3d.setView(btn.dataset.view);
        });
      });

      // Abrir puertas / Ver interior
      this.els.btnToggleInterior.addEventListener('click', () => {
        const open = this.studio3d.toggleInterior();
        this.els.btnToggleInterior.setAttribute('aria-pressed', String(open));
        this.els.btnToggleInteriorLabel.textContent = open ? 'Cerrar Puertas' : 'Abrir Puertas';
      });

      // Acabados
      this.els.hudFinishSwatches.addEventListener('click', (e) => {
        const btn = e.target.closest('.swatch-btn');
        if (!btn) return;
        this.params.acabado = btn.dataset.finish;
        this._updateAll(true);
      });

      // Voz / Texto
      this.els.btnApplyText.addEventListener('click', () => this._handleTextPrompt(this.els.voiceInput.value));
      this.els.voiceInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this._handleTextPrompt(this.els.voiceInput.value);
        }
      });

      // Cliente & cierre
      this.els.clientName.addEventListener('input', (e) => {
        this.clientName = e.target.value;
        this._saveDraft();
      });
      this.els.clientPhone.addEventListener('input', (e) => {
        this.clientPhone = e.target.value;
        this._saveDraft();
      });
      this.els.projectNotes.addEventListener('input', (e) => {
        this.projectNotes = e.target.value;
        this._saveDraft();
      });
      this.els.toggleShowBreakdown.addEventListener('change', (e) => {
        if (this.clientMode) {
          e.target.checked = false;
          return;
        }
        this.showBreakdown = e.target.checked;
        this._saveDraft();
      });

      this.els.btnNewProject.addEventListener('click', () => this._resetNewProject());
      this.els.btnSaveQuote.addEventListener('click', () => this._saveCurrentQuote('borrador'));
      this.els.btnExportPdf.addEventListener('click', () => this._handleExportPdf());
      this.els.btnSendWa.addEventListener('click', () => this._handleSendWhatsApp());

      // Filtros de historial
      this.els.quoteSearchInput.addEventListener('input', (e) => {
        this.quoteSearch = e.target.value.trim().toLowerCase();
        this._renderQuotesList();
      });
      this.els.quoteStatusFilters.addEventListener('click', (e) => {
        const btn = e.target.closest('.chip-btn');
        if (!btn) return;
        this.els.quoteStatusFilters.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.quoteFilter = btn.dataset.filter;
        this._renderQuotesList();
      });

      // Logo del taller
      this.els.setLogoFile.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const resized = await resizeLogoFile(file);
          this.pendingLogoDataUrl = resized;
          this.settings.logoDataUrl = resized;
          this._updateLogoPreview();
          await this.cloud.saveSettings({ logoDataUrl: resized });
          this.showToast('Logo del taller cargado para PDF A4', 'success');
        } catch (err) {
          this.showToast(err.message || 'No se pudo procesar el logo.', 'error');
        }
      });

      this.els.btnClearLogo.addEventListener('click', async () => {
        this.pendingLogoDataUrl = '';
        this.settings.logoDataUrl = '';
        this.els.setLogoFile.value = '';
        this._updateLogoPreview();
        await this.cloud.saveSettings({ logoDataUrl: '' });
        this.showToast('Logo eliminado del PDF');
      });

      // Configuración taller
      this.els.btnApplyCurrencyPreset.addEventListener('click', () => {
        const cur = this.els.setMoneda.value;
        const preset = CURRENCY_PRESETS[cur];
        if (!preset) return;
        Object.assign(this.settings, preset);
        this._populateSettingsForm();
        this._updateAll(false);
        this.showToast(`Valores de referencia cargados en ${cur}`, 'success');
      });

      this.els.settingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(this.els.settingsForm);
        const next = {
          nombreTaller: String(fd.get('nombreTaller') || '').trim() || this.settings.nombreTaller,
          ciudad: String(fd.get('ciudad') || '').trim(),
          whatsapp: String(fd.get('whatsapp') || '').trim(),
          aliasPago: String(fd.get('aliasPago') || '').trim(),
          accentColor: String(fd.get('accentColor') || '#8B5A2B'),
          validezDias: Number(fd.get('validezDias')) || 7,
          condiciones: String(fd.get('condiciones') || '').trim(),
          logoDataUrl: this.pendingLogoDataUrl || '',
          moneda: String(fd.get('moneda') || 'ARS'),
          placa18Precio: Number(fd.get('placa18Precio')) || 0,
          mdf3Precio: Number(fd.get('mdf3Precio')) || 0,
          tapacantoMetro: Number(fd.get('tapacantoMetro')) || 0,
          bisagraPrecio: Number(fd.get('bisagraPrecio')) || 0,
          correderaParPrecio: Number(fd.get('correderaParPrecio')) || 0,
          tiradorPrecio: Number(fd.get('tiradorPrecio')) || 0,
          mesadaM2Precio: Number(fd.get('mesadaM2Precio')) || 0,
          hierroEstructuraPrecio: Number(fd.get('hierroEstructuraPrecio')) || 0,
          barralPrecio: Number(fd.get('barralPrecio')) || 0,
          kitCorredizoPrecio: Number(fd.get('kitCorredizoPrecio')) || 0,
          valorHoraTaller: Number(fd.get('valorHoraTaller')) || 0,
          desperdicioPct: Number(fd.get('desperdicioPct')) || 0,
          margenPct: Number(fd.get('margenPct')) || 0,
          senaPct: Number(fd.get('senaPct')) || 50,
          sbUrl: String(fd.get('sbUrl') || '').trim(),
          sbKey: String(fd.get('sbKey') || '').trim()
        };
        const res = await this.cloud.saveSettings(next);
        this.settings = res.settings;
        this._applyBranding();
        this._updateAll(false);
        this.showToast('Configuración del taller guardada', 'success');
      });

      this.els.btnCopyShareUrl.addEventListener('click', async () => {
        const url = this.cloud.generateTenantShareUrl(this.settings);
        try {
          await navigator.clipboard.writeText(url);
          this.showToast('Link personalizado copiado al portapapeles', 'success');
        } catch (_) {
          prompt('Copiá el enlace personalizado de tu taller:', url);
        }
      });
    }

    _initVoice() {
      this.voice = new VoiceController({
        onStateChange: (state) => {
          const listening = state === 'listening';
          this.els.btnVoiceMic.setAttribute('aria-pressed', String(listening));
          this.els.micLabel.textContent = listening ? 'Escuchando' : 'Dictar';
          this.els.voiceBars.classList.toggle('listening', listening);
        },
        onInterim: (text) => {
          this.els.voiceInput.value = text;
        },
        onResult: (finalText) => {
          this.els.voiceInput.value = finalText;
          this._handleTextPrompt(finalText);
        },
        onError: (msg) => {
          this.showToast(msg, 'error');
        }
      });

      this.els.btnVoiceMic.addEventListener('click', () => {
        this.voice.toggle();
      });
    }

    _handleTextPrompt(text) {
      const clean = String(text || '').trim();
      if (!clean) return;
      const result = parseVoiceCommand(clean, this.params);
      this.params = result.params;
      this.els.parsedFeedbackText.textContent = result.summary;
      if (result.warnings.length > 0) {
        this.showToast(result.warnings.join(' · '));
      }
      this._updateAll(true);
    }

    openTallerDrawer(tabName = 'quotes') {
      if (this.clientMode) return;
      this.els.tallerBackdrop.hidden = false;
      this.els.tallerDrawer.classList.add('open');
      this.els.tallerDrawer.setAttribute('aria-hidden', 'false');
      this.switchTab(tabName);
    }

    closeTallerDrawer() {
      this.els.tallerDrawer.classList.remove('open');
      this.els.tallerDrawer.setAttribute('aria-hidden', 'true');
      this.els.tallerBackdrop.hidden = true;
    }

    openAuthModal(tab = 'login') {
      this.els.authBackdrop.hidden = false;
      this.els.authModal.hidden = false;
      if (this.session) {
        this.els.authModalTitle.textContent = 'Mi Cuenta';
        this.els.authLoggedOutView.hidden = true;
        this.els.authProfileView.hidden = false;
        this.els.authProfileInitial.textContent = (this.session.name || this.session.email || 'U').trim().charAt(0).toUpperCase();
        this.els.authProfileName.textContent = this.session.name || 'Usuario';
        this.els.authProfileEmail.textContent = this.session.email;
        this.els.authProfileWorkshop.textContent = this.settings.nombreTaller || this.session.workshopName;
        this.els.authProfileRole.textContent = this.session.role || 'Admin';
        this.els.authProfileSlug.textContent = this.session.tenantSlug;
      } else {
        this.els.authModalTitle.textContent = 'Cuenta del Taller';
        this.els.authProfileView.hidden = true;
        this.els.authLoggedOutView.hidden = false;
        if (!this.els.authRegWorkshop.value && this.cloud.isDemoPreview && this.settings.nombreTaller) {
          this.els.authRegWorkshop.value = this.settings.nombreTaller;
        }
        this._switchAuthTab(tab);
      }
    }

    closeAuthModal() {
      this.els.authModal.hidden = true;
      this.els.authBackdrop.hidden = true;
    }

    _switchAuthTab(tab) {
      const isReg = tab === 'register';
      this.els.authTabLogin.classList.toggle('active', !isReg);
      this.els.authTabRegister.classList.toggle('active', isReg);
      this.els.authTabLogin.setAttribute('aria-selected', String(!isReg));
      this.els.authTabRegister.setAttribute('aria-selected', String(isReg));
      this.els.authLoginForm.hidden = isReg;
      this.els.authRegisterForm.hidden = !isReg;
    }

    toggleClientMode(force) {
      this.clientMode = typeof force === 'boolean' ? force : !this.clientMode;
      document.body.classList.toggle('client-mode', this.clientMode);
      this.els.btnClientMode.setAttribute('aria-pressed', String(this.clientMode));
      this.els.btnClientModeLabel.textContent = this.clientMode ? 'Modo Cliente ✓' : 'Modo Cliente';

      if (this.clientMode) {
        this.closeTallerDrawer();
        this.els.toggleShowBreakdown.checked = false;
        this.els.toggleShowBreakdown.disabled = true;
        if (this.els.breakdownToggleText) {
          this.els.breakdownToggleText.textContent = 'Desglose oculto en Modo Cliente';
        }
        this.showToast('Modo Cliente activo: costos internos ocultos');
      } else {
        this.els.toggleShowBreakdown.disabled = false;
        this.els.toggleShowBreakdown.checked = this.showBreakdown;
        if (this.els.breakdownToggleText) {
          this.els.breakdownToggleText.textContent = 'Mostrar desglose de costos en PDF';
        }
        this.showToast('Modo Taller restaurado');
      }
    }

    switchTab(tabName) {
      if (this.clientMode) return;
      this.els.workspaceTabs.querySelectorAll('.tab-btn').forEach((b) => {
        const active = b.dataset.tab === tabName;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('.tab-pane').forEach((pane) => {
        pane.classList.toggle('active', pane.id === `tab-${tabName}`);
      });
      if (tabName === 'users') {
        this._renderTeamList();
      }
    }

    _renderFinishSwatches() {
      this.els.hudFinishSwatches.innerHTML = Object.values(FINISHES).map((fin) => `
        <button
          type="button"
          class="swatch-btn ${fin.id === this.params.acabado ? 'active' : ''}"
          data-finish="${fin.id}"
          title="${escapeHtml(fin.label)}"
          aria-label="${escapeHtml(fin.label)}"
          style="background:${fin.swatch}"
        ></button>
      `).join('');
    }

    _renderTemplateCards() {
      this.els.templateGrid.innerHTML = Object.values(TEMPLATES).map((tpl) => `
        <button type="button" class="tpl-pill ${tpl.id === this.params.template ? 'active' : ''}" data-tpl="${tpl.id}">
          ${escapeHtml(tpl.name)}
        </button>
      `).join('');

      this.els.templateGrid.querySelectorAll('.tpl-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tplKey = btn.dataset.tpl;
          if (!TEMPLATES[tplKey]) return;
          const keepFinish = this.params.acabado;
          this.params = clampParams({ ...TEMPLATES[tplKey].defaults, acabado: keepFinish });
          this.els.parsedFeedbackText.textContent = `${TEMPLATES[tplKey].name} · ${this.params.ancho}×${this.params.alto}×${this.params.profundidad} cm`;
          this._updateAll(true);
        });
      });
    }

    _renderParametricControls() {
      const tpl = TEMPLATES[this.params.template];
      const b = tpl.bounds;

      const dimFields = ['ancho', 'alto', 'profundidad'];
      this.els.dimensionControls.innerHTML = dimFields.map((key) => {
        const spec = b[key];
        const val = this.params[key];
        return `
          <div class="dim-row">
            <div class="dim-row-top">
              <span class="dim-label">${spec.label}</span>
              <div class="dim-value-group">
                <button type="button" class="stepper-mini" data-dim="${key}" data-delta="${-spec.step}" aria-label="Reducir ${spec.label}">−</button>
                <span class="dim-readout">${val} cm</span>
                <button type="button" class="stepper-mini" data-dim="${key}" data-delta="${spec.step}" aria-label="Aumentar ${spec.label}">+</button>
              </div>
            </div>
            <input type="range" class="range-slider" data-dim="${key}" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${val}" />
          </div>
        `;
      }).join('');

      this.els.dimensionControls.querySelectorAll('.range-slider').forEach((slider) => {
        slider.addEventListener('input', (e) => {
          this.params[slider.dataset.dim] = Number(e.target.value);
          this.params = clampParams(this.params);
          const row = slider.closest('.dim-row');
          if (row) row.querySelector('.dim-readout').textContent = `${this.params[slider.dataset.dim]} cm`;
          this._updateHudAndBOM();
          this.studio3d.updateFurniture(this.params);
        });
      });

      this.els.dimensionControls.querySelectorAll('.stepper-mini').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.dim;
          this.params[key] += Number(btn.dataset.delta);
          this.params = clampParams(this.params);
          this._updateAll(true);
        });
      });

      const modFields = ['puertas', 'cajones', 'estantes', 'divisiones'].filter((k) => b[k].max > 0);
      this.els.moduleSteppers.innerHTML = modFields.map((key) => {
        const spec = b[key];
        const val = this.params[key];
        return `
          <div class="stepper-card">
            <span class="stepper-title">${spec.label}</span>
            <div class="stepper-controls">
              <button type="button" class="stepper-btn" data-mod="${key}" data-delta="-1" aria-label="Menos ${spec.label}">−</button>
              <span class="stepper-val">${val}</span>
              <button type="button" class="stepper-btn" data-mod="${key}" data-delta="1" aria-label="Más ${spec.label}">+</button>
            </div>
          </div>
        `;
      }).join('');

      this.els.moduleSteppers.querySelectorAll('.stepper-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.mod;
          this.params[key] += Number(btn.dataset.delta);
          this.params = clampParams(this.params);
          this._updateAll(true);
        });
      });

      const extras = [];
      if (tpl.supports.mesada) extras.push({ key: 'mesada', label: 'Mesada 30mm' });
      if (tpl.supports.patasHierro) extras.push({ key: 'patasHierro', label: 'Patas hierro' });
      if (tpl.supports.corredizas) extras.push({ key: 'corredizas', label: 'Puertas corredizas' });
      if (tpl.supports.nichoAbierto) extras.push({ key: 'nichoAbierto', label: 'Nicho abierto' });

      this.els.extraToggles.innerHTML = extras.map((ex) => `
        <label class="extra-toggle">
          <input type="checkbox" data-extra="${ex.key}" ${this.params[ex.key] ? 'checked' : ''} />
          <span>${escapeHtml(ex.label)}</span>
        </label>
      `).join('');

      this.els.extraToggles.querySelectorAll('input[type="checkbox"]').forEach((chk) => {
        chk.addEventListener('change', () => {
          this.params[chk.dataset.extra] = chk.checked;
          this.params = clampParams(this.params);
          this._updateAll(true);
        });
      });
    }

    _updateHudAndBOM() {
      const p = this.params;
      const tpl = TEMPLATES[p.template];
      const finish = FINISHES[p.acabado] || FINISHES.roble_kendal;
      const cur = this.settings.moneda || 'ARS';

      this.bom = calculateBOM(p, this.settings);

      this.els.hudTemplate.textContent = tpl.name;
      this.els.hudDimensions.textContent = `${p.ancho} × ${p.alto} × ${p.profundidad} cm`;
      this.els.hudFinishLabel.textContent = finish.label;
      this.els.quoteNumBadge.textContent = this.quoteNumber;

      this.els.hudFinishSwatches.querySelectorAll('.swatch-btn').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.finish === p.acabado);
      });
      this.els.templateGrid.querySelectorAll('.tpl-pill').forEach((pill) => {
        pill.classList.toggle('active', pill.dataset.tpl === p.template);
      });

      this.els.livePlatesTag.textContent = `${this.bom.resumen.placas18Comprar} placa${this.bom.resumen.placas18Comprar > 1 ? 's' : ''}`;
      this.els.liveTotalPrice.textContent = formatMoney(this.bom.costos.precioFinal, cur);
      this.els.liveDepositTag.textContent = `Seña ${this.bom.costos.senaPct}%: ${formatMoney(this.bom.costos.sena, cur)}`;

      this._renderBOMTab();
      this._saveDraft();
    }

    _renderBOMTab() {
      const { resumen, herrajes, costos, piezas } = this.bom;
      const cur = costos.moneda;

      this.els.bomKpiStrip.innerHTML = `
        <div class="kpi-box">
          <span class="kpi-label">Placas 18mm</span>
          <strong class="kpi-val">${resumen.placas18Comprar} u.</strong>
          <span class="kpi-sub">${resumen.placas18Exactas} eq. c/ desp.</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">MDF 3mm</span>
          <strong class="kpi-val">${resumen.placas3Comprar} u.</strong>
          <span class="kpi-sub">${resumen.areaMdfNetaM2} m² netos</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Tapacanto</span>
          <strong class="kpi-val">${resumen.tapacantoMl} ml</strong>
          <span class="kpi-sub">${resumen.totalPiezas} piezas</span>
        </div>
        <div class="kpi-box">
          <span class="kpi-label">Horas Taller</span>
          <strong class="kpi-val">${resumen.horasTaller} hs</strong>
          <span class="kpi-sub">Corte y armado</span>
        </div>
      `;

      this.els.bomAreaTag.textContent = `${resumen.areaMelaminaNetaM2} m² netos (+${this.settings.desperdicioPct}% desp.)`;

      const hwItems = [];
      if (herrajes.bisagras) hwItems.push(`${herrajes.bisagras} Bisagras cazoleta`);
      if (herrajes.correderas) hwItems.push(`${herrajes.correderas} pares Correderas`);
      if (herrajes.tiradores) hwItems.push(`${herrajes.tiradores} Tiradores`);
      if (herrajes.barrales) hwItems.push(`${herrajes.barrales} Barral cromado`);
      if (herrajes.kitsCorredizo) hwItems.push(`${herrajes.kitsCorredizo} Kit corredizo`);
      if (herrajes.incluyeEstructuraHierro) hwItems.push('Estructura hierro');
      if (resumen.areaMesadaM2 > 0) hwItems.push(`Mesada ${resumen.areaMesadaM2} m²`);
      if (hwItems.length === 0) hwItems.push('Ensamblado estándar sin herrajes móviles');

      this.els.hardwarePills.innerHTML = hwItems.map((txt) => `<span class="hw-pill">${escapeHtml(txt)}</span>`).join('');

      this.els.bomTableBody.innerHTML = piezas.map((pz) => `
        <tr>
          <td>${escapeHtml(pz.nombre)}</td>
          <td>${escapeHtml(pz.material)}</td>
          <td class="num">${pz.cantidad}</td>
          <td class="num">${pz.largo_cm} × ${pz.ancho_cm}</td>
          <td class="num">${pz.tapacanto_ml > 0 ? `${pz.tapacanto_ml} m` : '—'}</td>
          <td class="num">${pz.area_m2}</td>
        </tr>
      `).join('');

      this.els.costBreakdownList.innerHTML = `
        <div class="cost-row"><span>Placas Melamina 18mm + MDF 3mm</span><span class="mono">${formatMoney(costos.costoMelamina + costos.costoMdf, cur)}</span></div>
        <div class="cost-row"><span>Tapacanto PVC (${resumen.tapacantoMl} ml)</span><span class="mono">${formatMoney(costos.costoTapacanto, cur)}</span></div>
        <div class="cost-row"><span>Herrajes y accesorios</span><span class="mono">${formatMoney(costos.costoHerrajes, cur)}</span></div>
        ${costos.costoExtras > 0 ? `<div class="cost-row"><span>Extras (Mesada / Herrería)</span><span class="mono">${formatMoney(costos.costoExtras, cur)}</span></div>` : ''}
        <div class="cost-row"><span>Mano de obra (${resumen.horasTaller} hs)</span><span class="mono">${formatMoney(costos.costoManoObra, cur)}</span></div>
        <div class="cost-row"><span><strong>Costo base</strong></span><span class="mono"><strong>${formatMoney(costos.costoTotal, cur)}</strong></span></div>
        <div class="cost-row"><span>Margen (${this.settings.margenPct}%)</span><span class="mono">${formatMoney(costos.gananciaEstimada, cur)}</span></div>
        <div class="cost-row total"><span>Precio Final Cliente</span><span class="mono">${formatMoney(costos.precioFinal, cur)}</span></div>
      `;
    }

    _updateAll(rebuildControls = true) {
      if (rebuildControls) {
        this._renderParametricControls();
      }
      this._updateHudAndBOM();
      this.studio3d.updateFurniture(this.params);
    }

    _saveDraft() {
      this.cloud.saveDraft({
        activeQuoteId: this.activeQuoteId,
        params: this.params,
        clientName: this.clientName,
        clientPhone: this.clientPhone,
        projectNotes: this.projectNotes,
        quoteNumber: this.quoteNumber,
        showBreakdown: this.showBreakdown
      });
    }

    _resetNewProject() {
      this.activeQuoteId = null;
      this.quoteNumber = `PV-${String(Math.floor(1000 + Math.random() * 8999))}`;
      this.clientName = '';
      this.clientPhone = '';
      this.projectNotes = '';
      this.els.clientName.value = '';
      this.els.clientPhone.value = '';
      this.els.projectNotes.value = '';
      this.els.voiceInput.value = '';
      this.params = clampParams(TEMPLATES[this.params.template].defaults);
      this.els.parsedFeedbackText.textContent = `${TEMPLATES[this.params.template].name} · ${this.params.ancho}×${this.params.alto}×${this.params.profundidad} cm`;
      this._updateAll(true);
      this.showToast('Nuevo proyecto iniciado');
    }

    async _saveCurrentQuote(status = 'borrador') {
      const payload = {
        id: this.activeQuoteId,
        quote_number: this.quoteNumber,
        client_name: this.clientName.trim() || 'Cliente',
        client_phone: this.clientPhone.trim(),
        params: this.params,
        bom_summary: this.bom.resumen,
        total_amount: this.bom.costos.precioFinal,
        currency: this.settings.moneda,
        status,
        notes: this.projectNotes.trim()
      };
      const saved = await this.cloud.saveQuote(payload);
      this.activeQuoteId = saved.id;
      this.quotes = await this.cloud.listQuotes();
      this._renderQuotesList();
      this.showToast(`Presupuesto ${saved.quote_number} guardado`, 'success');
      return saved;
    }

    async _handleExportPdf() {
      try {
        const snapshotDataUrl = this.studio3d.captureSnapshot(104 / 72);
        const filename = exportQuotePDF({
          quoteNumber: this.quoteNumber,
          clientName: this.clientName.trim() || 'Cliente',
          clientPhone: this.clientPhone.trim(),
          projectNotes: this.projectNotes.trim(),
          bom: this.bom,
          settings: this.settings,
          snapshotDataUrl,
          showBreakdown: this.clientMode ? false : this.showBreakdown
        });
        await this._saveCurrentQuote('enviado');
        this.showToast(`PDF generado: ${filename}`, 'success');
      } catch (err) {
        this.showToast(err.message || 'No se pudo generar el PDF.', 'error');
      }
    }

    async _handleSendWhatsApp() {
      const text = buildWhatsAppQuoteMessage({
        quoteNumber: this.quoteNumber,
        clientName: this.clientName.trim() || 'Cliente',
        bom: this.bom,
        settings: this.settings
      });
      await this._saveCurrentQuote('enviado');
      await openWhatsApp({
        phone: this.clientPhone.trim(),
        text,
        preferWebShare: /Android|iPhone|iPad/i.test(navigator.userAgent) && !this.clientPhone.trim()
      });
    }

    _renderQuotesList() {
      const count = this.quotes.length;
      this.els.quotesCountBadge.textContent = String(count);
      this.els.quotesCountBadge.hidden = count === 0;

      const filtered = this.quotes.filter((q) => {
        if (this.quoteFilter !== 'todos' && q.status !== this.quoteFilter) return false;
        if (this.quoteSearch) {
          const hay = `${q.quote_number} ${q.client_name} ${TEMPLATES[q.template]?.name || ''}`.toLowerCase();
          if (!hay.includes(this.quoteSearch)) return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        this.els.quotesListContainer.innerHTML = `
          <div class="empty-state">
            <p><strong>No hay presupuestos guardados en esta cuenta.</strong></p>
            <p>Diseñá un mueble y presioná "Guardar" o "Descargar PDF A4".</p>
          </div>
        `;
        return;
      }

      this.els.quotesListContainer.innerHTML = filtered.map((q) => {
        const p = q.params || {};
        const tplName = TEMPLATES[p.template]?.name || q.template || 'Mueble';
        const finLabel = FINISHES[p.acabado]?.label || '';
        return `
          <article class="quote-card" data-id="${escapeHtml(q.id)}">
            <div class="quote-card-top">
              <div>
                <span class="quote-num">${escapeHtml(q.quote_number)} · ${formatDateShort(q.updated_at || q.created_at)}</span>
                <h4 class="quote-client">${escapeHtml(q.client_name || 'Cliente')}</h4>
                <p class="quote-meta">${escapeHtml(tplName)} · ${p.ancho || 0}×${p.alto || 0}×${p.profundidad || 0} cm · ${escapeHtml(finLabel)}</p>
              </div>
              <div class="quote-price">${formatMoney(q.total_amount, q.currency || this.settings.moneda)}</div>
            </div>

            <div class="quote-card-actions">
              <select class="status-select" data-action="status" aria-label="Estado del presupuesto">
                ${Object.entries(STATUS_LABELS).map(([k, label]) => `<option value="${k}" ${q.status === k ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
              <div class="quote-btns">
                <button type="button" class="btn-inline-outline" data-action="load">Abrir en 3D</button>
                <button type="button" class="btn-wa-mini" data-action="followup">Recordar 48h por WA</button>
                <button type="button" class="btn-danger-outline" data-action="delete">Eliminar</button>
              </div>
            </div>
          </article>
        `;
      }).join('');

      this.els.quotesListContainer.querySelectorAll('.quote-card').forEach((card) => {
        const id = card.dataset.id;
        const quote = this.quotes.find((q) => q.id === id);
        if (!quote) return;

        card.querySelector('[data-action="status"]').addEventListener('change', async (e) => {
          await this.cloud.updateQuoteStatus(id, e.target.value);
          this.quotes = await this.cloud.listQuotes();
          this._renderQuotesList();
          this.showToast(`Estado: ${STATUS_LABELS[e.target.value]}`);
        });

        card.querySelector('[data-action="load"]').addEventListener('click', () => {
          this.activeQuoteId = quote.id;
          this.quoteNumber = quote.quote_number;
          this.clientName = quote.client_name || '';
          this.clientPhone = quote.client_phone || '';
          this.projectNotes = quote.notes || '';
          this.els.clientName.value = this.clientName;
          this.els.clientPhone.value = this.clientPhone;
          this.els.projectNotes.value = this.projectNotes;
          this.params = clampParams(quote.params);
          this._updateAll(true);
          this.closeTallerDrawer();
          this.showToast(`Cargado ${quote.quote_number} en visor 3D`);
        });

        card.querySelector('[data-action="followup"]').addEventListener('click', async () => {
          const text = buildWhatsAppFollowupMessage({ quote, settings: this.settings });
          await openWhatsApp({ phone: quote.client_phone || '', text });
        });

        card.querySelector('[data-action="delete"]').addEventListener('click', async () => {
          this.quotes = await this.cloud.deleteQuote(id);
          if (this.activeQuoteId === id) this.activeQuoteId = null;
          this._renderQuotesList();
          this.showToast('Presupuesto eliminado');
        });
      });
    }

    _renderTeamList() {
      if (!this.session) {
        this.els.teamAuthPrompt.hidden = false;
        this.els.teamManagerWrap.hidden = true;
        return;
      }

      this.els.teamAuthPrompt.hidden = true;
      this.els.teamManagerWrap.hidden = false;
      this.els.teamTenantBadge.textContent = this.session.tenantSlug;

      const members = this.auth.listTeamMembers(this.session.tenantSlug);
      if (members.length === 0) {
        this.els.teamListContainer.innerHTML = '<div class="empty-state">Sin colaboradores aún.</div>';
        return;
      }

      this.els.teamListContainer.innerHTML = members.map((m) => {
        const isSelf = m.id === this.session.userId;
        return `
          <div class="team-row" data-member-id="${escapeHtml(m.id)}">
            <div class="team-info">
              <strong>${escapeHtml(m.name)}${isSelf ? ' (Vos)' : ''}</strong>
              <span>${escapeHtml(m.email)}</span>
            </div>
            <div class="quote-btns">
              <span class="team-role-pill">${escapeHtml(m.role)}</span>
              ${isSelf ? '' : '<button type="button" class="btn-danger-outline" data-action="remove-member">Quitar</button>'}
            </div>
          </div>
        `;
      }).join('');

      this.els.teamListContainer.querySelectorAll('[data-action="remove-member"]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const row = btn.closest('.team-row');
          if (!row) return;
          try {
            await this.auth.removeTeamMember(row.dataset.memberId, {
              tenantSlug: this.session.tenantSlug,
              sbUrl: this.settings.sbUrl,
              sbKey: this.settings.sbKey
            });
            this._renderTeamList();
            this.showToast('Colaborador eliminado');
          } catch (err) {
            this.showToast(err.message || 'No se pudo eliminar', 'error');
          }
        });
      });
    }

    _populateSettingsForm() {
      const s = this.settings;
      const form = this.els.settingsForm;
      const setVal = (name, val) => {
        const el = form.elements.namedItem(name);
        if (el) el.value = val ?? '';
      };
      setVal('nombreTaller', s.nombreTaller);
      setVal('ciudad', s.ciudad);
      setVal('whatsapp', s.whatsapp);
      setVal('aliasPago', s.aliasPago);
      setVal('accentColor', s.accentColor || '#8B5A2B');
      setVal('validezDias', s.validezDias);
      setVal('condiciones', s.condiciones);
      setVal('moneda', s.moneda || 'ARS');
      setVal('placa18Precio', s.placa18Precio);
      setVal('mdf3Precio', s.mdf3Precio);
      setVal('tapacantoMetro', s.tapacantoMetro);
      setVal('bisagraPrecio', s.bisagraPrecio);
      setVal('correderaParPrecio', s.correderaParPrecio);
      setVal('tiradorPrecio', s.tiradorPrecio);
      setVal('mesadaM2Precio', s.mesadaM2Precio);
      setVal('hierroEstructuraPrecio', s.hierroEstructuraPrecio);
      setVal('barralPrecio', s.barralPrecio);
      setVal('kitCorredizoPrecio', s.kitCorredizoPrecio);
      setVal('valorHoraTaller', s.valorHoraTaller);
      setVal('desperdicioPct', s.desperdicioPct);
      setVal('margenPct', s.margenPct);
      setVal('senaPct', s.senaPct);
      setVal('sbUrl', s.sbUrl);
      setVal('sbKey', s.sbKey);
      this.pendingLogoDataUrl = s.logoDataUrl || '';
      this._updateLogoPreview();
    }

    _updateLogoPreview() {
      if (!this.els.setLogoPreview || !this.els.btnClearLogo) return;
      if (this.pendingLogoDataUrl) {
        this.els.setLogoPreview.src = this.pendingLogoDataUrl;
        this.els.setLogoPreview.hidden = false;
        this.els.btnClearLogo.hidden = false;
      } else {
        this.els.setLogoPreview.removeAttribute('src');
        this.els.setLogoPreview.hidden = true;
        this.els.btnClearLogo.hidden = true;
      }
    }

    showToast(message, type = 'info') {
      const toast = document.createElement('div');
      toast.className = `toast ${type}`;
      toast.textContent = message;
      this.els.toastContainer.appendChild(toast);
      setTimeout(() => {
        toast.remove();
      }, 3400);
    }

    _registerServiceWorker() {
      if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
        navigator.serviceWorker.register('./sw.js').catch((err) => {
          console.warn('Registro SW omitido:', err);
        });
      }
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const app = new PresuVozApp();
    PV.app = app;
    app.init().catch((err) => {
      console.error('Error iniciando PresuVoz Pro:', err);
    });
  });
})(window.PresuVoz = window.PresuVoz || {});
