/**
 * PresuVoz Pro — Parser NLP Determinista en Español + Controlador Web Speech API
 */

(function (PV) {
  'use strict';

  const { TEMPLATES, FINISHES, clampParams } = PV.BOM;

const NUMBER_WORDS = {
  cero: 0, sin: 0, ningun: 0, ninguna: 0, ninguno: 0,
  un: 1, uno: 1, una: 1,
  dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15,
  veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cuarentaycinco: 45,
  cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90,
  cien: 100, ciento: 100
};

const TEMPLATE_PATTERNS = [
  { key: 'bajo_mesada', regex: /\b(bajo\s*mesadas?|bajomesadas?|bajo-mesadas?|muebles?\s+de\s+cocina|mueble\s+cocina|bajo\s+cocina)\b/i },
  { key: 'alacena', regex: /\b(alacenas?|muebles?\s+aere[oa]s?|colgantes?|modulos?\s+superiores?)\b/i },
  { key: 'placard', regex: /\b(placards?|placares|roperos?|armarios?|vestidores?|guardarropas?)\b/i },
  { key: 'mesa', regex: /\b(mesas?|escritorios?|mesadas?\s+de\s+trabajo|bancos?\s+de\s+trabajo)\b/i },
  { key: 'biblioteca', regex: /\b(bibliotecas?|estanterias?|libreros?|repisas?|modulares?)\b/i },
  { key: 'rack_tv', regex: /\b(racks?|rack\s+tv|aparadores?|muebles?\s+tv|bajo\s+tv|vajilleros?)\b/i }
];

const FINISH_PATTERNS = [
  { key: 'blanco_mate', regex: /\b(blanco\s+mate|blanco\s+liso|blancos?|melamina\s+blanca)\b/i },
  { key: 'roble_kendal', regex: /\b(roble\s+claro|roble\s+kendal|roble\s+natural|robles?)\b/i },
  { key: 'nogal_terracota', regex: /\b(nogal\s+oscuro|nogal\s+terracota|nogal|wengue|oscuro)\b/i },
  { key: 'paraiso', regex: /\b(paraisos?|madera\s+clara|natural)\b/i },
  { key: 'gris_grafito', regex: /\b(grafito\s+mate|grafito|gris\s+oscuro|antracita|gris)\b/i },
  { key: 'negro_satin', regex: /\b(negro\s+satinado|negro\s+mate|negros?)\b/i }
];

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/×/g, ' x ')
    .replace(/,/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseWordNumber(token) {
  if (!token) return null;
  const clean = token.trim();
  if (/^\d+(?:\.\d+)?$/.test(clean)) return parseFloat(clean);
  if (NUMBER_WORDS[clean] !== undefined) return NUMBER_WORDS[clean];
  return null;
}

/**
 * Convierte frases habladas tipo "un metro ochenta", "dos metros y medio", "metro veinte"
 * a números explícitos con unidad cm/m para simplificar la extracción de medidas.
 */
function preprocessSpokenUnits(text) {
  let out = text;

  // "dos metros y medio" / "un metro y medio" / "metro y medio"
  out = out.replace(/\b(un|uno|una|dos|tres|cuatro|\d+(?:\.\d+)?)\s+metros?\s+y\s+medi[oa]\b/gi, (_, n) => {
    const base = parseWordNumber(n) ?? 1;
    return `${Math.round((base + 0.5) * 100)} cm`;
  });
  out = out.replace(/\bmetro\s+y\s+medi[oa]\b/gi, '150 cm');

  // "un metro ochenta", "dos metros veinte", "un metro 60"
  out = out.replace(/\b(un|uno|una|dos|tres|cuatro|\d+)\s+metros?\s+(veinte|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|\d{2})\b/gi, (_, m, cm) => {
    const meters = parseWordNumber(m) ?? 1;
    const cent = parseWordNumber(cm) ?? 0;
    return `${meters * 100 + cent} cm`;
  });

  // Palabras sueltas delante de metros/cm: "dos metros" -> "2 metros", "ochenta centimetros" -> "80 cm"
  const wordNumPattern = Object.keys(NUMBER_WORDS).join('|');
  out = out.replace(new RegExp(`\\b(${wordNumPattern})\\s+(metros?|m|centimetros?|cms?)\\b`, 'gi'), (_, w, u) => {
    const val = parseWordNumber(w);
    return val !== null ? `${val} ${u}` : `${w} ${u}`;
  });

  // Palabras numéricas entre "por" o "x": "dos por ochenta" -> "2 por 80"
  out = out.replace(new RegExp(`\\b(${wordNumPattern})\\b(?=\\s+(?:por|x)\\s+)`, 'gi'), (_, w) => {
    const val = parseWordNumber(w);
    return val !== null ? String(val) : w;
  });
  out = out.replace(new RegExp(`(?<=\\s+(?:por|x)\\s+)\\b(${wordNumPattern})\\b`, 'gi'), (_, w) => {
    const val = parseWordNumber(w);
    return val !== null ? String(val) : w;
  });

  return out;
}

function toCentimeters(num, unitStr) {
  const u = (unitStr || '').toLowerCase();
  if (u.startsWith('m') && !u.startsWith('mm')) {
    return Math.round(num * 100);
  }
  if (u.startsWith('c')) {
    return Math.round(num);
  }
  // Sin unidad explícita: valores <= 5 (ej: 2, 1.8, 0.85, 2.4) son metros -> multiplicar por 100
  if (num <= 5) {
    return Math.round(num * 100);
  }
  return Math.round(num);
}

function parseVoiceCommand(rawText, currentParams = TEMPLATES.bajo_mesada.defaults) {
  const original = String(rawText || '').trim();
  if (!original) {
    return {
      params: clampParams(currentParams),
      summary: 'Esperando descripción del mueble...',
      changes: [],
      recognized: false,
      warnings: []
    };
  }

  let text = preprocessSpokenUnits(normalizeText(original));
  const next = { ...clampParams(currentParams) };
  const changes = [];
  const warnings = [];
  let recognized = false;

  // 1. Detectar plantilla / tipo de mueble
  let templateChanged = false;
  for (const tp of TEMPLATE_PATTERNS) {
    if (tp.regex.test(text)) {
      if (next.template !== tp.key) {
        const defs = TEMPLATES[tp.key].defaults;
        Object.assign(next, defs);
        templateChanged = true;
      }
      changes.push(`Tipo: ${TEMPLATES[tp.key].name}`);
      recognized = true;
      break;
    }
  }

  // 2. Detectar acabado / material
  for (const fp of FINISH_PATTERNS) {
    if (fp.regex.test(text)) {
      next.acabado = fp.key;
      changes.push(`Acabado: ${FINISHES[fp.key].label}`);
      recognized = true;
      break;
    }
  }

  // 3. Detectar extras booleanos
  if (/\bsin\s+mesada\b/i.test(text)) {
    next.mesada = false;
    changes.push('Sin mesada');
    recognized = true;
  } else if (/\b(con\s+mesada|lleva\s+mesada|incluye\s+mesada|granito|silestone|cuarzo|tapa\s+de\s+piedra)\b/i.test(text)) {
    if (next.template === 'bajo_mesada') {
      next.mesada = true;
      changes.push('Con mesada');
      recognized = true;
    }
  }

  if (/\b(sin\s+patas\s+de\s+hierro|patas\s+de\s+madera|con\s+zocalo|zocalo)\b/i.test(text)) {
    next.patasHierro = false;
    changes.push('Base zócalo/madera');
    recognized = true;
  } else if (/\b(patas\s+de\s+hierro|herreria|industrial|estructura\s+metalica|patas\s+metalicas|hierro)\b/i.test(text)) {
    next.patasHierro = true;
    changes.push('Patas de hierro');
    recognized = true;
  }

  if (/\b(corredizas?|deslizantes?)\b/i.test(text)) {
    next.corredizas = true;
    changes.push('Puertas corredizas');
    recognized = true;
  } else if (/\b(batientes?|de\s+abrir)\b/i.test(text)) {
    next.corredizas = false;
    changes.push('Puertas batientes');
    recognized = true;
  }

  if (/\b(sin\s+nicho)\b/i.test(text)) {
    next.nichoAbierto = false;
    recognized = true;
  } else if (/\b(nicho|microondas|estante\s+abierto)\b/i.test(text)) {
    next.nichoAbierto = true;
    changes.push('Nicho abierto');
    recognized = true;
  }

  // 4. Cantidades de módulos (puertas, cajones, estantes, divisiones)
  const wordList = Object.keys(NUMBER_WORDS).join('|');
  const countRegex = new RegExp(`\\b(\\d+|${wordList})\\s+(estantes?|repisas?|puertas?|hojas?|cajones?|cajon|divisiones?|columnas?)\\b`, 'gi');
  let countMatch;
  while ((countMatch = countRegex.exec(text)) !== null) {
    const qty = parseWordNumber(countMatch[1]);
    const noun = countMatch[2];
    if (qty === null) continue;
    if (/^(estante|repisa)/i.test(noun)) {
      next.estantes = qty;
      recognized = true;
    } else if (/^(puerta|hoja)/i.test(noun)) {
      next.puertas = qty;
      recognized = true;
    } else if (/^cajon/i.test(noun)) {
      next.cajones = qty;
      recognized = true;
    } else if (/^(division|columna)/i.test(noun)) {
      next.divisiones = qty;
      recognized = true;
    }
  }

  // Manejar "sin cajones", "sin puertas", "sin estantes" explícitos
  if (/\bsin\s+cajones?\b/i.test(text)) { next.cajones = 0; recognized = true; }
  if (/\bsin\s+puertas?\b/i.test(text)) { next.puertas = 0; recognized = true; }
  if (/\bsin\s+estantes?\b/i.test(text)) { next.estantes = 0; recognized = true; }

  // Limpiar menciones de cantidades ya procesadas para no confundir con dimensiones
  const textForDims = text.replace(countRegex, ' ');

  // 5. Dimensiones explícitas etiquetadas (ancho / alto / profundidad)
  let explicitAncho = false;
  let explicitAlto = false;
  let explicitProf = false;

  const labeledPatterns = [
    { field: 'ancho', regex: /\b(?:de\s+)?(?:ancho|largo|frente)\s*(?:de|:)?\s*(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\b/i },
    { field: 'ancho', regex: /\b(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\s*(?:de\s+)?(?:ancho|largo|frente)\b/i },
    { field: 'alto', regex: /\b(?:de\s+)?(?:alto|altura)\s*(?:de|:)?\s*(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\b/i },
    { field: 'alto', regex: /\b(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\s*(?:de\s+)?(?:alto|altura)\b/i },
    { field: 'profundidad', regex: /\b(?:de\s+)?(?:profundidad|prof|fondo)\s*(?:de|:)?\s*(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\b/i },
    { field: 'profundidad', regex: /\b(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\s*(?:de\s+)?(?:profundidad|prof|fondo)\b/i }
  ];

  for (const lp of labeledPatterns) {
    const m = textForDims.match(lp.regex);
    if (m) {
      const cm = toCentimeters(parseFloat(m[1]), m[2]);
      next[lp.field] = cm;
      if (lp.field === 'ancho') explicitAncho = true;
      if (lp.field === 'alto') explicitAlto = true;
      if (lp.field === 'profundidad') explicitProf = true;
      recognized = true;
    }
  }

  // 6. Dimensiones compuestas: "A x B x C" o "A por B por C" o "A x B"
  const dim3Regex = /\b(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\s*(?:x|por)\s*(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\s*(?:x|por)\s*(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\b/i;
  const dim2Regex = /\b(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\s*(?:x|por)\s*(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)?\b/i;

  const m3 = textForDims.match(dim3Regex);
  if (m3) {
    const d1 = toCentimeters(parseFloat(m3[1]), m3[2] || (m3[4] && parseFloat(m3[1]) <= 5 ? m3[4] : ''));
    const d2 = toCentimeters(parseFloat(m3[3]), m3[4]);
    const d3 = toCentimeters(parseFloat(m3[5]), m3[6]);
    if (!explicitAncho) next.ancho = d1;
    if (!explicitAlto) next.alto = d2;
    if (!explicitProf) next.profundidad = d3;
    recognized = true;
  } else {
    const m2 = textForDims.match(dim2Regex);
    if (m2) {
      const d1 = toCentimeters(parseFloat(m2[1]), m2[2]);
      const d2 = toCentimeters(parseFloat(m2[3]), m2[4]);
      if (!explicitAncho) next.ancho = d1;
      if (next.template === 'mesa' && !explicitAlto && d2 >= 80 && d2 <= 130) {
        if (!explicitProf) next.profundidad = d2;
      } else if (!explicitAlto) {
        next.alto = d2;
      }
      recognized = true;
    } else if (!explicitAncho && !explicitAlto && !explicitProf) {
      // Una sola medida suelta con unidad explícita: "de 2 metros" o "de 240 cm"
      const singleDim = textForDims.match(/\b(?:de\s+)?(\d+(?:\.\d+)?)\s*(metros?|m|centimetros?|cms?)\b/i);
      if (singleDim) {
        next.ancho = toCentimeters(parseFloat(singleDim[1]), singleDim[2]);
        recognized = true;
      }
    }
  }

  // Aplicar límites reales por plantilla y avisar si se ajustó algún valor extremo
  const rawAncho = next.ancho;
  const rawAlto = next.alto;
  const rawProf = next.profundidad;
  const clamped = clampParams(next);

  if (clamped.ancho !== rawAncho) warnings.push(`Ancho ajustado a ${clamped.ancho} cm`);
  if (clamped.alto !== rawAlto) warnings.push(`Alto ajustado a ${clamped.alto} cm`);
  if (clamped.profundidad !== rawProf) warnings.push(`Profundidad ajustada a ${clamped.profundidad} cm`);

  const tplName = TEMPLATES[clamped.template].name;
  const finLabel = FINISHES[clamped.acabado].label;
  const parts = [`${tplName}`, `${clamped.ancho}×${clamped.alto}×${clamped.profundidad} cm`];
  if (clamped.estantes > 0) parts.push(`${clamped.estantes} ${clamped.estantes === 1 ? 'estante' : 'estantes'}`);
  if (clamped.puertas > 0) parts.push(`${clamped.puertas} ${clamped.puertas === 1 ? 'puerta' : 'puertas'}${clamped.corredizas ? ' corred.' : ''}`);
  if (clamped.cajones > 0) parts.push(`${clamped.cajones} ${clamped.cajones === 1 ? 'cajón' : 'cajones'}`);
  if (clamped.divisiones > 0) parts.push(`${clamped.divisiones} div.`);
  parts.push(finLabel);
  if (clamped.mesada) parts.push('c/ mesada');
  if (clamped.patasHierro) parts.push('patas hierro');

  return {
    params: clamped,
    templateChanged,
    summary: `Entendí: ${parts.join(' · ')}`,
    changes,
    recognized,
    warnings
  };
}

class VoiceController {
  constructor({ onStateChange, onInterim, onResult, onError } = {}) {
    this.onStateChange = onStateChange || (() => {});
    this.onInterim = onInterim || (() => {});
    this.onResult = onResult || (() => {});
    this.onError = onError || (() => {});

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    this.supported = Boolean(SpeechRecognition);
    this.recognition = null;
    this.listening = false;

    if (SpeechRecognition) {
      this.recognition = new SpeechRecognition();
      this.recognition.lang = 'es-AR';
      this.recognition.interimResults = true;
      this.recognition.maxAlternatives = 1;
      this.recognition.continuous = false;

      this.recognition.onstart = () => {
        this.listening = true;
        this.onStateChange('listening');
      };

      this.recognition.onresult = (event) => {
        let interim = '';
        let finalStr = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalStr += res[0].transcript;
          } else {
            interim += res[0].transcript;
          }
        }
        if (interim) this.onInterim(interim.trim());
        if (finalStr) {
          this.onResult(finalStr.trim());
        }
      };

      this.recognition.onerror = (event) => {
        this.listening = false;
        this.onStateChange('error');
        let msg = 'No se pudo capturar el audio.';
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          msg = 'Permiso de micrófono denegado. Podés escribir el pedido arriba.';
        } else if (event.error === 'no-speech') {
          msg = 'No detecté voz. Probá hablar más cerca o escribí el pedido.';
        } else if (event.error === 'network') {
          msg = 'El reconocimiento por voz requiere conexión; usá el cuadro de texto offline.';
        }
        this.onError(msg, event.error);
      };

      this.recognition.onend = () => {
        this.listening = false;
        this.onStateChange('idle');
      };
    }
  }

  toggle() {
    if (!this.supported || !this.recognition) {
      this.onError('Tu navegador no soporta dictado por voz. Escribí el pedido directamente.', 'unsupported');
      return false;
    }
    if (this.listening) {
      this.stop();
      return false;
    }
    try {
      this.recognition.start();
      return true;
    } catch (err) {
      this.onError('Reiniciando micrófono...', 'busy');
      try {
        this.recognition.stop();
      } catch (_) {}
      return false;
    }
  }

  stop() {
    if (this.recognition && this.listening) {
      try {
        this.recognition.stop();
      } catch (_) {}
    }
    this.listening = false;
    this.onStateChange('idle');
  }
}

  PV.Voice = {
    parseVoiceCommand,
    VoiceController
  };
})(window.PresuVoz = window.PresuVoz || {});
