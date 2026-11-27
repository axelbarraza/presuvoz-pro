/**
 * PresuVoz Pro — Motor Paramétrico de Despiece (BOM), Costos y Storage Seguro
 * Placa estándar melamina 18mm & MDF 3mm: 275 x 183 cm = 5.0325 m²
 */

(function (PV) {
  'use strict';

  const memStore = new Map();
  PV.Storage = {
    get(key) {
      try {
        return window.localStorage ? window.localStorage.getItem(key) : (memStore.get(key) ?? null);
      } catch (_) {
        return memStore.get(key) ?? null;
      }
    },
    set(key, value) {
      const str = String(value);
      memStore.set(key, str);
      try {
        if (window.localStorage) window.localStorage.setItem(key, str);
      } catch (_) {}
    },
    remove(key) {
      memStore.delete(key);
      try {
        if (window.localStorage) window.localStorage.removeItem(key);
      } catch (_) {}
    }
  };

  const BOARD_AREA_M2 = 2.75 * 1.83; // 5.0325 m²
  const BOARD_THICKNESS_CM = 1.8;

  const FINISHES = {
  blanco_mate: {
    id: 'blanco_mate',
    label: 'Blanco Liso',
    short: 'Blanco',
    swatch: '#F6F4EF',
    grain: 'matte',
    baseHex: '#F5F3EE',
    grainHex: '#EAE6DD',
    roughness: 0.62,
    metalness: 0.02,
    backHex: '#F3F0EA'
  },
  roble_kendal: {
    id: 'roble_kendal',
    label: 'Roble Claro',
    short: 'Roble',
    swatch: '#C8A274',
    grain: 'oak',
    baseHex: '#CAA474',
    grainHex: '#9C7346',
    roughness: 0.56,
    metalness: 0.02,
    backHex: '#E8DEC9'
  },
  nogal_terracota: {
    id: 'nogal_terracota',
    label: 'Nogal Oscuro',
    short: 'Nogal',
    swatch: '#6F4529',
    grain: 'walnut',
    baseHex: '#6E4427',
    grainHex: '#3F2312',
    roughness: 0.48,
    metalness: 0.04,
    backHex: '#593720'
  },
  paraiso: {
    id: 'paraiso',
    label: 'Paraíso Natural',
    short: 'Paraíso',
    swatch: '#DFC49F',
    grain: 'paraiso',
    baseHex: '#DFC49F',
    grainHex: '#BD9B6F',
    roughness: 0.54,
    metalness: 0.02,
    backHex: '#EDE0CA'
  },
  gris_grafito: {
    id: 'gris_grafito',
    label: 'Grafito Mate',
    short: 'Grafito',
    swatch: '#424447',
    grain: 'matte',
    baseHex: '#434548',
    grainHex: '#323437',
    roughness: 0.58,
    metalness: 0.08,
    backHex: '#383A3D'
  },
  negro_satin: {
    id: 'negro_satin',
    label: 'Negro Satinado',
    short: 'Negro',
    swatch: '#1F1F21',
    grain: 'satin',
    baseHex: '#202022',
    grainHex: '#121214',
    roughness: 0.36,
    metalness: 0.14,
    backHex: '#1C1C1E'
  }
};

const TEMPLATES = {
  bajo_mesada: {
    id: 'bajo_mesada',
    name: 'Bajo Mesada',
    subtitle: 'Cocina & Lavadero',
    bounds: {
      ancho: { min: 80, max: 400, step: 5, label: 'Ancho' },
      alto: { min: 70, max: 110, step: 1, label: 'Alto' },
      profundidad: { min: 45, max: 80, step: 1, label: 'Profundidad' },
      puertas: { min: 0, max: 6, step: 1, label: 'Puertas' },
      cajones: { min: 0, max: 4, step: 1, label: 'Cajones' },
      estantes: { min: 0, max: 4, step: 1, label: 'Estantes' },
      divisiones: { min: 0, max: 0, step: 1, label: 'Divisiones' }
    },
    defaults: {
      template: 'bajo_mesada',
      ancho: 200,
      alto: 85,
      profundidad: 60,
      puertas: 3,
      cajones: 3,
      estantes: 2,
      divisiones: 0,
      acabado: 'roble_kendal',
      mesada: true,
      patasHierro: false,
      corredizas: false,
      nichoAbierto: false
    },
    supports: { mesada: true, patasHierro: false, corredizas: false, nichoAbierto: false }
  },
  placard: {
    id: 'placard',
    name: 'Placard / Ropero',
    subtitle: 'Dormitorio & Vestidor',
    bounds: {
      ancho: { min: 80, max: 360, step: 5, label: 'Ancho' },
      alto: { min: 160, max: 260, step: 5, label: 'Alto' },
      profundidad: { min: 45, max: 75, step: 1, label: 'Profundidad' },
      puertas: { min: 2, max: 6, step: 1, label: 'Puertas' },
      cajones: { min: 0, max: 6, step: 1, label: 'Cajones' },
      estantes: { min: 1, max: 6, step: 1, label: 'Estantes' },
      divisiones: { min: 0, max: 0, step: 1, label: 'Divisiones' }
    },
    defaults: {
      template: 'placard',
      ancho: 180,
      alto: 220,
      profundidad: 60,
      puertas: 3,
      cajones: 3,
      estantes: 4,
      divisiones: 0,
      acabado: 'blanco_mate',
      mesada: false,
      patasHierro: false,
      corredizas: true,
      nichoAbierto: false
    },
    supports: { mesada: false, patasHierro: false, corredizas: true, nichoAbierto: false }
  },
  mesa: {
    id: 'mesa',
    name: 'Mesa / Escritorio',
    subtitle: 'Estudio & Comedor',
    bounds: {
      ancho: { min: 80, max: 300, step: 5, label: 'Ancho' },
      alto: { min: 65, max: 110, step: 1, label: 'Alto' },
      profundidad: { min: 50, max: 120, step: 5, label: 'Profundidad' },
      puertas: { min: 0, max: 0, step: 1, label: 'Puertas' },
      cajones: { min: 0, max: 3, step: 1, label: 'Cajones' },
      estantes: { min: 0, max: 0, step: 1, label: 'Estantes' },
      divisiones: { min: 0, max: 0, step: 1, label: 'Divisiones' }
    },
    defaults: {
      template: 'mesa',
      ancho: 160,
      alto: 75,
      profundidad: 80,
      puertas: 0,
      cajones: 2,
      estantes: 0,
      divisiones: 0,
      acabado: 'paraiso',
      mesada: false,
      patasHierro: true,
      corredizas: false,
      nichoAbierto: false
    },
    supports: { mesada: false, patasHierro: true, corredizas: false, nichoAbierto: false }
  },
  alacena: {
    id: 'alacena',
    name: 'Alacena Aérea',
    subtitle: 'Módulo Superior',
    bounds: {
      ancho: { min: 60, max: 280, step: 5, label: 'Ancho' },
      alto: { min: 50, max: 110, step: 5, label: 'Alto' },
      profundidad: { min: 30, max: 45, step: 1, label: 'Profundidad' },
      puertas: { min: 1, max: 5, step: 1, label: 'Puertas' },
      cajones: { min: 0, max: 0, step: 1, label: 'Cajones' },
      estantes: { min: 1, max: 3, step: 1, label: 'Estantes' },
      divisiones: { min: 0, max: 0, step: 1, label: 'Divisiones' }
    },
    defaults: {
      template: 'alacena',
      ancho: 160,
      alto: 75,
      profundidad: 35,
      puertas: 3,
      cajones: 0,
      estantes: 2,
      divisiones: 0,
      acabado: 'blanco_mate',
      mesada: false,
      patasHierro: false,
      corredizas: false,
      nichoAbierto: true
    },
    supports: { mesada: false, patasHierro: false, corredizas: false, nichoAbierto: true }
  },
  biblioteca: {
    id: 'biblioteca',
    name: 'Biblioteca Modular',
    subtitle: 'Living & Oficina',
    bounds: {
      ancho: { min: 60, max: 260, step: 5, label: 'Ancho' },
      alto: { min: 100, max: 240, step: 5, label: 'Alto' },
      profundidad: { min: 25, max: 45, step: 1, label: 'Profundidad' },
      puertas: { min: 0, max: 4, step: 1, label: 'Puertas inf.' },
      cajones: { min: 0, max: 0, step: 1, label: 'Cajones' },
      estantes: { min: 2, max: 7, step: 1, label: 'Estantes' },
      divisiones: { min: 1, max: 4, step: 1, label: 'Divisiones' }
    },
    defaults: {
      template: 'biblioteca',
      ancho: 150,
      alto: 200,
      profundidad: 35,
      puertas: 2,
      cajones: 0,
      estantes: 5,
      divisiones: 2,
      acabado: 'nogal_terracota',
      mesada: false,
      patasHierro: false,
      corredizas: false,
      nichoAbierto: false
    },
    supports: { mesada: false, patasHierro: false, corredizas: false, nichoAbierto: false }
  },
  rack_tv: {
    id: 'rack_tv',
    name: 'Rack / Aparador',
    subtitle: 'Living & Multimedia',
    bounds: {
      ancho: { min: 100, max: 260, step: 5, label: 'Ancho' },
      alto: { min: 40, max: 85, step: 1, label: 'Alto' },
      profundidad: { min: 35, max: 55, step: 1, label: 'Profundidad' },
      puertas: { min: 0, max: 4, step: 1, label: 'Puertas' },
      cajones: { min: 0, max: 3, step: 1, label: 'Cajones' },
      estantes: { min: 0, max: 2, step: 1, label: 'Estantes' },
      divisiones: { min: 0, max: 0, step: 1, label: 'Divisiones' }
    },
    defaults: {
      template: 'rack_tv',
      ancho: 180,
      alto: 58,
      profundidad: 42,
      puertas: 2,
      cajones: 2,
      estantes: 1,
      divisiones: 0,
      acabado: 'roble_kendal',
      mesada: false,
      patasHierro: true,
      corredizas: false,
      nichoAbierto: false
    },
    supports: { mesada: false, patasHierro: true, corredizas: false, nichoAbierto: false }
  }
};

const CURRENCY_PRESETS = {
  ARS: {
    moneda: 'ARS',
    placa18Precio: 68500,
    mdf3Precio: 24500,
    tapacantoMetro: 1650,
    bisagraPrecio: 2400,
    correderaParPrecio: 12500,
    tiradorPrecio: 2900,
    mesadaM2Precio: 165000,
    hierroEstructuraPrecio: 82000,
    barralPrecio: 14500,
    kitCorredizoPrecio: 44000,
    valorHoraTaller: 9800
  },
  CLP: {
    moneda: 'CLP',
    placa18Precio: 54000,
    mdf3Precio: 18500,
    tapacantoMetro: 1100,
    bisagraPrecio: 1900,
    correderaParPrecio: 9500,
    tiradorPrecio: 2400,
    mesadaM2Precio: 135000,
    hierroEstructuraPrecio: 68000,
    barralPrecio: 12000,
    kitCorredizoPrecio: 36000,
    valorHoraTaller: 8500
  },
  USD: {
    moneda: 'USD',
    placa18Precio: 62,
    mdf3Precio: 22,
    tapacantoMetro: 1.5,
    bisagraPrecio: 2.2,
    correderaParPrecio: 11.5,
    tiradorPrecio: 2.6,
    mesadaM2Precio: 150,
    hierroEstructuraPrecio: 75,
    barralPrecio: 13,
    kitCorredizoPrecio: 40,
    valorHoraTaller: 11
  }
};

const DEFAULT_SETTINGS = {
  nombreTaller: 'Atelier Madera & Oficio',
  ciudad: 'Buenos Aires',
  whatsapp: '',
  aliasPago: '',
  licencia: 'PRO-ATELIER',
  logoDataUrl: '',
  condiciones: 'Presupuesto válido por el plazo indicado. Seña para congelar precio de placas y herrajes. Saldo al momento de entrega / instalación.',
  ...CURRENCY_PRESETS.ARS,
  desperdicioPct: 12,
  margenPct: 45,
  senaPct: 50,
  validezDias: 7,
  sbUrl: '',
  sbKey: ''
};

function clampNumber(val, min, max, fallback) {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function clampParams(rawParams = {}) {
  const tplKey = TEMPLATES[rawParams.template] ? rawParams.template : 'bajo_mesada';
  const tpl = TEMPLATES[tplKey];
  const defs = tpl.defaults;
  const b = tpl.bounds;

  return {
    template: tplKey,
    ancho: clampNumber(rawParams.ancho, b.ancho.min, b.ancho.max, defs.ancho),
    alto: clampNumber(rawParams.alto, b.alto.min, b.alto.max, defs.alto),
    profundidad: clampNumber(rawParams.profundidad, b.profundidad.min, b.profundidad.max, defs.profundidad),
    puertas: clampNumber(rawParams.puertas, b.puertas.min, b.puertas.max, defs.puertas),
    cajones: clampNumber(rawParams.cajones, b.cajones.min, b.cajones.max, defs.cajones),
    estantes: clampNumber(rawParams.estantes, b.estantes.min, b.estantes.max, defs.estantes),
    divisiones: clampNumber(rawParams.divisiones, b.divisiones.min, b.divisiones.max, defs.divisiones),
    acabado: FINISHES[rawParams.acabado] ? rawParams.acabado : defs.acabado,
    mesada: tpl.supports.mesada ? (rawParams.mesada !== undefined ? Boolean(rawParams.mesada) : defs.mesada) : false,
    patasHierro: tpl.supports.patasHierro ? (rawParams.patasHierro !== undefined ? Boolean(rawParams.patasHierro) : defs.patasHierro) : false,
    corredizas: tpl.supports.corredizas ? (rawParams.corredizas !== undefined ? Boolean(rawParams.corredizas) : defs.corredizas) : false,
    nichoAbierto: tpl.supports.nichoAbierto ? (rawParams.nichoAbierto !== undefined ? Boolean(rawParams.nichoAbierto) : defs.nichoAbierto) : false
  };
}

function roundDim(val) {
  return Math.round(val * 10) / 10;
}

function makePiece({ nombre, material = 'Melamina 18mm', cantidad = 1, largo_cm, ancho_cm, espesor_mm = 18, cantosLargo = 2, cantosAncho = 0 }) {
  const q = Math.max(0, Math.round(cantidad));
  const L = Math.max(0.5, roundDim(largo_cm));
  const A = Math.max(0.5, roundDim(ancho_cm));
  const areaUnit = (L * A) / 10000;
  const tapacantoUnit = ((cantosLargo * L) + (cantosAncho * A)) / 100;
  return {
    nombre,
    material,
    cantidad: q,
    largo_cm: L,
    ancho_cm: A,
    espesor_mm,
    area_m2: roundDim(areaUnit * q * 100) / 100,
    area_exacta_m2: areaUnit * q,
    tapacanto_ml: roundDim(tapacantoUnit * q * 10) / 10
  };
}

function addDrawerPieces(piezas, { cajones, bayW, bayH, depth }) {
  if (cajones <= 0) return;
  const frontH = Math.max(11, (bayH / cajones) - 0.4);
  const sideD = Math.max(25, depth - 10);
  const sideH = Math.min(18, Math.max(10, frontH - 4));
  const innerW = Math.max(15, bayW - 5.2);

  piezas.push(makePiece({
    nombre: 'Frente de cajón',
    cantidad: cajones,
    largo_cm: bayW - 0.4,
    ancho_cm: frontH,
    cantosLargo: 2,
    cantosAncho: 2
  }));
  piezas.push(makePiece({
    nombre: 'Laterales de cajón',
    cantidad: cajones * 2,
    largo_cm: sideD,
    ancho_cm: sideH,
    cantosLargo: 1,
    cantosAncho: 0
  }));
  piezas.push(makePiece({
    nombre: 'Frente/Contrafrente interno cajón',
    cantidad: cajones * 2,
    largo_cm: innerW,
    ancho_cm: sideH,
    cantosLargo: 1,
    cantosAncho: 0
  }));
  piezas.push(makePiece({
    nombre: 'Fondo de cajón',
    material: 'MDF 3mm',
    cantidad: cajones,
    largo_cm: innerW + 1.4,
    ancho_cm: sideD,
    espesor_mm: 3,
    cantosLargo: 0,
    cantosAncho: 0
  }));
}

function roundMoneyNice(value, currency) {
  if (currency === 'USD') {
    return Math.round(value);
  }
  return Math.round(value / 100) * 100;
}

function formatMoney(amount, currency = 'ARS') {
  const num = Number(amount) || 0;
  if (currency === 'USD') {
    return `US$ ${new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.round(num))}`;
  }
  if (currency === 'CLP') {
    return `CLP $${new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }).format(Math.round(num))}`;
  }
  return `$ ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(Math.round(num))}`;
}

function calculateBOM(rawParams, rawSettings = DEFAULT_SETTINGS) {
  const params = clampParams(rawParams);
  const s = { ...DEFAULT_SETTINGS, ...rawSettings };
  const T = BOARD_THICKNESS_CM; // 1.8
  const W = params.ancho;
  const H = params.alto;
  const D = params.profundidad;

  const piezas = [];
  let bisagras = 0;
  let correderas = 0;
  let tiradores = 0;
  let barrales = 0;
  let kitsCorredizo = 0;
  let areaMesadaM2 = 0;
  let incluyeEstructuraHierro = false;

  if (params.template === 'bajo_mesada') {
    const zH = 10;
    const mesadaH = params.mesada ? 3.0 : 0;
    const bodyH = H - zH - mesadaH;
    const boxD = D - 2.0;

    piezas.push(makePiece({ nombre: 'Laterales de módulo', cantidad: 2, largo_cm: bodyH, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 1 }));
    piezas.push(makePiece({ nombre: 'Piso de módulo', cantidad: 1, largo_cm: W - 2 * T, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 0 }));
    if (params.mesada) {
      piezas.push(makePiece({ nombre: 'Amarre superior (travesaños)', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: 10, cantosLargo: 1, cantosAncho: 0 }));
    } else {
      piezas.push(makePiece({ nombre: 'Tapa superior', cantidad: 1, largo_cm: W - 2 * T, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 0 }));
    }
    piezas.push(makePiece({ nombre: 'Zócalo frontal y trasero', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: zH, cantosLargo: 1, cantosAncho: 0 }));

    const hasDrawers = params.cajones > 0;
    const hasDoors = params.puertas > 0;
    let doorBayW = W - 2 * T;
    let drawerBayW = 0;

    if (hasDrawers && hasDoors) {
      drawerBayW = Math.min(62, Math.max(40, (W - 2 * T) * 0.34));
      doorBayW = (W - 2 * T) - drawerBayW - T;
      piezas.push(makePiece({ nombre: 'Divisor vertical interno', cantidad: 1, largo_cm: bodyH - T, ancho_cm: boxD - 1, cantosLargo: 1, cantosAncho: 0 }));
    } else if (hasDrawers) {
      drawerBayW = W - 2 * T;
      doorBayW = 0;
    }

    if (params.estantes > 0 && doorBayW > 0) {
      piezas.push(makePiece({ nombre: 'Estantes regulables', cantidad: params.estantes, largo_cm: doorBayW, ancho_cm: boxD - 4, cantosLargo: 1, cantosAncho: 0 }));
    }

    if (hasDoors) {
      const doorW = ((hasDrawers ? doorBayW + T : W) / params.puertas) - 0.3;
      piezas.push(makePiece({ nombre: 'Puertas batientes', cantidad: params.puertas, largo_cm: bodyH - 0.4, ancho_cm: doorW, cantosLargo: 2, cantosAncho: 2 }));
      bisagras = params.puertas * (bodyH > 90 ? 3 : 2);
      tiradores += params.puertas;
    }

    if (hasDrawers) {
      addDrawerPieces(piezas, { cajones: params.cajones, bayW: drawerBayW, bayH: bodyH, depth: boxD });
      correderas = params.cajones;
      tiradores += params.cajones;
    }

    piezas.push(makePiece({ nombre: 'Fondo general', material: 'MDF 3mm', cantidad: 1, largo_cm: W - 1, ancho_cm: bodyH - 1, espesor_mm: 3, cantosLargo: 0, cantosAncho: 0 }));

    if (params.mesada) {
      const mW = roundDim(W + 2);
      const mD = roundDim(D + 2);
      areaMesadaM2 = roundDim((mW * mD) / 10000);
      piezas.push(makePiece({ nombre: 'Mesada superior (30mm)', material: 'Mesada', cantidad: 1, largo_cm: mW, ancho_cm: mD, espesor_mm: 30, cantosLargo: 0, cantosAncho: 0 }));
    }
  } else if (params.template === 'placard') {
    const zH = 8;
    const bodyH = H - zH;
    const doorOffset = params.corredizas ? 6.0 : 2.0;
    const boxD = D - doorOffset;
    const bays = W >= 220 ? 3 : 2;
    const dividers = bays - 1;
    const bayW = (W - 2 * T - dividers * T) / bays;

    piezas.push(makePiece({ nombre: 'Laterales principales', cantidad: 2, largo_cm: bodyH, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 1 }));
    piezas.push(makePiece({ nombre: 'Piso y Techo', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 0 }));
    piezas.push(makePiece({ nombre: 'Zócalo base', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: zH, cantosLargo: 1, cantosAncho: 0 }));
    if (dividers > 0) {
      piezas.push(makePiece({ nombre: 'Divisores verticales internos', cantidad: dividers, largo_cm: bodyH - 2 * T, ancho_cm: boxD - 1, cantosLargo: 1, cantosAncho: 0 }));
    }
    piezas.push(makePiece({ nombre: 'Estante baulera superior', cantidad: bays, largo_cm: bayW, ancho_cm: boxD - 2, cantosLargo: 1, cantosAncho: 0 }));
    if (params.estantes > 0) {
      piezas.push(makePiece({ nombre: 'Estantes internos', cantidad: params.estantes, largo_cm: bayW, ancho_cm: boxD - 3, cantosLargo: 1, cantosAncho: 0 }));
    }

    const doorW = params.corredizas ? (W / params.puertas) + 3.0 : (W / params.puertas) - 0.3;
    piezas.push(makePiece({
      nombre: params.corredizas ? 'Puertas corredizas' : 'Puertas batientes',
      cantidad: params.puertas,
      largo_cm: bodyH - 0.5,
      ancho_cm: doorW,
      cantosLargo: 2,
      cantosAncho: 2
    }));

    if (params.corredizas) {
      kitsCorredizo = 1;
      tiradores += params.puertas;
    } else {
      bisagras = params.puertas * (bodyH > 200 ? 4 : 3);
      tiradores += params.puertas;
    }

    if (params.cajones > 0) {
      const cajoneraH = Math.min(85, params.cajones * 18);
      addDrawerPieces(piezas, { cajones: params.cajones, bayW, bayH: cajoneraH, depth: boxD });
      correderas = params.cajones;
      tiradores += params.cajones;
    }

    barrales = 1;
    piezas.push(makePiece({ nombre: 'Fondo completo', material: 'MDF 3mm', cantidad: 1, largo_cm: W - 0.6, ancho_cm: bodyH - 0.6, espesor_mm: 3, cantosLargo: 0, cantosAncho: 0 }));
  } else if (params.template === 'mesa') {
    // Tapa regruesada 36mm (doble capa 18mm)
    piezas.push(makePiece({ nombre: 'Tapa principal (doble placa 36mm)', cantidad: 2, largo_cm: W, ancho_cm: D, cantosLargo: 2, cantosAncho: 2 }));

    if (params.patasHierro) {
      incluyeEstructuraHierro = true;
      piezas.push(makePiece({ nombre: 'Patas estructurales hierro U', material: 'Hierro', cantidad: 2, largo_cm: H - 3.6, ancho_cm: D - 8, espesor_mm: 40, cantosLargo: 0, cantosAncho: 0 }));
    } else {
      const legH = H - 3.6;
      piezas.push(makePiece({ nombre: 'Patas macizas melamina (dobles)', cantidad: 8, largo_cm: legH, ancho_cm: 8, cantosLargo: 2, cantosAncho: 1 }));
      piezas.push(makePiece({ nombre: 'Faldones estructurales largos', cantidad: 2, largo_cm: W - 18, ancho_cm: 10, cantosLargo: 1, cantosAncho: 0 }));
      piezas.push(makePiece({ nombre: 'Faldones laterales cortos', cantidad: 2, largo_cm: D - 18, ancho_cm: 10, cantosLargo: 1, cantosAncho: 0 }));
    }

    if (params.cajones > 0) {
      const drawerZoneW = W - 20;
      const singleW = drawerZoneW / params.cajones;
      piezas.push(makePiece({ nombre: 'Base caja portalápices / cajones', cantidad: 1, largo_cm: drawerZoneW, ancho_cm: D - 10, cantosLargo: 1, cantosAncho: 2 }));
      piezas.push(makePiece({ nombre: 'Divisores caja cajones', cantidad: params.cajones + 1, largo_cm: D - 10, ancho_cm: 14, cantosLargo: 1, cantosAncho: 0 }));
      addDrawerPieces(piezas, { cajones: params.cajones, bayW: singleW - 1.2, bayH: 14, depth: D - 6 });
      correderas = params.cajones;
      tiradores = params.cajones;
    }
  } else if (params.template === 'alacena') {
    const boxD = D - 2.0;
    piezas.push(makePiece({ nombre: 'Laterales', cantidad: 2, largo_cm: H, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 2 }));
    piezas.push(makePiece({ nombre: 'Piso y Techo', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 0 }));

    const doorH = params.nichoAbierto ? Math.round(H * 0.72) : H - 0.4;
    if (params.nichoAbierto) {
      piezas.push(makePiece({ nombre: 'Estante divisor nicho inferior', cantidad: 1, largo_cm: W - 2 * T, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 0 }));
    }
    if (params.estantes > 0) {
      piezas.push(makePiece({ nombre: 'Estantes internos', cantidad: params.estantes, largo_cm: W - 2 * T, ancho_cm: boxD - 2.5, cantosLargo: 1, cantosAncho: 0 }));
    }

    const doorW = (W / params.puertas) - 0.3;
    piezas.push(makePiece({ nombre: 'Puertas batientes', cantidad: params.puertas, largo_cm: doorH, ancho_cm: doorW, cantosLargo: 2, cantosAncho: 2 }));
    bisagras = params.puertas * 2;
    tiradores = params.puertas;
    piezas.push(makePiece({ nombre: 'Fondo general', material: 'MDF 3mm', cantidad: 1, largo_cm: W - 0.8, ancho_cm: H - 0.8, espesor_mm: 3, cantosLargo: 0, cantosAncho: 0 }));
  } else if (params.template === 'biblioteca') {
    const zH = 6;
    const bodyH = H - zH;
    const cols = params.divisiones + 1;
    const bayW = (W - 2 * T - params.divisiones * T) / cols;

    piezas.push(makePiece({ nombre: 'Laterales exteriores', cantidad: 2, largo_cm: bodyH, ancho_cm: D, cantosLargo: 1, cantosAncho: 2 }));
    piezas.push(makePiece({ nombre: 'Piso y Techo', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: D, cantosLargo: 1, cantosAncho: 0 }));
    piezas.push(makePiece({ nombre: 'Zócalo inferior', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: zH, cantosLargo: 1, cantosAncho: 0 }));

    if (params.divisiones > 0) {
      piezas.push(makePiece({ nombre: 'Montantes verticales', cantidad: params.divisiones, largo_cm: bodyH - 2 * T, ancho_cm: D - 0.6, cantosLargo: 1, cantosAncho: 0 }));
    }

    piezas.push(makePiece({
      nombre: 'Estantes modulares',
      cantidad: params.estantes * cols,
      largo_cm: bayW,
      ancho_cm: D - 0.8,
      cantosLargo: 1,
      cantosAncho: 0
    }));

    if (params.puertas > 0) {
      const doorH = Math.min(72, Math.round(bodyH * 0.35));
      const doorW = (W / Math.max(cols, params.puertas)) - 0.3;
      piezas.push(makePiece({ nombre: 'Puertas bajas', cantidad: params.puertas, largo_cm: doorH, ancho_cm: doorW, cantosLargo: 2, cantosAncho: 2 }));
      bisagras = params.puertas * 2;
      tiradores = params.puertas;
    }

    piezas.push(makePiece({ nombre: 'Fondo completo', material: 'MDF 3mm', cantidad: 1, largo_cm: W - 0.8, ancho_cm: bodyH - 0.8, espesor_mm: 3, cantosLargo: 0, cantosAncho: 0 }));
  } else if (params.template === 'rack_tv') {
    const legH = params.patasHierro ? 16 : 8;
    const bodyH = H - legH;
    const boxD = D - 2.0;

    if (params.patasHierro) {
      incluyeEstructuraHierro = true;
      piezas.push(makePiece({ nombre: 'Base / patas hierro escandinavas', material: 'Hierro', cantidad: 4, largo_cm: legH, ancho_cm: 4, espesor_mm: 30, cantosLargo: 0, cantosAncho: 0 }));
    } else {
      piezas.push(makePiece({ nombre: 'Zócalo de apoyo', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: legH, cantosLargo: 1, cantosAncho: 0 }));
    }

    piezas.push(makePiece({ nombre: 'Laterales', cantidad: 2, largo_cm: bodyH, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 1 }));
    piezas.push(makePiece({ nombre: 'Piso y Tapa superior', cantidad: 2, largo_cm: W - 2 * T, ancho_cm: boxD, cantosLargo: 1, cantosAncho: 0 }));

    const modules = (params.puertas > 0 ? 1 : 0) + (params.cajones > 0 ? 1 : 0) + (params.estantes > 0 ? 1 : 0);
    const dividers = Math.max(0, modules - 1);
    const bayW = (W - 2 * T - dividers * T) / Math.max(1, modules);

    if (dividers > 0) {
      piezas.push(makePiece({ nombre: 'Divisores internos', cantidad: dividers, largo_cm: bodyH - 2 * T, ancho_cm: boxD - 1, cantosLargo: 1, cantosAncho: 0 }));
    }
    if (params.estantes > 0) {
      piezas.push(makePiece({ nombre: 'Estantes multimedia', cantidad: params.estantes, largo_cm: bayW, ancho_cm: boxD - 2, cantosLargo: 1, cantosAncho: 0 }));
    }
    if (params.puertas > 0) {
      const doorW = (bayW / params.puertas) * (modules === 1 ? 1 : 1) - 0.3;
      const totalDoorSpan = params.cajones === 0 && params.estantes === 0 ? (W / params.puertas) - 0.3 : Math.max(28, doorW);
      piezas.push(makePiece({ nombre: 'Puertas frontales', cantidad: params.puertas, largo_cm: bodyH - 0.4, ancho_cm: totalDoorSpan, cantosLargo: 2, cantosAncho: 2 }));
      bisagras = params.puertas * 2;
      tiradores += params.puertas;
    }
    if (params.cajones > 0) {
      addDrawerPieces(piezas, { cajones: params.cajones, bayW, bayH: bodyH - 2 * T, depth: boxD });
      correderas = params.cajones;
      tiradores += params.cajones;
    }

    piezas.push(makePiece({ nombre: 'Fondo pasacables', material: 'MDF 3mm', cantidad: 1, largo_cm: W - 1, ancho_cm: bodyH - 1, espesor_mm: 3, cantosLargo: 0, cantosAncho: 0 }));
  }

  // Totales de área y tapacanto
  let areaMelaminaNeta = 0;
  let areaMdfNeta = 0;
  let tapacantoMl = 0;
  let totalPiezas = 0;

  for (const p of piezas) {
    totalPiezas += p.cantidad;
    tapacantoMl += p.tapacanto_ml;
    if (p.material === 'Melamina 18mm') {
      areaMelaminaNeta += p.area_exacta_m2;
    } else if (p.material === 'MDF 3mm') {
      areaMdfNeta += p.area_exacta_m2;
    }
  }

  tapacantoMl = Math.round(tapacantoMl * 10) / 10;
  const desperdicioFactor = 1 + (Math.max(0, Number(s.desperdicioPct) || 0) / 100);
  const areaMelaminaConDesp = areaMelaminaNeta * desperdicioFactor;
  const areaMdfConDesp = areaMdfNeta * desperdicioFactor;

  const placas18Exactas = areaMelaminaConDesp / BOARD_AREA_M2;
  const placas18Comprar = Math.max(1, Math.ceil(placas18Exactas));
  const placas3Exactas = areaMdfConDesp / BOARD_AREA_M2;
  const placas3Comprar = areaMdfNeta > 0 ? Math.max(1, Math.ceil(placas3Exactas)) : 0;

  const horasTaller = Math.max(
    2.5,
    Math.round((
      2.0 +
      areaMelaminaNeta * 0.75 +
      params.puertas * 0.65 +
      params.cajones * 1.35 +
      params.estantes * 0.25 +
      (params.mesada ? 1.5 : 0) +
      (incluyeEstructuraHierro ? 1.5 : 0) +
      (params.corredizas ? 1.5 : 0)
    ) * 2) / 2
  );

  // Costeo monetario
  const costoMelamina = placas18Comprar * (Number(s.placa18Precio) || 0);
  const costoMdf = placas3Comprar * (Number(s.mdf3Precio) || 0);
  const costoTapacanto = Math.ceil(tapacantoMl) * (Number(s.tapacantoMetro) || 0);
  const costoHerrajes =
    bisagras * (Number(s.bisagraPrecio) || 0) +
    correderas * (Number(s.correderaParPrecio) || 0) +
    tiradores * (Number(s.tiradorPrecio) || 0) +
    barrales * (Number(s.barralPrecio) || 0) +
    kitsCorredizo * (Number(s.kitCorredizoPrecio) || 0);

  const costoMesada = params.mesada ? areaMesadaM2 * (Number(s.mesadaM2Precio) || 0) : 0;
  const costoHierro = incluyeEstructuraHierro ? (Number(s.hierroEstructuraPrecio) || 0) : 0;
  const costoExtras = costoMesada + costoHierro;

  const costoMateriales = costoMelamina + costoMdf + costoTapacanto + costoHerrajes + costoExtras;
  const costoManoObra = horasTaller * (Number(s.valorHoraTaller) || 0);
  const costoTotal = costoMateriales + costoManoObra;

  const margenFactor = 1 + (Math.max(0, Number(s.margenPct) || 0) / 100);
  const precioFinal = roundMoneyNice(costoTotal * margenFactor, s.moneda);
  const gananciaEstimada = precioFinal - costoTotal;
  const senaPct = Math.min(100, Math.max(0, Number(s.senaPct) || 50));
  const sena = roundMoneyNice(precioFinal * (senaPct / 100), s.moneda);
  const saldo = precioFinal - sena;

  return {
    params,
    piezas,
    resumen: {
      totalPiezas,
      areaMelaminaNetaM2: Math.round(areaMelaminaNeta * 100) / 100,
      areaMelaminaConDespM2: Math.round(areaMelaminaConDesp * 100) / 100,
      placas18Exactas: Math.round(placas18Exactas * 100) / 100,
      placas18Comprar,
      areaMdfNetaM2: Math.round(areaMdfNeta * 100) / 100,
      placas3Comprar,
      tapacantoMl,
      areaMesadaM2,
      horasTaller
    },
    herrajes: {
      bisagras,
      correderas,
      tiradores,
      barrales,
      kitsCorredizo,
      incluyeEstructuraHierro
    },
    costos: {
      costoMelamina,
      costoMdf,
      costoTapacanto,
      costoHerrajes,
      costoMesada,
      costoHierro,
      costoExtras,
      costoMateriales,
      costoManoObra,
      costoTotal,
      gananciaEstimada,
      precioFinal,
      sena,
      saldo,
      senaPct,
      moneda: s.moneda
    }
  };
}

  PV.BOM = {
    BOARD_AREA_M2,
    BOARD_THICKNESS_CM,
    FINISHES,
    TEMPLATES,
    CURRENCY_PRESETS,
    DEFAULT_SETTINGS,
    clampParams,
    formatMoney,
    calculateBOM
  };
})(window.PresuVoz = window.PresuVoz || {});
