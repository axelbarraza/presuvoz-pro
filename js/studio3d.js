/**
 * PresuVoz Pro — Motor Paramétrico 3D Clásico Cero-CORS (Three.js r147 + Fallback Isométrico 2D)
 * Geometría real articulada en metros (1.8 cm = 0.018), texturas procedurales Canvas,
 * apertura animada de puertas a 75°, modo rayos X interior y snapshot PNG para PDF.
 */

(function (PV) {
  'use strict';

  const { FINISHES, TEMPLATES, clampParams, BOARD_THICKNESS_CM } = PV.BOM;
  const T = BOARD_THICKNESS_CM / 100; // 0.018 m

  function applyRendererColorSpace(renderer, THREE) {
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
      renderer.outputEncoding = THREE.sRGBEncoding;
    }
  }

  function applyTextureColorSpace(tex, THREE) {
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    } else if ('encoding' in tex && THREE.sRGBEncoding) {
      tex.encoding = THREE.sRGBEncoding;
    }
  }

  function shadeHex(hex, factor) {
    const clean = String(hex || '#C8A274').replace('#', '');
    if (clean.length !== 6) return hex;
    const clampByte = (n) => Math.max(0, Math.min(255, Math.round(n)));
    const r = clampByte(parseInt(clean.slice(0, 2), 16) * factor);
    const g = clampByte(parseInt(clean.slice(2, 4), 16) * factor);
    const b = clampByte(parseInt(clean.slice(4, 6), 16) * factor);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }

function hasWebGLSupport() {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl') || testCanvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch (_) {
    return false;
  }
}

/**
 * Crea textura procedural Canvas 2D realista para cada acabado
 */
function buildProceduralWoodCanvas(finish) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = finish.baseHex;
  ctx.fillRect(0, 0, 512, 512);

  if (finish.grain === 'matte' || finish.grain === 'satin') {
    // Micro textura arquitectónica suave (melamina lisa)
    ctx.fillStyle = finish.grainHex;
    for (let i = 0; i < 2400; i++) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 24634.6345) % 1;
      const px = Math.abs(x) * 512;
      const py = Math.abs(y) * 512;
      ctx.globalAlpha = finish.grain === 'satin' ? 0.06 : 0.04;
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  // Vetas orgánicas de madera (Roble, Nogal, Paraíso)
  const bandCount = finish.grain === 'walnut' ? 95 : 75;
  for (let i = 0; i < bandCount; i++) {
    const yBase = (i / bandCount) * 512;
    const thickness = finish.grain === 'walnut' ? (1.2 + (i % 4) * 0.9) : (0.9 + (i % 3) * 0.7);
    ctx.beginPath();
    ctx.strokeStyle = finish.grainHex;
    ctx.lineWidth = thickness;
    ctx.globalAlpha = finish.grain === 'paraiso' ? (0.09 + (i % 5) * 0.025) : (0.12 + (i % 5) * 0.035);

    const freq = 0.012 + (i % 7) * 0.002;
    const amp = finish.grain === 'oak' ? 5.5 : 3.2;
    const phase = i * 0.65;
    for (let x = 0; x <= 512; x += 16) {
      const y = yBase + Math.sin(x * freq + phase) * amp + Math.cos(x * 0.03 + i) * 1.4;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Poros finos longitudinales
  ctx.strokeStyle = finish.grainHex;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 160; i++) {
    const rx = Math.abs((Math.sin(i * 45.164) * 9371.13) % 1) * 480;
    const ry = Math.abs((Math.cos(i * 19.317) * 6134.81) % 1) * 512;
    const len = 18 + (i % 5) * 14;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + len, ry + Math.sin(i) * 1.5);
    ctx.stroke();
  }

  // Nudos suaves en roble y nogal
  if (finish.grain === 'oak' || finish.grain === 'walnut') {
    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = finish.grainHex;
    const knots = [
      { cx: 140, cy: 170, rx: 32, ry: 8 },
      { cx: 360, cy: 380, rx: 26, ry: 7 }
    ];
    for (const k of knots) {
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.ellipse(k.cx, k.cy, k.rx * (r * 0.32), k.ry * (r * 0.32), 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  ctx.globalAlpha = 1;
  return canvas;
}

function buildStoneCounterCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#EAE5DC';
  ctx.fillRect(0, 0, 256, 256);

  // Vetas suaves cuarzo / travertino
  ctx.strokeStyle = '#CFC7BA';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * 30 + 10);
    ctx.bezierCurveTo(85, i * 30 - 6, 170, i * 30 + 22, 256, i * 30 + 6);
    ctx.stroke();
  }

  // Motas minerales
  for (let i = 0; i < 650; i++) {
    const x = Math.abs((Math.sin(i * 17.31) * 4123.1) % 1) * 256;
    const y = Math.abs((Math.cos(i * 63.79) * 2917.4) % 1) * 256;
    ctx.fillStyle = i % 3 === 0 ? '#B7AEA0' : '#FFFFFF';
    ctx.globalAlpha = 0.28;
    ctx.fillRect(x, y, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function buildContactShadowCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 20, 128, 128, 124);
  grad.addColorStop(0, 'rgba(28, 25, 23, 0.34)');
  grad.addColorStop(0.55, 'rgba(28, 25, 23, 0.16)');
  grad.addColorStop(0.85, 'rgba(28, 25, 23, 0.04)');
  grad.addColorStop(1, 'rgba(28, 25, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

  class Studio3DEngine {
    constructor() {
      this.canvas = null;
      this.mode = 'pending'; // 'webgl' | 'canvas2d'
      this.THREE = null;
      this.OrbitControls = null;

      this.scene = null;
      this.camera = null;
      this.renderer = null;
      this.controls = null;
      this.furnitureRoot = null;
      this.floorGroup = null;
      this.gridHelper = null;
      this.contactShadowMesh = null;

      this.params = clampParams(TEMPLATES.bajo_mesada.defaults);
      this.interiorOpen = false;
      this.openProgress = 0; // 0 = cerrado, 1 = puertas 75° + rayos X
      this.targetOpenProgress = 0;
      this.currentViewPreset = '3d';
      this.sceneStyle = 'showroom'; // 'showroom' | 'blueprint'

      this.animatedDoors = [];
      this.animatedDrawers = [];
      this.shellMeshes = [];
      this.edgeLines = [];
      this.materialCache = new Map();
      this.textureCache = new Map();

      this.cameraTransition = null;
      this.rafId = null;
      this.resizeObserver = null;
      this.disposed = false;

      // Fallback 2D state
      this.fallbackCtx = null;
      this.fallbackYaw = -0.62;
      this.fallbackPitch = 0.38;
      this.fallbackZoom = 1.0;
      this.fallbackDragging = false;
      this.fallbackLastPtr = { x: 0, y: 0 };
    }

    init(canvas) {
      this.canvas = canvas;
      if (!canvas) throw new Error('Canvas no encontrado para Studio3D');

      const THREE = window.THREE;
      const OrbitControlsCtor = THREE && (THREE.OrbitControls || window.OrbitControls);
      const webglOk = hasWebGLSupport() && Boolean(THREE) && Boolean(OrbitControlsCtor);

      if (webglOk) {
        try {
          this.THREE = THREE;
          this.OrbitControls = OrbitControlsCtor;
          this._initThreeScene();
          this.mode = 'webgl';
          this.updateFurniture(this.params);
          this.setView('3d', true);
          this._startLoop();
          return { mode: 'webgl' };
        } catch (err) {
          console.warn('Studio3D: Error inicializando WebGL, activando fallback isométrico 2D:', err);
        }
      }

      // Fallback limpio Canvas 2D isométrico (WebGL no disponible)
      this._initFallback2D();
      this.mode = 'canvas2d';
      this.updateFurniture(this.params);
      return { mode: 'canvas2d' };
    }

    _initThreeScene() {
      const THREE = this.THREE;
      const rect = this.canvas.parentElement?.getBoundingClientRect() || { width: 720, height: 520 };
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));

      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        preserveDrawingBuffer: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(w, h, false);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      applyRendererColorSpace(this.renderer, THREE);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;

      this.scene = new THREE.Scene();

      this.camera = new THREE.PerspectiveCamera(36, w / h, 0.05, 50);
      this.camera.position.set(2.4, 1.65, 2.8);

      this.controls = new this.OrbitControls(this.camera, this.canvas);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.07;
      this.controls.minDistance = 0.8;
      this.controls.maxDistance = 8.5;
      this.controls.maxPolarAngle = Math.PI * 0.495;
      this.controls.target.set(0, 0.45, 0);

      // Iluminación cálida de estudio Atelier
      const hemiLight = new THREE.HemisphereLight('#FFFDF8', '#D8CFC2', 1.15);
      hemiLight.position.set(0, 5, 0);
      this.scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#FFF6EA', 1.55);
      keyLight.position.set(3.2, 4.8, 3.6);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 1536;
      keyLight.shadow.mapSize.height = 1536;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 15;
      keyLight.shadow.camera.left = -2.8;
      keyLight.shadow.camera.right = 2.8;
      keyLight.shadow.camera.top = 2.8;
      keyLight.shadow.camera.bottom = -2.8;
      keyLight.shadow.bias = -0.0005;
      this.scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#EFEAE0', 0.55);
      fillLight.position.set(-3.0, 2.2, -2.5);
      this.scene.add(fillLight);

      // Suelo de estudio cálido + sombra de contacto suave + grilla arquitectónica
      this.floorGroup = new THREE.Group();
      const shadowPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 14),
        new THREE.ShadowMaterial({ opacity: 0.14, color: '#1C1917' })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.receiveShadow = true;
      this.floorGroup.add(shadowPlane);

      const contactTex = new THREE.CanvasTexture(buildContactShadowCanvas());
      applyTextureColorSpace(contactTex, THREE);
      this.contactShadowMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: contactTex,
          transparent: true,
          opacity: 0.78,
          depthWrite: false
        })
      );
      this.contactShadowMesh.rotation.x = -Math.PI / 2;
      this.contactShadowMesh.position.y = 0.0015;
      this.floorGroup.add(this.contactShadowMesh);

    this.gridHelper = new THREE.GridHelper(6.0, 24, '#B9AFA1', '#DED6C8');
    this.gridHelper.position.y = 0.001;
    this.gridHelper.material.transparent = true;
    this.gridHelper.material.opacity = 0.24;
    this.floorGroup.add(this.gridHelper);
    this.scene.add(this.floorGroup);

    this.furnitureRoot = new THREE.Group();
    this.scene.add(this.furnitureRoot);

    this.setSceneStyle(this.sceneStyle);
    this._bindResize();
  }

  setSceneStyle(style = 'showroom') {
    this.sceneStyle = style === 'blueprint' ? 'blueprint' : 'showroom';
    if (this.mode === 'canvas2d') {
      this._renderFallback2D();
      return this.sceneStyle;
    }
    if (this.gridHelper && this.gridHelper.material) {
      this.gridHelper.material.opacity = this.sceneStyle === 'blueprint' ? 0.68 : 0.24;
    }
    if (this.contactShadowMesh && this.contactShadowMesh.material) {
      this.contactShadowMesh.material.opacity = this.sceneStyle === 'blueprint' ? 0.42 : 0.80;
    }
    for (const item of this.edgeLines) {
      if (item.line && item.line.material) {
        item.line.material.opacity = this.sceneStyle === 'blueprint'
          ? (item.isFront ? 0.42 : 0.30)
          : (item.isFront ? 0.28 : 0.14);
      }
    }
    return this.sceneStyle;
  }

  _bindResize() {
    const parent = this.canvas.parentElement;
    if (!parent || typeof ResizeObserver === 'undefined') return;
    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
    });
    this.resizeObserver.observe(parent);
  }

  resize() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width));
    const h = Math.max(220, Math.round(rect.height));

    if (this.mode === 'webgl' && this.renderer && this.camera) {
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    } else if (this.mode === 'canvas2d') {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = w * dpr;
      this.canvas.height = h * dpr;
      this._renderFallback2D();
    }
  }

  _getWoodMaterial(finishKey, { transparentShell = false } = {}) {
    const THREE = this.THREE;
    const finish = FINISHES[finishKey] || FINISHES.roble_kendal;
    const cacheKey = `${finish.id}_${transparentShell ? 'shell' : 'solid'}`;

    if (this.materialCache.has(cacheKey)) {
      return this.materialCache.get(cacheKey);
    }

    let tex = this.textureCache.get(finish.id);
    if (!tex) {
      const canvas = buildProceduralWoodCanvas(finish);
      tex = new THREE.CanvasTexture(canvas);
      applyTextureColorSpace(tex, THREE);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1.2, 1.2);
      this.textureCache.set(finish.id, tex);
    }

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: finish.roughness,
      metalness: finish.metalness,
      transparent: transparentShell,
      opacity: 1.0
    });
    this.materialCache.set(cacheKey, mat);
    return mat;
  }

  _getBackMaterial(finishKey) {
    const THREE = this.THREE;
    const finish = FINISHES[finishKey] || FINISHES.roble_kendal;
    const cacheKey = `back_${finish.id}`;
    if (this.materialCache.has(cacheKey)) return this.materialCache.get(cacheKey);
    const mat = new THREE.MeshStandardMaterial({
      color: finish.backHex,
      roughness: 0.78,
      metalness: 0.02,
      transparent: true,
      opacity: 1.0
    });
    this.materialCache.set(cacheKey, mat);
    return mat;
  }

  _getSharedMaterial(kind) {
    const THREE = this.THREE;
    if (this.materialCache.has(kind)) return this.materialCache.get(kind);
    let mat;
    if (kind === 'brass') {
      mat = new THREE.MeshStandardMaterial({ color: '#B47B32', roughness: 0.28, metalness: 0.82 });
    } else if (kind === 'chrome') {
      mat = new THREE.MeshStandardMaterial({ color: '#D6D6DC', roughness: 0.18, metalness: 0.90 });
    } else if (kind === 'iron') {
      mat = new THREE.MeshStandardMaterial({ color: '#272523', roughness: 0.48, metalness: 0.55 });
    } else if (kind === 'stone') {
      const tex = new THREE.CanvasTexture(buildStoneCounterCanvas());
      applyTextureColorSpace(tex, THREE);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 1);
      mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.34, metalness: 0.05 });
    } else if (kind === 'drawerInner') {
      mat = new THREE.MeshStandardMaterial({ color: '#EDE7DC', roughness: 0.70, metalness: 0.02 });
    }
    this.materialCache.set(kind, mat);
    return mat;
  }

  _clearFurniture() {
    if (!this.furnitureRoot) return;
    while (this.furnitureRoot.children.length > 0) {
      const obj = this.furnitureRoot.children[0];
      obj.traverse((child) => {
        if ((child.isMesh || child.isLineSegments) && child.geometry) {
          child.geometry.dispose();
        }
        if (child.isLineSegments && child.material) {
          child.material.dispose();
        }
      });
      this.furnitureRoot.remove(obj);
    }
    this.animatedDoors = [];
    this.animatedDrawers = [];
    this.shellMeshes = [];
    this.edgeLines = [];
  }

  _addBox(parent, { w, h, d, x = 0, y = 0, z = 0, mat, shell = false, edgeHighlight = true, isFront = false }) {
    const THREE = this.THREE;
    const geom = new THREE.BoxGeometry(Math.max(0.002, w), Math.max(0.002, h), Math.max(0.002, d));
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (shell) this.shellMeshes.push(mesh);

    if (edgeHighlight) {
      const isDarkFinish = ['negro_satin', 'gris_grafito', 'nogal_terracota'].includes(this.params.acabado);
      const edgeColor = isDarkFinish ? (isFront ? '#DDD4C6' : '#C9BFB0') : '#1C1917';
      const baseOpacity = this.sceneStyle === 'blueprint'
        ? (isFront ? 0.42 : 0.30)
        : (isFront ? 0.28 : 0.14);

      const edges = new THREE.EdgesGeometry(geom);
      const line = new THREE.LineSegments(
        edges,
        new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: baseOpacity })
      );
      mesh.add(line);
      this.edgeLines.push({ line, isFront });

      // Bisel interior sutil en frentes de puertas/cajones para mayor definición en 3D y PDF
      if (isFront && w > 0.08 && h > 0.06) {
        const insetGeom = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(Math.max(0.01, w - 0.012), Math.max(0.01, h - 0.012), 0.001)
        );
        const insetLine = new THREE.LineSegments(
          insetGeom,
          new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: baseOpacity * 0.45 })
        );
        insetLine.position.z = d / 2 + 0.0006;
        mesh.add(insetLine);
        this.edgeLines.push({ line: insetLine, isFront: true });
      }
    }

    parent.add(mesh);
    return mesh;
  }

  _addHingedDoor(parent, { w, h, xCenter, yCenter, zFront, hingeSide = 'left', woodMat, handleMat, handlePos = 'middle' }) {
    const THREE = this.THREE;
    const pivot = new THREE.Group();
    const pivotX = hingeSide === 'left' ? xCenter - w / 2 : xCenter + w / 2;
    pivot.position.set(pivotX, yCenter, zFront);

    const doorOffsetX = hingeSide === 'left' ? w / 2 : -w / 2;
    const doorMesh = this._addBox(pivot, {
      w, h, d: T,
      x: doorOffsetX, y: 0, z: T / 2,
      mat: woodMat,
      shell: true,
      isFront: true
    });

    // Tirador de latón
    const handleX = hingeSide === 'left' ? w - 0.045 : -w + 0.045;
    let handleY = 0;
    if (handlePos === 'top') handleY = h / 2 - 0.10;
    if (handlePos === 'bottom') handleY = -h / 2 + 0.08;
    const handleH = Math.min(0.16, h * 0.25);

    this._addBox(pivot, {
      w: 0.012, h: handleH, d: 0.022,
      x: handleX, y: handleY, z: T + 0.011,
      mat: handleMat,
      shell: false,
      edgeHighlight: false
    });

    parent.add(pivot);
    this.animatedDoors.push({
      type: 'hinge',
      pivot,
      dir: hingeSide === 'left' ? -1 : 1,
      maxAngle: (75 * Math.PI) / 180,
      mesh: doorMesh
    });
  }

  _addDrawerStack(parent, { count, bayW, bayH, yStart, boxD, xCenter, zFront, woodMat, innerMat, handleMat }) {
    if (count <= 0) return;
    const THREE = this.THREE;
    const gap = 0.004;
    const frontH = (bayH - gap * (count + 1)) / count;
    const drawerD = Math.max(0.22, boxD - 0.06);
    const sideH = Math.min(0.16, Math.max(0.08, frontH - 0.04));

    for (let i = 0; i < count; i++) {
      const yCenter = yStart + gap + frontH / 2 + i * (frontH + gap);
      const drawerGroup = new THREE.Group();
      drawerGroup.position.set(xCenter, yCenter, 0);

      // Frente del cajón
      this._addBox(drawerGroup, {
        w: bayW - 0.004, h: frontH, d: T,
        x: 0, y: 0, z: zFront + T / 2,
        mat: woodMat,
        shell: true,
        isFront: true
      });

      // Tirador horizontal de latón centrado
      this._addBox(drawerGroup, {
        w: Math.min(0.16, bayW * 0.34), h: 0.012, d: 0.022,
        x: 0, y: 0, z: zFront + T + 0.011,
        mat: handleMat,
        edgeHighlight: false
      });

      // Caja interna visible al abrir
      const innerW = Math.max(0.12, bayW - 0.05);
      const boxZ = zFront - drawerD / 2;
      // Laterales cajón
      this._addBox(drawerGroup, { w: 0.015, h: sideH, d: drawerD, x: -innerW / 2 + 0.008, y: -0.01, z: boxZ, mat: innerMat });
      this._addBox(drawerGroup, { w: 0.015, h: sideH, d: drawerD, x: innerW / 2 - 0.008, y: -0.01, z: boxZ, mat: innerMat });
      // Trasera y piso cajón
      this._addBox(drawerGroup, { w: innerW - 0.03, h: sideH, d: 0.015, x: 0, y: -0.01, z: zFront - drawerD + 0.008, mat: innerMat });
      this._addBox(drawerGroup, { w: innerW - 0.02, h: 0.006, d: drawerD - 0.01, x: 0, y: -sideH / 2 - 0.005, z: boxZ, mat: innerMat });

      parent.add(drawerGroup);
      this.animatedDrawers.push({
        group: drawerGroup,
        baseZ: 0,
        pullDist: Math.min(0.22, drawerD * 0.45)
      });
    }
  }

  updateFurniture(rawParams) {
    this.params = clampParams(rawParams);
    if (this.mode === 'canvas2d') {
      this._renderFallback2D();
      return;
    }
    if (this.mode !== 'webgl' || !this.THREE) return;

    this._clearFurniture();

    const p = this.params;
    const W = p.ancho / 100;
    const H = p.alto / 100;
    const D = p.profundidad / 100;

    const shellMat = this._getWoodMaterial(p.acabado, { transparentShell: true });
    const solidMat = this._getWoodMaterial(p.acabado, { transparentShell: false });
    const backMat = this._getBackMaterial(p.acabado);
    const brassMat = this._getSharedMaterial('brass');
    const chromeMat = this._getSharedMaterial('chrome');
    const ironMat = this._getSharedMaterial('iron');
    const stoneMat = this._getSharedMaterial('stone');
    const innerMat = this._getSharedMaterial('drawerInner');

    const root = this.furnitureRoot;

    if (p.template === 'bajo_mesada') {
      const zH = 0.10;
      const mesadaH = p.mesada ? 0.03 : 0;
      const bodyH = H - zH - mesadaH;
      const boxD = D - T;
      const zFront = boxD / 2;

      // Zócalo retraído
      this._addBox(root, { w: W - 2 * T, h: zH, d: T, x: 0, y: zH / 2, z: zFront - 0.04, mat: solidMat });
      this._addBox(root, { w: W - 2 * T, h: zH, d: T, x: 0, y: zH / 2, z: -boxD / 2 + 0.02, mat: solidMat });

      // Laterales (shell para X-Ray)
      this._addBox(root, { w: T, h: bodyH, d: boxD, x: -W / 2 + T / 2, y: zH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: T, h: bodyH, d: boxD, x: W / 2 - T / 2, y: zH + bodyH / 2, z: 0, mat: shellMat, shell: true });

      // Piso y techo/amarre
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: zH + T / 2, z: 0, mat: solidMat });
      if (p.mesada) {
        this._addBox(root, { w: W - 2 * T, h: T, d: 0.10, x: 0, y: zH + bodyH - T / 2, z: zFront - 0.05, mat: solidMat });
        this._addBox(root, { w: W - 2 * T, h: T, d: 0.10, x: 0, y: zH + bodyH - T / 2, z: -boxD / 2 + 0.05, mat: solidMat });
        // Mesada superior con vuelo frontal
        this._addBox(root, { w: W + 0.02, h: mesadaH, d: D + 0.02, x: 0, y: zH + bodyH + mesadaH / 2, z: 0.01, mat: stoneMat });
      } else {
        this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: zH + bodyH - T / 2, z: 0, mat: solidMat, shell: true });
      }

      // Fondo 3mm
      this._addBox(root, { w: W - 0.01, h: bodyH - 0.01, d: 0.004, x: 0, y: zH + bodyH / 2, z: -boxD / 2 + 0.004, mat: backMat });

      // Módulos internos: cajonera + puertas
      const hasDrawers = p.cajones > 0;
      const hasDoors = p.puertas > 0;
      let doorBayW = W - 2 * T;
      let doorBayCenterX = 0;
      let drawerBayW = 0;
      let drawerBayCenterX = 0;

      if (hasDrawers && hasDoors) {
        drawerBayW = Math.min(0.60, Math.max(0.38, (W - 2 * T) * 0.34));
        doorBayW = (W - 2 * T) - drawerBayW - T;
        const divX = -W / 2 + T + drawerBayW + T / 2;
        drawerBayCenterX = -W / 2 + T + drawerBayW / 2;
        doorBayCenterX = divX + T / 2 + doorBayW / 2;
        this._addBox(root, { w: T, h: bodyH - 2 * T, d: boxD - 0.02, x: divX, y: zH + bodyH / 2, z: -0.005, mat: solidMat });
      } else if (hasDrawers) {
        drawerBayW = W - 2 * T;
        drawerBayCenterX = 0;
        doorBayW = 0;
      }

      // Estantes
      if (p.estantes > 0 && doorBayW > 0.1) {
        const innerH = bodyH - 2 * T;
        for (let i = 1; i <= p.estantes; i++) {
          const sy = zH + T + (innerH * i) / (p.estantes + 1);
          this._addBox(root, { w: doorBayW - 0.004, h: T, d: boxD - 0.04, x: doorBayCenterX, y: sy, z: -0.01, mat: solidMat });
        }
      }

      // Puertas batientes
      if (hasDoors) {
        const spanW = hasDrawers ? doorBayW + T : W;
        const spanStart = hasDrawers ? (doorBayCenterX - doorBayW / 2 - T / 2) : -W / 2;
        const doorW = (spanW / p.puertas) - 0.003;
        for (let i = 0; i < p.puertas; i++) {
          const cx = spanStart + (spanW / p.puertas) * (i + 0.5);
          const hingeSide = i % 2 === 0 ? 'left' : 'right';
          this._addHingedDoor(root, {
            w: doorW,
            h: bodyH - 0.004,
            xCenter: cx,
            yCenter: zH + bodyH / 2,
            zFront,
            hingeSide,
            woodMat: shellMat,
            handleMat: brassMat,
            handlePos: 'top'
          });
        }
      }

      // Cajones
      if (hasDrawers) {
        this._addDrawerStack(root, {
          count: p.cajones,
          bayW: drawerBayW,
          bayH: bodyH,
          yStart: zH,
          boxD,
          xCenter: drawerBayCenterX,
          zFront,
          woodMat: shellMat,
          innerMat,
          handleMat: brassMat
        });
      }
    } else if (p.template === 'placard') {
      const zH = 0.08;
      const bodyH = H - zH;
      const doorTrackOffset = p.corredizas ? 0.055 : T;
      const boxD = D - doorTrackOffset;
      const zFront = boxD / 2;

      // Zócalo
      this._addBox(root, { w: W - 2 * T, h: zH, d: T, x: 0, y: zH / 2, z: zFront - 0.03, mat: solidMat });
      this._addBox(root, { w: W - 2 * T, h: zH, d: T, x: 0, y: zH / 2, z: -boxD / 2 + 0.02, mat: solidMat });

      // Casco exterior
      this._addBox(root, { w: T, h: bodyH, d: boxD, x: -W / 2 + T / 2, y: zH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: T, h: bodyH, d: boxD, x: W / 2 - T / 2, y: zH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: zH + T / 2, z: 0, mat: solidMat });
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: zH + bodyH - T / 2, z: 0, mat: solidMat, shell: true });
      this._addBox(root, { w: W - 0.01, h: bodyH - 0.01, d: 0.004, x: 0, y: zH + bodyH / 2, z: -boxD / 2 + 0.004, mat: backMat });

      const bays = W >= 2.2 ? 3 : 2;
      const dividers = bays - 1;
      const bayW = (W - 2 * T - dividers * T) / bays;
      const bauleraY = zH + bodyH - 0.36;

      for (let b = 0; b < bays; b++) {
        const bx = -W / 2 + T + bayW / 2 + b * (bayW + T);
        // Estante baulera superior en cada módulo
        this._addBox(root, { w: bayW, h: T, d: boxD - 0.02, x: bx, y: bauleraY, z: -0.005, mat: solidMat });
        if (b < dividers) {
          const divX = bx + bayW / 2 + T / 2;
          this._addBox(root, { w: T, h: bodyH - 2 * T, d: boxD - 0.015, x: divX, y: zH + bodyH / 2, z: -0.005, mat: solidMat });
        }
      }

      // Módulo izquierdo: barral cromado + cajonera inferior opcional
      const leftBayX = -W / 2 + T + bayW / 2;
      const cajoneraH = p.cajones > 0 ? Math.min(0.85, p.cajones * 0.18) : 0;
      if (p.cajones > 0) {
        this._addBox(root, { w: bayW, h: T, d: boxD - 0.02, x: leftBayX, y: zH + T + cajoneraH, z: -0.005, mat: solidMat });
        this._addDrawerStack(root, {
          count: p.cajones,
          bayW,
          bayH: cajoneraH,
          yStart: zH + T,
          boxD: boxD - 0.02,
          xCenter: leftBayX,
          zFront: zFront - 0.02,
          woodMat: solidMat,
          innerMat,
          handleMat: brassMat
        });
      }

      // Barral cromado de colgado
      const barralGeo = new this.THREE.CylinderGeometry(0.014, 0.014, bayW - 0.02, 16);
      barralGeo.rotateZ(Math.PI / 2);
      const barralMesh = new this.THREE.Mesh(barralGeo, chromeMat);
      barralMesh.position.set(leftBayX, bauleraY - 0.09, 0.02);
      barralMesh.castShadow = true;
      root.add(barralMesh);

      // Módulo derecho (y central): estantes
      if (p.estantes > 0) {
        const rightBayX = -W / 2 + T + bayW / 2 + (bays - 1) * (bayW + T);
        const shelfSpanH = (bauleraY - zH - 2 * T);
        for (let i = 1; i <= p.estantes; i++) {
          const sy = zH + T + (shelfSpanH * i) / (p.estantes + 1);
          this._addBox(root, { w: bayW - 0.004, h: T, d: boxD - 0.03, x: rightBayX, y: sy, z: -0.01, mat: solidMat });
        }
      }

      // Puertas corredizas o batientes
      if (p.corredizas) {
        const doorW = (W / p.puertas) + 0.025;
        // Rieles aluminio/hierro superior e inferior
        this._addBox(root, { w: W, h: 0.018, d: 0.045, x: 0, y: zH + bodyH - 0.009, z: zFront + 0.025, mat: chromeMat, edgeHighlight: false });
        this._addBox(root, { w: W, h: 0.015, d: 0.045, x: 0, y: zH + 0.008, z: zFront + 0.025, mat: chromeMat, edgeHighlight: false });

        for (let i = 0; i < p.puertas; i++) {
          const baseX = -W / 2 + (W / p.puertas) * (i + 0.5);
          const trackZ = zFront + (i % 2 === 0 ? 0.014 : 0.036);
          const doorGroup = new this.THREE.Group();
          doorGroup.position.set(baseX, zH + bodyH / 2, trackZ);
          this._addBox(doorGroup, { w: doorW, h: bodyH - 0.024, d: T, x: 0, y: 0, z: 0, mat: shellMat, shell: true, isFront: true });
          // Perfil manija vertical
          this._addBox(doorGroup, { w: 0.018, h: bodyH - 0.04, d: 0.024, x: i % 2 === 0 ? -doorW / 2 + 0.01 : doorW / 2 - 0.01, y: 0, z: 0.005, mat: brassMat, edgeHighlight: false });
          root.add(doorGroup);

          const slideDir = i < p.puertas / 2 ? 1 : -1;
          this.animatedDoors.push({
            type: 'slide',
            pivot: doorGroup,
            baseX,
            slideOffset: slideDir * Math.min(0.45, doorW * 0.68)
          });
        }
      } else {
        const doorW = (W / p.puertas) - 0.003;
        for (let i = 0; i < p.puertas; i++) {
          const cx = -W / 2 + (W / p.puertas) * (i + 0.5);
          this._addHingedDoor(root, {
            w: doorW,
            h: bodyH - 0.005,
            xCenter: cx,
            yCenter: zH + bodyH / 2,
            zFront,
            hingeSide: i % 2 === 0 ? 'left' : 'right',
            woodMat: shellMat,
            handleMat: brassMat,
            handlePos: 'middle'
          });
        }
      }
    } else if (p.template === 'mesa') {
      const topT = 0.036; // tapa gruesa 3.6cm
      const legH = H - topT;
      // Tapa principal
      this._addBox(root, { w: W, h: topT, d: D, x: 0, y: H - topT / 2, z: 0, mat: solidMat });

      if (p.patasHierro) {
        const insetX = Math.min(0.14, W * 0.08);
        const legD = D - 0.08;
        const tube = 0.045;
        for (const side of [-1, 1]) {
          const lx = side * (W / 2 - insetX);
          // Dos verticales + travesaño inferior + travesaño superior (marco en U cerrado)
          this._addBox(root, { w: tube, h: legH, d: tube, x: lx, y: legH / 2, z: -legD / 2 + tube / 2, mat: ironMat });
          this._addBox(root, { w: tube, h: legH, d: tube, x: lx, y: legH / 2, z: legD / 2 - tube / 2, mat: ironMat });
          this._addBox(root, { w: tube, h: tube, d: legD, x: lx, y: tube / 2, z: 0, mat: ironMat });
          this._addBox(root, { w: tube, h: tube, d: legD, x: lx, y: legH - tube / 2, z: 0, mat: ironMat });
        }
        // Tensor longitudinal sutil bajo tapa
        this._addBox(root, { w: W - insetX * 2, h: 0.035, d: 0.035, x: 0, y: legH - 0.03, z: -legD * 0.25, mat: ironMat });
      } else {
        const legSize = 0.065;
        const inset = 0.04;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            this._addBox(root, {
              w: legSize, h: legH, d: legSize,
              x: sx * (W / 2 - inset - legSize / 2),
              y: legH / 2,
              z: sz * (D / 2 - inset - legSize / 2),
              mat: solidMat
            });
          }
        }
        // Faldones estructurales
        this._addBox(root, { w: W - 2 * inset - legSize * 2, h: 0.09, d: T, x: 0, y: legH - 0.045, z: -D / 2 + inset + legSize / 2, mat: solidMat });
        this._addBox(root, { w: T, h: 0.09, d: D - 2 * inset - legSize * 2, x: -W / 2 + inset + legSize / 2, y: legH - 0.045, z: 0, mat: solidMat });
        this._addBox(root, { w: T, h: 0.09, d: D - 2 * inset - legSize * 2, x: W / 2 - inset - legSize / 2, y: legH - 0.045, z: 0, mat: solidMat });
      }

      // Cajones bajo tapa
      if (p.cajones > 0) {
        const zoneW = W - 0.28;
        const apronH = 0.14;
        const yBottom = H - topT - apronH;
        const boxD = D - 0.14;
        // Caja envolvente bajo tapa
        this._addBox(root, { w: zoneW, h: T, d: boxD, x: 0, y: yBottom + T / 2, z: 0, mat: solidMat });
        const bayW = (zoneW - T * (p.cajones + 1)) / p.cajones;
        for (let i = 0; i <= p.cajones; i++) {
          const dx = -zoneW / 2 + T / 2 + i * (bayW + T);
          this._addBox(root, { w: T, h: apronH, d: boxD, x: dx, y: yBottom + apronH / 2, z: 0, mat: solidMat });
        }
        for (let i = 0; i < p.cajones; i++) {
          const cx = -zoneW / 2 + T + bayW / 2 + i * (bayW + T);
          this._addDrawerStack(root, {
            count: 1,
            bayW,
            bayH: apronH - T,
            yStart: yBottom + T,
            boxD,
            xCenter: cx,
            zFront: boxD / 2,
            woodMat: solidMat,
            innerMat,
            handleMat: brassMat
          });
        }
      }
    } else if (p.template === 'alacena') {
      const mountY = 0.90; // Altura aérea visual sobre suelo de estudio
      const boxD = D - T;
      const zFront = boxD / 2;

      this._addBox(root, { w: T, h: H, d: boxD, x: -W / 2 + T / 2, y: mountY + H / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: T, h: H, d: boxD, x: W / 2 - T / 2, y: mountY + H / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: mountY + T / 2, z: 0, mat: solidMat });
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: mountY + H - T / 2, z: 0, mat: solidMat, shell: true });
      this._addBox(root, { w: W - 0.01, h: H - 0.01, d: 0.004, x: 0, y: mountY + H / 2, z: -boxD / 2 + 0.004, mat: backMat });

      const nichoH = p.nichoAbierto ? Math.min(0.24, H * 0.28) : 0;
      const doorAreaH = H - nichoH;
      const doorAreaYStart = mountY + nichoH;

      if (p.nichoAbierto) {
        this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: doorAreaYStart, z: 0, mat: solidMat });
      }

      if (p.estantes > 0) {
        const innerH = doorAreaH - 2 * T;
        for (let i = 1; i <= p.estantes; i++) {
          const sy = doorAreaYStart + T + (innerH * i) / (p.estantes + 1);
          this._addBox(root, { w: W - 2 * T - 0.004, h: T, d: boxD - 0.025, x: 0, y: sy, z: -0.01, mat: solidMat });
        }
      }

      const doorW = (W / p.puertas) - 0.003;
      for (let i = 0; i < p.puertas; i++) {
        const cx = -W / 2 + (W / p.puertas) * (i + 0.5);
        this._addHingedDoor(root, {
          w: doorW,
          h: doorAreaH - 0.004,
          xCenter: cx,
          yCenter: doorAreaYStart + doorAreaH / 2,
          zFront,
          hingeSide: i % 2 === 0 ? 'left' : 'right',
          woodMat: shellMat,
          handleMat: brassMat,
          handlePos: 'bottom'
        });
      }
    } else if (p.template === 'biblioteca') {
      const zH = 0.06;
      const bodyH = H - zH;
      const cols = p.divisiones + 1;
      const bayW = (W - 2 * T - p.divisiones * T) / cols;

      // Zócalo y casco
      this._addBox(root, { w: W - 2 * T, h: zH, d: T, x: 0, y: zH / 2, z: D / 2 - 0.025, mat: solidMat });
      this._addBox(root, { w: T, h: bodyH, d: D, x: -W / 2 + T / 2, y: zH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: T, h: bodyH, d: D, x: W / 2 - T / 2, y: zH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: W - 2 * T, h: T, d: D, x: 0, y: zH + T / 2, z: 0, mat: solidMat });
      this._addBox(root, { w: W - 2 * T, h: T, d: D, x: 0, y: zH + bodyH - T / 2, z: 0, mat: solidMat });
      this._addBox(root, { w: W - 0.01, h: bodyH - 0.01, d: 0.004, x: 0, y: zH + bodyH / 2, z: -D / 2 + 0.004, mat: backMat });

      // Divisiones verticales
      for (let d = 1; d <= p.divisiones; d++) {
        const dx = -W / 2 + T + d * bayW + (d - 0.5) * T;
        this._addBox(root, { w: T, h: bodyH - 2 * T, d: D - 0.008, x: dx, y: zH + bodyH / 2, z: -0.002, mat: solidMat });
      }

      // Estantes por columna
      const innerH = bodyH - 2 * T;
      for (let sIdx = 1; sIdx <= p.estantes; sIdx++) {
        const sy = zH + T + (innerH * sIdx) / (p.estantes + 1);
        for (let c = 0; c < cols; c++) {
          const cx = -W / 2 + T + bayW / 2 + c * (bayW + T);
          this._addBox(root, { w: bayW - 0.002, h: T, d: D - 0.01, x: cx, y: sy, z: -0.003, mat: solidMat });
        }
      }

      // Puertas inferiores opcionales
      if (p.puertas > 0) {
        const doorH = Math.min(0.72, bodyH * 0.35);
        const doorW = (W / p.puertas) - 0.003;
        for (let i = 0; i < p.puertas; i++) {
          const cx = -W / 2 + (W / p.puertas) * (i + 0.5);
          this._addHingedDoor(root, {
            w: doorW,
            h: doorH,
            xCenter: cx,
            yCenter: zH + doorH / 2,
            zFront: D / 2,
            hingeSide: i % 2 === 0 ? 'left' : 'right',
            woodMat: shellMat,
            handleMat: brassMat,
            handlePos: 'top'
          });
        }
      }
    } else if (p.template === 'rack_tv') {
      const legH = p.patasHierro ? 0.16 : 0.08;
      const bodyH = H - legH;
      const boxD = D - T;
      const zFront = boxD / 2;

      if (p.patasHierro) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const leg = this._addBox(root, {
              w: 0.032, h: legH, d: 0.032,
              x: sx * (W / 2 - 0.09),
              y: legH / 2,
              z: sz * (boxD / 2 - 0.06),
              mat: ironMat
            });
            leg.rotation.z = sx * -0.10;
          }
        }
      } else {
        this._addBox(root, { w: W - 2 * T, h: legH, d: T, x: 0, y: legH / 2, z: zFront - 0.03, mat: solidMat });
        this._addBox(root, { w: W - 2 * T, h: legH, d: T, x: 0, y: legH / 2, z: -boxD / 2 + 0.03, mat: solidMat });
      }

      // Casco
      this._addBox(root, { w: T, h: bodyH, d: boxD, x: -W / 2 + T / 2, y: legH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: T, h: bodyH, d: boxD, x: W / 2 - T / 2, y: legH + bodyH / 2, z: 0, mat: shellMat, shell: true });
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: legH + T / 2, z: 0, mat: solidMat });
      this._addBox(root, { w: W - 2 * T, h: T, d: boxD, x: 0, y: legH + bodyH - T / 2, z: 0, mat: solidMat, shell: true });
      this._addBox(root, { w: W - 0.01, h: bodyH - 0.01, d: 0.004, x: 0, y: legH + bodyH / 2, z: -boxD / 2 + 0.004, mat: backMat });

      // Disposición elegante: nicho central con estantes + puertas/cajones laterales
      const bays = [];
      if (p.puertas > 0) bays.push('doors');
      if (p.estantes > 0) bays.push('media');
      if (p.cajones > 0) bays.push('drawers');
      if (bays.length === 0) bays.push('media');

      const dividers = bays.length - 1;
      const bayW = (W - 2 * T - dividers * T) / bays.length;

      bays.forEach((kind, idx) => {
        const bx = -W / 2 + T + bayW / 2 + idx * (bayW + T);
        if (idx < dividers) {
          this._addBox(root, { w: T, h: bodyH - 2 * T, d: boxD - 0.015, x: bx + bayW / 2 + T / 2, y: legH + bodyH / 2, z: -0.005, mat: solidMat });
        }
        if (kind === 'media') {
          const innerH = bodyH - 2 * T;
          for (let s = 1; s <= p.estantes; s++) {
            const sy = legH + T + (innerH * s) / (p.estantes + 1);
            this._addBox(root, { w: bayW - 0.004, h: T, d: boxD - 0.02, x: bx, y: sy, z: -0.005, mat: solidMat });
          }
        } else if (kind === 'doors') {
          const dW = (bayW / p.puertas) - 0.003;
          for (let i = 0; i < p.puertas; i++) {
            const cx = bx - bayW / 2 + (bayW / p.puertas) * (i + 0.5);
            this._addHingedDoor(root, {
              w: dW,
              h: bodyH - 0.004,
              xCenter: cx,
              yCenter: legH + bodyH / 2,
              zFront,
              hingeSide: i % 2 === 0 ? 'left' : 'right',
              woodMat: shellMat,
              handleMat: brassMat,
              handlePos: 'top'
            });
          }
        } else if (kind === 'drawers') {
          this._addDrawerStack(root, {
            count: p.cajones,
            bayW,
            bayH: bodyH - 2 * T,
            yStart: legH + T,
            boxD,
            xCenter: bx,
            zFront,
            woodMat: shellMat,
            innerMat,
            handleMat: brassMat
          });
        }
      });
    }

    // Ajustar sombra de contacto suave bajo la huella del mueble
    if (this.contactShadowMesh) {
      const shadowScale = p.template === 'alacena' ? 1.55 : 1.40;
      this.contactShadowMesh.scale.set(
        Math.max(0.65, W * shadowScale),
        Math.max(0.45, D * (shadowScale + 0.14)),
        1
      );
      if (this.contactShadowMesh.material) {
        this.contactShadowMesh.material.opacity =
          this.sceneStyle === 'blueprint' ? 0.42 : (p.template === 'alacena' ? 0.35 : 0.80);
      }
    }

    this._applyDoorAnimation(this.openProgress);
    this._smoothReframe();
  }

  _smoothReframe() {
    if (!this.camera || !this.controls || !this.THREE) return;
    const p = this.params;
    const W = p.ancho / 100;
    const H = p.alto / 100;
    const D = p.profundidad / 100;
    const yBase = p.template === 'alacena' ? 0.90 : 0;
    const newCenter = new this.THREE.Vector3(0, yBase + H * 0.5, 0);
    const maxDim = Math.max(W, H, D, 0.9);
    const idealDist = maxDim * 1.92;

    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 0.001) {
      this.setView(this.currentViewPreset, false);
      return;
    }
    dir.normalize();
    const targetPos = newCenter.clone().add(dir.multiplyScalar(idealDist));

    this.cameraTransition = {
      startPos: this.camera.position.clone(),
      endPos: targetPos,
      startTarget: this.controls.target.clone(),
      endTarget: newCenter,
      progress: 0
    };
  }

  _applyDoorAnimation(t) {
    // Suavizado cúbico
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    for (const d of this.animatedDoors) {
      if (d.type === 'hinge') {
        d.pivot.rotation.y = d.dir * d.maxAngle * ease;
      } else if (d.type === 'slide') {
        d.pivot.position.x = d.baseX + d.slideOffset * ease;
      }
    }

    for (const dr of this.animatedDrawers) {
      dr.group.position.z = dr.baseZ + dr.pullDist * ease;
    }

    // Modo rayos X suave sobre carcasa/puertas cuando está abierto > 0.1
    const shellOpacity = 1 - ease * 0.72; // baja hasta 0.28 para ver estantes/barral adentro
    for (const mesh of this.shellMeshes) {
      if (mesh.material) {
        mesh.material.transparent = true;
        mesh.material.opacity = shellOpacity;
      }
    }
  }

  toggleInterior(force) {
    this.interiorOpen = typeof force === 'boolean' ? force : !this.interiorOpen;
    this.targetOpenProgress = this.interiorOpen ? 1 : 0;
    if (this.mode === 'canvas2d') {
      this.openProgress = this.targetOpenProgress;
      this._renderFallback2D();
    }
    return this.interiorOpen;
  }

  setView(preset = '3d', immediate = false) {
    this.currentViewPreset = preset;
    if (this.mode === 'canvas2d') {
      if (preset === 'frente') { this.fallbackYaw = 0; this.fallbackPitch = 0.06; }
      else if (preset === 'perfil') { this.fallbackYaw = -Math.PI / 2; this.fallbackPitch = 0.08; }
      else if (preset === 'planta') { this.fallbackYaw = 0; this.fallbackPitch = 1.25; }
      else { this.fallbackYaw = -0.62; this.fallbackPitch = 0.38; }
      this._renderFallback2D();
      return;
    }

    if (!this.camera || !this.controls || !this.THREE) return;

    const p = this.params;
    const W = p.ancho / 100;
    const H = p.alto / 100;
    const D = p.profundidad / 100;
    const yBase = p.template === 'alacena' ? 0.90 : 0;
    const center = new this.THREE.Vector3(0, yBase + H * 0.5, 0);
    const maxDim = Math.max(W, H, D, 0.9);
    const dist = maxDim * 1.95;

    let targetPos;
    if (preset === 'frente') {
      targetPos = new this.THREE.Vector3(0, center.y, dist);
    } else if (preset === 'perfil') {
      targetPos = new this.THREE.Vector3(dist, center.y, 0.01);
    } else if (preset === 'planta') {
      targetPos = new this.THREE.Vector3(0, center.y + dist * 1.15, 0.05);
    } else {
      targetPos = new this.THREE.Vector3(dist * 0.68, center.y + maxDim * 0.52, dist * 0.78);
    }

    if (immediate) {
      this.camera.position.copy(targetPos);
      this.controls.target.copy(center);
      this.controls.update();
      this.cameraTransition = null;
    } else {
      this.cameraTransition = {
        startPos: this.camera.position.clone(),
        endPos: targetPos,
        startTarget: this.controls.target.clone(),
        endTarget: center,
        progress: 0
      };
    }
  }

  _startLoop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    const tick = () => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      // Animación suave de apertura de puertas + rayos X
      if (Math.abs(this.openProgress - this.targetOpenProgress) > 0.002) {
        this.openProgress += (this.targetOpenProgress - this.openProgress) * 0.12;
        this._applyDoorAnimation(this.openProgress);
      } else if (this.openProgress !== this.targetOpenProgress) {
        this.openProgress = this.targetOpenProgress;
        this._applyDoorAnimation(this.openProgress);
      }

      // Animación suave de presets de cámara
      if (this.cameraTransition) {
        this.cameraTransition.progress = Math.min(1, this.cameraTransition.progress + 0.09);
        const t = this.cameraTransition.progress;
        const ease = 1 - Math.pow(1 - t, 3);
        this.camera.position.lerpVectors(this.cameraTransition.startPos, this.cameraTransition.endPos, ease);
        this.controls.target.lerpVectors(this.cameraTransition.startTarget, this.cameraTransition.endTarget, ease);
        if (t >= 1) this.cameraTransition = null;
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  captureSnapshot(targetAspect = 104 / 72) {
    if (!this.canvas) return null;
    const snapW = 1040;
    const snapH = Math.round(snapW / targetAspect); // 720 exacto para 104x72mm del PDF
    const bgHex = this.sceneStyle === 'blueprint' ? '#F3F1EC' : '#F7F4EE';

    if (this.mode === 'webgl' && this.renderer && this.scene && this.camera && this.THREE) {
      const sizeVec = new this.THREE.Vector2();
      this.renderer.getSize(sizeVec);
      const prevPixelRatio = this.renderer.getPixelRatio();
      const prevAspect = this.camera.aspect;
      const prevBg = this.scene.background;

      try {
        this.renderer.setPixelRatio(1);
        this.renderer.setSize(snapW, snapH, false);
        this.camera.aspect = targetAspect;
        this.camera.updateProjectionMatrix();
        this.scene.background = new this.THREE.Color(bgHex);
        this.renderer.render(this.scene, this.camera);

        const outCanvas = document.createElement('canvas');
        outCanvas.width = snapW;
        outCanvas.height = snapH;
        const ctx = outCanvas.getContext('2d');
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, snapW, snapH);
        ctx.drawImage(this.canvas, 0, 0, snapW, snapH);
        return outCanvas.toDataURL('image/png');
      } finally {
        this.scene.background = prevBg;
        this.camera.aspect = prevAspect;
        this.camera.updateProjectionMatrix();
        this.renderer.setPixelRatio(prevPixelRatio);
        this.renderer.setSize(Math.max(260, sizeVec.x), Math.max(220, sizeVec.y), false);
        this.renderer.render(this.scene, this.camera);
      }
    }

    if (this.mode === 'canvas2d') {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = snapW;
      outCanvas.height = snapH;
      const outCtx = outCanvas.getContext('2d');
      outCtx.fillStyle = bgHex;
      outCtx.fillRect(0, 0, snapW, snapH);
      this._renderFallbackToContext(outCtx, snapW, snapH, { hideBadge: true });
      return outCanvas.toDataURL('image/png');
    }

    return null;
  }

  /* ==================== FALLBACK ISOMÉTRICO 2D REALISTA (SIN WEBGL) ==================== */
  _initFallback2D() {
    const parent = this.canvas.parentElement;
    const rect = parent?.getBoundingClientRect() || { width: 720, height: 500 };
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(300, Math.round(rect.width)) * dpr;
    this.canvas.height = Math.max(240, Math.round(rect.height)) * dpr;
    this.fallbackCtx = this.canvas.getContext('2d');

    this.canvas.addEventListener('pointerdown', (e) => {
      this.fallbackDragging = true;
      this.fallbackLastPtr = { x: e.clientX, y: e.clientY };
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.fallbackDragging || this.mode !== 'canvas2d') return;
      const dx = e.clientX - this.fallbackLastPtr.x;
      const dy = e.clientY - this.fallbackLastPtr.y;
      this.fallbackLastPtr = { x: e.clientX, y: e.clientY };
      this.fallbackYaw += dx * 0.008;
      this.fallbackPitch = Math.max(0.05, Math.min(1.25, this.fallbackPitch + dy * 0.006));
      this._renderFallback2D();
    });
    window.addEventListener('pointerup', () => { this.fallbackDragging = false; });
    this.canvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'canvas2d') return;
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.94 : 1.06;
      this.fallbackZoom = Math.max(0.55, Math.min(1.85, this.fallbackZoom * factor));
      this._renderFallback2D();
    }, { passive: false });
    this._bindResize();
  }

  _projectPoint(x, y, z, cx, cy, scale) {
    const cyaw = Math.cos(this.fallbackYaw);
    const syaw = Math.sin(this.fallbackYaw);
    const cp = Math.cos(this.fallbackPitch);
    const sp = Math.sin(this.fallbackPitch);

    const rx = x * cyaw - z * syaw;
    const rz = x * syaw + z * cyaw;
    const ry = y * cp - rz * sp;

    return {
      x: cx + rx * scale,
      y: cy - ry * scale,
      depth: rz
    };
  }

  _drawIsoBox(ctx, cx, cy, scale, { x, y, z, w, h, d, fill, grainHex = null, stroke = 'rgba(26,25,23,0.45)', alpha = 1 }) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const corners = [
      [-hw, -hh, -hd], [hw, -hh, -hd], [hw, hh, -hd], [-hw, hh, -hd],
      [-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]
    ].map(([vx, vy, vz]) => this._projectPoint(x + vx, y + vy, z + vz, cx, cy, scale));

    const faceDefs = [
      { idxs: [4, 5, 6, 7], shade: 1.00, grain: true },  // frente
      { idxs: [0, 1, 2, 3], shade: 0.90, grain: false }, // atrás
      { idxs: [1, 2, 6, 5], shade: 0.85, grain: true },  // derecha
      { idxs: [0, 3, 7, 4], shade: 0.88, grain: true },  // izquierda
      { idxs: [3, 2, 6, 7], shade: 1.07, grain: true },  // techo
      { idxs: [0, 1, 5, 4], shade: 0.72, grain: false }  // base
    ];

    const sorted = faceDefs
      .map((f) => ({
        ...f,
        avgDepth: f.idxs.reduce((acc, idx) => acc + corners[idx].depth, 0) / 4
      }))
      .sort((a, b) => a.avgDepth - b.avgDepth);

    ctx.save();
    ctx.globalAlpha = alpha;
    for (const f of sorted) {
      const p0 = corners[f.idxs[0]];
      const p1 = corners[f.idxs[1]];
      const p2 = corners[f.idxs[2]];
      const p3 = corners[f.idxs[3]];

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();

      ctx.fillStyle = shadeHex(fill, f.shade);
      ctx.fill();

      // Vetas de madera sutiles recortadas en la cara
      if (f.grain && grainHex) {
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = grainHex;
        ctx.globalAlpha = alpha * 0.22;
        ctx.lineWidth = 1;
        for (let k = 1; k <= 4; k++) {
          const t = k / 5;
          const ax = p0.x + (p3.x - p0.x) * t;
          const ay = p0.y + (p3.y - p0.y) * t;
          const bx = p1.x + (p2.x - p1.x) * t;
          const by = p1.y + (p2.y - p1.y) * t;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.0;
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderFallback2D() {
    if (!this.fallbackCtx || !this.canvas) return;
    this._renderFallbackToContext(this.fallbackCtx, this.canvas.width, this.canvas.height);
  }

  _renderFallbackToContext(ctx, cw, ch, { hideBadge = false } = {}) {
    ctx.clearRect(0, 0, cw, ch);

    const p = this.params;
    const finish = FINISHES[p.acabado] || FINISHES.roble_kendal;
    const isWood = finish.grain === 'oak' || finish.grain === 'walnut' || finish.grain === 'paraiso';
    const grain = isWood ? finish.grainHex : null;

    const W = p.ancho / 100;
    const H = p.alto / 100;
    const D = p.profundidad / 100;
    const maxDim = Math.max(W, H, D, 1.0);
    const scale = Math.min(cw, ch) * 0.46 / maxDim * this.fallbackZoom;
    const cx = cw * 0.5;
    const cy = ch * 0.64;

    // Grilla de piso arquitectónica
    ctx.save();
    ctx.strokeStyle = this.sceneStyle === 'blueprint' ? 'rgba(139,90,43,0.18)' : 'rgba(26,25,23,0.08)';
    ctx.lineWidth = 1;
    for (let g = -2; g <= 2; g += 0.5) {
      const a = this._projectPoint(g, 0, -2, cx, cy, scale);
      const b = this._projectPoint(g, 0, 2, cx, cy, scale);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const c = this._projectPoint(-2, 0, g, cx, cy, scale);
      const d = this._projectPoint(2, 0, g, cx, cy, scale);
      ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    }
    ctx.restore();

    // Sombra de contacto suave al piso
    const shadowCenter = this._projectPoint(0, 0, 0, cx, cy, scale);
    ctx.save();
    const srx = Math.max(40, W * scale * 0.62);
    const sry = Math.max(18, D * scale * 0.36);
    const sGrad = ctx.createRadialGradient(shadowCenter.x, shadowCenter.y, srx * 0.2, shadowCenter.x, shadowCenter.y, srx);
    sGrad.addColorStop(0, 'rgba(26,25,23,0.22)');
    sGrad.addColorStop(1, 'rgba(26,25,23,0)');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.ellipse(shadowCenter.x, shadowCenter.y, srx, sry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const baseY = p.template === 'alacena' ? 0.45 : 0;
    const alphaShell = this.interiorOpen ? 0.34 : 0.98;

    // Patas o Zócalo
    let bodyBottom = baseY;
    let bodyH = H;
    if (p.template === 'mesa') {
      const legH = H - 0.036;
      const legCol = p.patasHierro ? '#272523' : finish.baseHex;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: sx * (W / 2 - 0.07), y: legH / 2, z: sz * (D / 2 - 0.07),
            w: 0.05, h: legH, d: 0.05, fill: legCol, grainHex: p.patasHierro ? null : grain
          });
        }
      }
      this._drawIsoBox(ctx, cx, cy, scale, {
        x: 0, y: H - 0.018, z: 0, w: W, h: 0.036, d: D, fill: finish.baseHex, grainHex: grain
      });
      if (p.cajones > 0) {
        const bayW = (W - 0.28) / p.cajones;
        for (let i = 0; i < p.cajones; i++) {
          const dx = -((W - 0.28) / 2) + bayW * (i + 0.5);
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: dx, y: H - 0.11, z: D / 2 - 0.04, w: bayW - 0.01, h: 0.13, d: 0.04, fill: finish.baseHex
          });
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: dx, y: H - 0.11, z: D / 2 - 0.015, w: Math.min(0.14, bayW * 0.35), h: 0.012, d: 0.018, fill: '#B47B32', stroke: '#8B5A2B'
          });
        }
      }
      return;
    }

    if (p.template === 'bajo_mesada' || p.template === 'placard' || p.template === 'biblioteca' || p.template === 'rack_tv') {
      const zH = p.template === 'rack_tv' && p.patasHierro ? 0.16 : 0.08;
      bodyBottom = baseY + zH;
      bodyH = H - zH - (p.mesada ? 0.03 : 0);
      if (p.template === 'rack_tv' && p.patasHierro) {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            this._drawIsoBox(ctx, cx, cy, scale, {
              x: sx * (W / 2 - 0.09), y: zH / 2, z: sz * (D / 2 - 0.06),
              w: 0.032, h: zH, d: 0.032, fill: '#272523'
            });
          }
        }
      } else {
        this._drawIsoBox(ctx, cx, cy, scale, {
          x: 0, y: baseY + zH / 2, z: -0.02, w: W - 0.036, h: zH, d: D - 0.06, fill: finish.baseHex, grainHex: grain
        });
      }
    }

    // Estantes internos visibles en modo interior o biblioteca
    if (p.estantes > 0) {
      for (let i = 1; i <= p.estantes; i++) {
        this._drawIsoBox(ctx, cx, cy, scale, {
          x: 0,
          y: bodyBottom + (bodyH * i) / (p.estantes + 1),
          z: 0,
          w: W - 0.04,
          h: 0.018,
          d: D - 0.05,
          fill: finish.grainHex
        });
      }
    }

    // Barral cromado interno si es placard
    if (p.template === 'placard' && this.interiorOpen) {
      this._drawIsoBox(ctx, cx, cy, scale, {
        x: -W * 0.24, y: bodyBottom + bodyH - 0.44, z: 0.02,
        w: W * 0.44, h: 0.022, d: 0.022, fill: '#D4D4DA'
      });
    }

    // Casco principal
    this._drawIsoBox(ctx, cx, cy, scale, {
      x: 0,
      y: bodyBottom + bodyH / 2,
      z: 0,
      w: W,
      h: bodyH,
      d: D - 0.02,
      fill: finish.baseHex,
      grainHex: grain,
      alpha: alphaShell
    });

    // Frentes de puertas y cajones + tiradores latón
    const zFront = D / 2;
    const hasDoors = p.puertas > 0;
    const hasDrawers = p.cajones > 0;

    if (hasDoors || hasDrawers) {
      let doorBayW = W;
      let doorStartX = -W / 2;
      let drawerBayW = 0;
      let drawerCenterX = 0;

      if (p.template === 'bajo_mesada' && hasDoors && hasDrawers) {
        drawerBayW = Math.min(0.60, Math.max(0.38, W * 0.34));
        doorBayW = W - drawerBayW;
        drawerCenterX = -W / 2 + drawerBayW / 2;
        doorStartX = -W / 2 + drawerBayW;
      } else if (hasDrawers && !hasDoors) {
        drawerBayW = W;
        drawerCenterX = 0;
      }

      if (hasDoors) {
        const doorH = p.template === 'biblioteca' ? Math.min(0.72, bodyH * 0.35) : (bodyH - 0.006);
        const doorY = p.template === 'biblioteca' ? (bodyBottom + doorH / 2) : (bodyBottom + bodyH / 2);
        const dW = doorBayW / p.puertas;
        for (let i = 0; i < p.puertas; i++) {
          const dx = doorStartX + dW * (i + 0.5);
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: dx, y: doorY, z: zFront + (this.interiorOpen ? 0.08 : 0),
            w: dW - 0.004, h: doorH, d: 0.018,
            fill: finish.baseHex, grainHex: grain, alpha: alphaShell
          });
          const handleX = i % 2 === 0 ? dx + dW * 0.34 : dx - dW * 0.34;
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: handleX, y: doorY, z: zFront + 0.016 + (this.interiorOpen ? 0.08 : 0),
            w: 0.014, h: Math.min(0.16, doorH * 0.25), d: 0.018,
            fill: '#B47B32', stroke: '#8B5A2B', alpha: alphaShell
          });
        }
      }

      if (hasDrawers && drawerBayW > 0) {
        const dH = (bodyH - 0.008) / p.cajones;
        for (let i = 0; i < p.cajones; i++) {
          const dy = bodyBottom + dH * (i + 0.5);
          const pull = this.interiorOpen ? 0.09 : 0;
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: drawerCenterX, y: dy, z: zFront + pull,
            w: drawerBayW - 0.006, h: dH - 0.005, d: 0.018,
            fill: finish.baseHex, grainHex: grain, alpha: alphaShell
          });
          this._drawIsoBox(ctx, cx, cy, scale, {
            x: drawerCenterX, y: dy, z: zFront + 0.016 + pull,
            w: Math.min(0.16, drawerBayW * 0.34), h: 0.012, d: 0.018,
            fill: '#B47B32', stroke: '#8B5A2B', alpha: alphaShell
          });
        }
      }
    }

    if (p.mesada) {
      this._drawIsoBox(ctx, cx, cy, scale, {
        x: 0,
        y: bodyBottom + bodyH + 0.015,
        z: 0.01,
        w: W + 0.02,
        h: 0.03,
        d: D + 0.02,
        fill: '#EAE5DC'
      });
    }

    if (!hideBadge) {
      ctx.save();
      ctx.fillStyle = 'rgba(26, 25, 23, 0.52)';
      ctx.font = `${Math.max(10, Math.round(cw * 0.014))}px "JetBrains Mono", monospace`;
      ctx.fillText('Vista Isométrica 2D · Arrastrá para rotar', 18, ch - 18);
      ctx.restore();
    }
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    this._clearFurniture();
    this.materialCache.forEach((m) => m.dispose());
    this.textureCache.forEach((t) => t.dispose());
    if (this.renderer) this.renderer.dispose();
  }
}

  PV.Studio3DEngine = Studio3DEngine;
})(window.PresuVoz = window.PresuVoz || {});
