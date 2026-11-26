/**
 * PresuVoz Pro — Orquestador Principal de la Aplicación
 */

import {
  TEMPLATES,
  FINISHES,
  CURRENCY_PRESETS,
  clampParams,
  calculateBOM,
  formatMoney
} from './bom_engine.js';
import { parseVoiceCommand, VoiceController } from './voice_parser.js';
import { Studio3DEngine } from './studio3d.js';
import {
  exportQuotePDF,
  buildWhatsAppQuoteMessage,
  buildWhatsAppFollowupMessage,
  openWhatsApp
} from './pdf_export.js';
import { CloudAdapter } from './cloud_adapter.js';

const STATUS_LABELS = {
  borrador: 'Borrador',
  enviado: 'Enviado',
  aprobado: 'Aprobado',
  perdido: 'Perdido'
};

function darkenHex(hex, factor = 0.8) {
  const clean = String(hex || '#8B5A2B').replace('#', '');
  if (clean.length !== 6) return '#6E4520';
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function hexToSoftRgba(hex, alpha = 0.1) {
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
          // Fondo blanco limpio si se comprime a JPEG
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
    this.cloud = new CloudAdapter();
    this.studio3d = new Studio3DEngine();
    this.voice = null;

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
    this.settings = await this.cloud.loadSettings();
    this.pendingLogoDataUrl = this.settings.logoDataUrl || '';
    this._applyBranding();
    this._initDemoBanner();

    const draft = this.cloud.loadDraft();
    if (draft && draft.params) {
      this.params = clampParams(draft.params);
      this.clientName = draft.clientName || '';
      this.clientPhone = draft.clientPhone || '';
      this.projectNotes = draft.projectNotes || '';
      this.quoteNumber = draft.quoteNumber || this.quoteNumber;
      this.showBreakdown = Boolean(draft.showBreakdown);
    }

    this.els.clientName.value = this.clientName;
    this.els.clientPhone.value = this.clientPhone;
    this.els.projectNotes.value = this.projectNotes;
    this.els.toggleShowBreakdown.checked = this.showBreakdown;

    this._renderFinishSwatches();
    this._renderTemplateCards();
    this._bindEvents();
    this._initVoice();
    this._populateSettingsForm();

    await this.studio3d.init(this.els.studioCanvas);
    this._updateAll(true);

    this.quotes = await this.cloud.listQuotes();
    this._renderQuotesList();
    this._updateSyncBadge();
    this._registerServiceWorker();
  }

  _cacheElements() {
    const ids = [
      'brandName', 'brandCity', 'syncBadge', 'btnClientMode', 'btnClientModeLabel',
      'btnNewProject', 'btnSaveQuoteTop', 'btnExportPdfTop',
      'demoPreviewBanner', 'demoBannerText', 'btnDismissDemoBanner',
      'studioStage', 'studioCanvas', 'hudTemplate', 'hudDimensions', 'hudFinishLabel', 'hudFinishSwatches',
      'sceneThemeToggle', 'btnToggleInterior', 'btnToggleInteriorLabel', 'workspaceTabs',
      'btnVoiceMic', 'micLabel', 'voiceBars', 'voiceInput', 'btnApplyText', 'parsedFeedback', 'parsedFeedbackText',
      'templateGrid', 'quoteNumBadge', 'dimensionControls', 'moduleSteppers', 'extraToggles',
      'toggleShowBreakdown', 'breakdownToggleText', 'clientName', 'clientPhone', 'projectNotes',
      'btnSaveQuote', 'btnExportPdf', 'btnSendWa',
      'bomKpiStrip', 'bomAreaTag', 'hardwarePills', 'bomTableBody', 'costBreakdownList',
      'quoteSearchInput', 'quoteStatusFilters', 'quotesListContainer', 'quotesCountBadge',
      'settingsForm', 'setLogoFile', 'setLogoPreview', 'btnClearLogo', 'btnCopyShareUrl',
      'setMoneda', 'btnApplyCurrencyPreset',
      'livePlatesTag', 'liveTotalPrice', 'liveDepositTag', 'btnQuickPdf', 'btnQuickWa',
      'toastContainer'
    ];
    for (const id of ids) {
      this.els[id] = document.getElementById(id);
    }
  }

  _initDemoBanner() {
    if (!this.cloud.isDemoPreview || !this.els.demoPreviewBanner) return;
    const name = this.settings.nombreTaller || 'tu taller';
    this.els.demoBannerText.textContent = `Vista previa personalizada para ${name} · Guardado y PDF activos en demo`;
    this.els.demoPreviewBanner.hidden = false;
  }

  _applyBranding() {
    const s = this.settings;
    this.els.brandName.textContent = s.nombreTaller || 'Atelier Madera & Oficio';
    this.els.brandCity.textContent = s.ciudad || 'Taller a medida';
    document.title = `${s.nombreTaller || 'PresuVoz Pro'} — PresuVoz Pro`;

    if (s.accentColor && /^#[0-9a-fA-F]{6}$/.test(s.accentColor)) {
      const root = document.documentElement.style;
      root.setProperty('--accent-nogal', s.accentColor);
      root.setProperty('--accent-nogal-dark', darkenHex(s.accentColor, 0.8));
      root.setProperty('--accent-nogal-soft', hexToSoftRgba(s.accentColor, 0.1));
    }
  }

  _updateSyncBadge() {
    const el = this.els.syncBadge;
    const status = this.cloud.syncStatus;
    el.setAttribute('data-status', status);
    const label = el.querySelector('.sync-label');
    if (status === 'synced') label.textContent = '✓ Nube Activa';
    else if (status === 'offline') label.textContent = '✓ Estudio Listo (Offline)';
    else label.textContent = '✓ Estudio Listo';
  }

  _bindEvents() {
    // Modo Cliente (Showroom / Obra)
    this.els.btnClientMode.addEventListener('click', () => this.toggleClientMode());

    // Descartar banner demo
    if (this.els.btnDismissDemoBanner) {
      this.els.btnDismissDemoBanner.addEventListener('click', () => {
        this.els.demoPreviewBanner.hidden = true;
      });
    }

    // Tabs de workspace
    this.els.workspaceTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.tab-btn');
      if (!btn) return;
      this.switchTab(btn.dataset.tab);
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

    // Botones de vista 3D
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
      this.els.btnToggleInteriorLabel.textContent = open ? 'Cerrar Puertas / Vista Normal' : 'Abrir Puertas / Ver Interior';
    });

    // Swatches de acabados en HUD
    this.els.hudFinishSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('.swatch-btn');
      if (!btn) return;
      this.params.acabado = btn.dataset.finish;
      this._updateAll(true);
    });

    // Comando de voz texto + chips
    this.els.btnApplyText.addEventListener('click', () => this._handleTextPrompt(this.els.voiceInput.value));
    this.els.voiceInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this._handleTextPrompt(this.els.voiceInput.value);
      }
    });

    document.querySelectorAll('.voice-examples .chip-btn').forEach((chip) => {
      chip.addEventListener('click', () => {
        const prompt = chip.dataset.prompt;
        this.els.voiceInput.value = prompt;
        this._handleTextPrompt(prompt);
      });
    });

    // Datos cliente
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

    // Botones principales de acción
    this.els.btnNewProject.addEventListener('click', () => this._resetNewProject());
    this.els.btnSaveQuote.addEventListener('click', () => this._saveCurrentQuote('borrador'));
    this.els.btnSaveQuoteTop.addEventListener('click', () => this._saveCurrentQuote('borrador'));

    this.els.btnExportPdf.addEventListener('click', () => this._handleExportPdf());
    this.els.btnExportPdfTop.addEventListener('click', () => this._handleExportPdf());
    this.els.btnQuickPdf.addEventListener('click', () => this._handleExportPdf());

    this.els.btnSendWa.addEventListener('click', () => this._handleSendWhatsApp());
    this.els.btnQuickWa.addEventListener('click', () => this._handleSendWhatsApp());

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

    // Carga de logo del taller (redimensionado client-side)
    if (this.els.setLogoFile) {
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
    }

    if (this.els.btnClearLogo) {
      this.els.btnClearLogo.addEventListener('click', async () => {
        this.pendingLogoDataUrl = '';
        this.settings.logoDataUrl = '';
        if (this.els.setLogoFile) this.els.setLogoFile.value = '';
        this._updateLogoPreview();
        await this.cloud.saveSettings({ logoDataUrl: '' });
        this.showToast('Logo eliminado del encabezado PDF');
      });
    }

    // Configuración del taller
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
      this._updateSyncBadge();
      this._updateAll(false);
      this.showToast('Configuración y costos del taller guardados', 'success');
    });

    this.els.btnCopyShareUrl.addEventListener('click', async () => {
      const url = this.cloud.generateTenantShareUrl(this.settings);
      try {
        await navigator.clipboard.writeText(url);
        this.showToast('Link personalizado del taller copiado al portapapeles', 'success');
      } catch (_) {
        prompt('Copiá el enlace personalizado de tu taller:', url);
      }
    });

    window.addEventListener('online', () => this._updateSyncBadge());
    window.addEventListener('offline', () => this._updateSyncBadge());
  }

  _initVoice() {
    this.voice = new VoiceController({
      onStateChange: (state) => {
        const listening = state === 'listening';
        this.els.btnVoiceMic.setAttribute('aria-pressed', String(listening));
        this.els.micLabel.textContent = listening ? 'Escuchando...' : 'Dictar';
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

  toggleClientMode(force) {
    this.clientMode = typeof force === 'boolean' ? force : !this.clientMode;
    document.body.classList.toggle('client-mode', this.clientMode);
    this.els.btnClientMode.setAttribute('aria-pressed', String(this.clientMode));
    this.els.btnClientModeLabel.textContent = this.clientMode ? 'Modo Cliente ✓' : 'Modo Cliente';

    // Proteger desglose y márgenes cuando se muestra frente al cliente
    if (this.clientMode) {
      this.els.toggleShowBreakdown.checked = false;
      this.els.toggleShowBreakdown.disabled = true;
      if (this.els.breakdownToggleText) {
        this.els.breakdownToggleText.textContent = 'Desglose protegido en Modo Cliente';
      }
      const activeTab = this.els.workspaceTabs.querySelector('.tab-btn.active')?.dataset.tab;
      if (activeTab === 'bom' || activeTab === 'settings') {
        this.switchTab('studio');
      }
      this.showToast('Modo Cliente activado: costos y márgenes ocultos');
    } else {
      this.els.toggleShowBreakdown.disabled = false;
      this.els.toggleShowBreakdown.checked = this.showBreakdown;
      if (this.els.breakdownToggleText) {
        this.els.breakdownToggleText.textContent = 'Mostrar desglose en PDF';
      }
      this.showToast('Modo Taller restaurado');
    }
  }

  switchTab(tabName) {
    if (this.clientMode && (tabName === 'bom' || tabName === 'settings')) {
      tabName = 'studio';
    }
    this.els.workspaceTabs.querySelectorAll('.tab-btn').forEach((b) => {
      const active = b.dataset.tab === tabName;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `tab-${tabName}`);
    });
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
      <button type="button" class="tpl-card ${tpl.id === this.params.template ? 'active' : ''}" data-tpl="${tpl.id}">
        <span class="tpl-card-name">${escapeHtml(tpl.name)}</span>
        <span class="tpl-card-sub">${escapeHtml(tpl.subtitle)}</span>
      </button>
    `).join('');

    this.els.templateGrid.querySelectorAll('.tpl-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tplKey = btn.dataset.tpl;
        if (!TEMPLATES[tplKey]) return;
        const keepFinish = this.params.acabado;
        this.params = clampParams({ ...TEMPLATES[tplKey].defaults, acabado: keepFinish });
        this.els.parsedFeedbackText.textContent = `Plantilla activa: ${TEMPLATES[tplKey].name} · ${this.params.ancho}×${this.params.alto}×${this.params.profundidad} cm`;
        this._updateAll(true);
      });
    });
  }

  _renderParametricControls() {
    const tpl = TEMPLATES[this.params.template];
    const b = tpl.bounds;

    // 1. Dimensiones (Ancho, Alto, Profundidad)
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
        // Actualizar readout inline sin destruir slider activo para fluidez 60fps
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

    // 2. Módulos (Puertas, Cajones, Estantes, Divisiones)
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

    // 3. Extras soportados por plantilla
    const extras = [];
    if (tpl.supports.mesada) extras.push({ key: 'mesada', label: 'Mesada superior 30mm' });
    if (tpl.supports.patasHierro) extras.push({ key: 'patasHierro', label: 'Patas hierro industrial' });
    if (tpl.supports.corredizas) extras.push({ key: 'corredizas', label: 'Puertas corredizas' });
    if (tpl.supports.nichoAbierto) extras.push({ key: 'nichoAbierto', label: 'Nicho inferior abierto' });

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

    // HUD
    this.els.hudTemplate.textContent = tpl.name;
    this.els.hudDimensions.textContent = `${p.ancho} × ${p.alto} × ${p.profundidad} cm`;
    this.els.hudFinishLabel.textContent = finish.label;
    this.els.quoteNumBadge.textContent = this.quoteNumber;

    this.els.hudFinishSwatches.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.finish === p.acabado);
    });
    this.els.templateGrid.querySelectorAll('.tpl-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.tpl === p.template);
    });

    // Barra inferior en vivo
    this.els.livePlatesTag.textContent = `${this.bom.resumen.placas18Comprar} placa${this.bom.resumen.placas18Comprar > 1 ? 's' : ''} 18mm`;
    this.els.liveTotalPrice.textContent = formatMoney(this.bom.costos.precioFinal, cur);
    this.els.liveDepositTag.textContent = `Seña ${this.bom.costos.senaPct}%: ${formatMoney(this.bom.costos.sena, cur)}`;

    // Pestaña Despiece (BOM)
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
        <span class="kpi-sub">${resumen.placas18Exactas} eq. (c/ desp.)</span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">MDF 3mm</span>
        <strong class="kpi-val">${resumen.placas3Comprar} u.</strong>
        <span class="kpi-sub">${resumen.areaMdfNetaM2} m² netos</span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Tapacanto</span>
        <strong class="kpi-val">${resumen.tapacantoMl} ml</strong>
        <span class="kpi-sub">${resumen.totalPiezas} piezas totales</span>
      </div>
      <div class="kpi-box">
        <span class="kpi-label">Mano de Obra</span>
        <strong class="kpi-val">${resumen.horasTaller} hs</strong>
        <span class="kpi-sub">Corte y armado</span>
      </div>
    `;

    this.els.bomAreaTag.textContent = `${resumen.areaMelaminaNetaM2} m² netos (+${this.settings.desperdicioPct}% desp.)`;

    const hwItems = [];
    if (herrajes.bisagras) hwItems.push(`${herrajes.bisagras} Bisagras cazoleta`);
    if (herrajes.correderas) hwItems.push(`${herrajes.correderas} pares Correderas telescópicas`);
    if (herrajes.tiradores) hwItems.push(`${herrajes.tiradores} Tiradores`);
    if (herrajes.barrales) hwItems.push(`${herrajes.barrales} Barral cromado`);
    if (herrajes.kitsCorredizo) hwItems.push(`${herrajes.kitsCorredizo} Kit rieles corredizos`);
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
      <div class="cost-row"><span>Mano de obra (${resumen.horasTaller} hs taller)</span><span class="mono">${formatMoney(costos.costoManoObra, cur)}</span></div>
      <div class="cost-row"><span><strong>Costo base de obra</strong></span><span class="mono"><strong>${formatMoney(costos.costoTotal, cur)}</strong></span></div>
      <div class="cost-row"><span>Margen de taller (${this.settings.margenPct}%)</span><span class="mono">${formatMoney(costos.gananciaEstimada, cur)}</span></div>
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
    this.els.parsedFeedbackText.textContent = `Nuevo proyecto listo: ${TEMPLATES[this.params.template].name} · ${this.params.ancho}×${this.params.alto}×${this.params.profundidad} cm`;
    this._updateAll(true);
    this.showToast('Nuevo presupuesto iniciado');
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
    this._updateSyncBadge();
    this.showToast(`Presupuesto ${saved.quote_number} guardado (${STATUS_LABELS[status]})`, 'success');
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
    this.els.quotesCountBadge.textContent = String(this.quotes.length);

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
          <p><strong>No hay presupuestos en esta vista.</strong></p>
          <p>Creá un mueble por voz o controles y presioná "Guardar" o "PDF A4".</p>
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
              <h3 class="quote-client">${escapeHtml(q.client_name || 'Cliente')}</h3>
              <p class="quote-meta">${escapeHtml(tplName)} · ${p.ancho || 0}×${p.alto || 0}×${p.profundidad || 0} cm · ${escapeHtml(finLabel)}</p>
            </div>
            <div class="quote-price">${formatMoney(q.total_amount, q.currency || this.settings.moneda)}</div>
          </div>

          <div class="quote-card-actions">
            <select class="status-select" data-action="status" aria-label="Estado del presupuesto">
              ${Object.entries(STATUS_LABELS).map(([k, label]) => `<option value="${k}" ${q.status === k ? 'selected' : ''}>${label}</option>`).join('')}
            </select>
            <div class="quote-btns">
              <button type="button" class="btn btn-secondary btn-sm" data-action="load">Abrir en 3D</button>
              <button type="button" class="btn btn-green btn-sm" data-action="followup">Recordar 48h por WA</button>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-action="delete">Eliminar</button>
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
        this._updateSyncBadge();
        this.showToast(`Estado actualizado a ${STATUS_LABELS[e.target.value]}`);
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
        this.switchTab('studio');
        this.showToast(`Cargado ${quote.quote_number} en estudio 3D`);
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
    }, 3600);
  }

  _registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Registro SW omitido:', err);
      });
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const app = new PresuVozApp();
  app.init().catch((err) => {
    console.error('Error iniciando PresuVoz Pro:', err);
  });
});
