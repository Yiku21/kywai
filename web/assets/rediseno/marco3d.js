/* Pantallas en 3D de verdad (WebGL) para la web nueva.
   Un cuerpo de metal grafito con grosor, bisel, canto de cobre, brillo y sombra se dibuja con three.js, y encima va el
   contenido HTML de siempre (capturas, tarjetas vivas, demos), proyectado con la MISMA cámara mediante matrix3d: así
   se lee nítido, sigue animado y se puede pulsar, pero se mueve como un objeto con volumen.
   Uso: kywai.marco3d(raiz, { pantalla, capas, tipo, pose })  →  devuelve null si no hay WebGL (la página sigue plana).
     raiz      elemento con position:relative; su caja es el tamaño de la pantalla en reposo.
     pantalla  elemento dentro de raiz que ocupa toda su caja (la cara de la pantalla).
     capas     elementos dentro de raiz que flotan delante (tarjetas); cada uno con su propia losa fina.
     tipo      'pantalla' (por defecto) o 'telefono'.
     pose(t, dt) → { rx, ry, rz, x, y, z, esc, capaZ(el, i) }  (radianes; x/y/z y capaZ en píxeles de la raiz). */
(() => {
  const T = window.THREE, K = window.kywai;
  if (!K) return;
  // Carpeta de las imágenes prehechas de los cuerpos 3D (junto a este archivo).
  const BASE = (document.currentScript && document.currentScript.src || '').replace(/marco3d\.js.*$/, 'cuerpos/');
  const CAPTURA = /[?&]captura3d/.test(location.search);
  // Normales suaves: ExtrudeGeometry repite los vértices por cara y se ve facetado («cuadraditos» en esquinas y bisel).
  // Se promedian las normales de las caras que comparten punto si su ángulo es menor que «pliegue».
  const suaviza = (g, pliegue = 70) => {
    const P = g.attributes.position.array, n = P.length / 3, F = new Float32Array(P.length), N = new Float32Array(P.length), lim = Math.cos(pliegue * Math.PI / 180);
    for (let t = 0; t < n; t += 3) {
      const a = t * 3, b = a + 3, c = a + 6, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { F[a + k * 3] = x; F[a + k * 3 + 1] = y; F[a + k * 3 + 2] = z; }
    }
    const grupos = new Map(), clave = i => `${Math.round(P[i * 3] * 1e4)},${Math.round(P[i * 3 + 1] * 1e4)},${Math.round(P[i * 3 + 2] * 1e4)}`;
    for (let i = 0; i < n; i++) { const k = clave(i); let l = grupos.get(k); if (!l) grupos.set(k, l = []); l.push(i); }
    const largo = i => Math.hypot(F[i * 3], F[i * 3 + 1], F[i * 3 + 2]) || 1;
    for (const l of grupos.values()) for (const i of l) {
      const li = largo(i); let x = 0, y = 0, z = 0;
      for (const j of l) { const lj = largo(j), d = (F[i * 3] * F[j * 3] + F[i * 3 + 1] * F[j * 3 + 1] + F[i * 3 + 2] * F[j * 3 + 2]) / (li * lj); if (d >= lim) { x += F[j * 3]; y += F[j * 3 + 1]; z += F[j * 3 + 2]; } }
      const m = Math.hypot(x, y, z) || 1; N[i * 3] = x / m; N[i * 3 + 1] = y / m; N[i * 3 + 2] = z / m;
    }
    g.attributes.normal.array.set(N); g.attributes.normal.needsUpdate = true; return g;
  };
  K.suaviza3d = suaviza;
  const cacheCaja = new Map();
  const caja = (w, h, d, r, bv) => {
    const clave = [w, h, d, r, bv].map(n => n.toFixed(3)).join('|'); if (cacheCaja.has(clave)) return cacheCaja.get(clave);
    const g = cajaNueva(w, h, d, r, bv); if (cacheCaja.size > 80) cacheCaja.clear(); cacheCaja.set(clave, g); return g;
  };
  const cajaNueva = (w, h, d, r, bv) => {
    const s = new T.Shape(), x = -w / 2 + bv, y = -h / 2 + bv, W = w - 2 * bv, H = h - 2 * bv, R = Math.max(.001, Math.min(r - bv, W / 2, H / 2)), PI = Math.PI;
    s.moveTo(x + R, y); s.lineTo(x + W - R, y); s.absarc(x + W - R, y + R, R, -PI / 2, 0, false); s.lineTo(x + W, y + H - R); s.absarc(x + W - R, y + H - R, R, 0, PI / 2, false);
    s.lineTo(x + R, y + H); s.absarc(x + R, y + H - R, R, PI / 2, PI, false); s.lineTo(x, y + R); s.absarc(x + R, y + R, R, PI, PI * 1.5, false);
    const g = new T.ExtrudeGeometry(s, { depth: Math.max(.001, d - 2 * bv), bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelSegments: 8, curveSegments: 20 });
    g.translate(0, 0, -(d - 2 * bv) / 2); return suaviza(g);
  };
  // Homografía: lleva el rectángulo (0,0)-(w,h) del elemento a los cuatro puntos proyectados → matrix3d de CSS.
  const homografia = (w, h, P) => {
    const src = [[0, 0], [w, 0], [w, h], [0, h]], A = [], B = [];
    for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = P[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); B.push(v); }
    for (let c = 0; c < 8; c++) { let m = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r; [A[c], A[m]] = [A[m], A[c]]; [B[c], B[m]] = [B[m], B[c]];
      const pv = A[c][c] || 1e-9; for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / pv; if (!f) continue; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; B[r] -= f * B[c]; } }
    const s = B.map((b, i) => b / (A[i][i] || 1e-9)), [a, b, c, d, e, f, g, hh] = s;
    return `matrix3d(${[a, d, 0, g, b, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1].map(n => +n.toFixed(9)).join(',')})`;
  };
  // Matriz 3×3 que lleva el cuadrado unidad (0,0)(1,0)(1,1)(0,1) a un cuadrilátero; su inversa y su producto.
  const cuadro = P => { const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = P, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dn = dx1 * dy2 - dx2 * dy1 || 1e-9;
    const g = (sx * dy2 - dx2 * sy) / dn, h = (dx1 * sy - sx * dy1) / dn; return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1]; };
  const inv3 = m => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C || 1e-9;
    return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(v => v / det); };
  const mul3 = (m, n) => [0, 1, 2].flatMap(r => [0, 1, 2].map(c => m[r * 3] * n[c] + m[r * 3 + 1] * n[3 + c] + m[r * 3 + 2] * n[6 + c]));
  const ap3 = (m, [x, y]) => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
  // Un halo suave (sombra o brillo) como textura de degradado radial.
  const halo = (col, a) => { if (!T) return null; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(.55, `rgba(${col},${a * .45})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };

  /* UN solo WebGL para todas las pantallas 3D de la página: se crea una vez (en un rato libre tras cargar) con su luz de
     entorno y sus materiales; cada pantalla dibuja su escena en él y la copia a su propio lienzo 2D. Así, al bajar por la
     página no hay que crear contextos, compilar sombreadores ni calcular entornos: nada de tirones. */
  let G = null, hayGL;
  const comun = () => {
    if (G || hayGL === false || !T) return G;
    try {
      const cv = document.createElement('canvas'), r3 = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
      if (!r3.getContext()) throw 0;
      r3.setPixelRatio(CAPTURA ? +(new URLSearchParams(location.search).get('captura3d') || 1) : Math.min(Math.max(K.DPR || 1, 1.25), 2)); r3.outputColorSpace = T.SRGBColorSpace; r3.toneMapping = T.ACESFilmicToneMapping; r3.toneMappingExposure = 1.05;
      r3.setClearColor(0x000000, 0); r3.autoClear = false;
      const env = new T.PMREMGenerator(r3).fromScene(new T.RoomEnvironment(), .04).texture;
      const mat = {
        grafito: new T.MeshPhysicalMaterial({ color: 0x1f2126, metalness: .8, roughness: .32, clearcoat: .7, clearcoatRoughness: .18 }),
        canto: new T.MeshPhysicalMaterial({ color: 0xc98552, metalness: 1, roughness: .26, clearcoat: .5 }),
        losa: new T.MeshPhysicalMaterial({ color: 0x18191d, metalness: .6, roughness: .4, clearcoat: .6, clearcoatRoughness: .25 }),
        sombra: new T.MeshBasicMaterial({ map: halo('0,0,0', .85), transparent: true, depthWrite: false }),
        glow: new T.MeshBasicMaterial({ map: halo('227,154,98', .38), transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
      };
      G = { r3, env, mat, bw: 0, bh: 0 };
      // compila ya los sombreadores con la misma luz que usarán las escenas
      const sc = escenaBase(), cam = new T.PerspectiveCamera(30, 1, .1, 10); cam.position.z = 5;
      for (const m of Object.values(mat)) sc.add(new T.Mesh(caja(1, 1, .3, .2, .05), m));
      r3.compile(sc, cam); hayGL = true;
    } catch { hayGL = false; G = null; }
    return G;
  };
  const escenaBase = () => {
    const scene = new T.Scene(); scene.environment = G.env;
    const luz = new T.DirectionalLight(0xffffff, 1.5); luz.position.set(-4, 7, 9); scene.add(luz);
    const cobre = new T.DirectionalLight(0xe39a62, 2.2); cobre.position.set(7, -2, 2); scene.add(cobre);
    const rim = new T.DirectionalLight(0xf6c79f, 1.2); rim.position.set(-6, 1, -4); scene.add(rim);
    scene.add(new T.AmbientLight(0xffffff, .12)); return scene;
  };
  // Prepararlo en un rato libre, antes de que haga falta.
  // (solo hace falta si alguna pantalla no tiene su imagen prehecha)

  /* Cada pantalla monta su escena al acercarse a la vista y la suelta al quedar lejos (solo geometría: barato). */
  let numero = 0;
  K.marco3dCaptura = [];
  K.marco3d = (raiz, op = {}) => {
    const id = `${document.body.dataset.pagina || 'web'}-${numero++}`;
    // 1) Lo normal: el cuerpo 3D ya renderizado como imagen (sin WebGL, rápido al bajar).
    const lote = !CAPTURA && window.KYWAI_CUERPOS && window.KYWAI_CUERPOS[id], d = lote && (lote[innerWidth < 700 ? 'm' : 'a'] || lote.a || lote.m);
    if (d) return conImagen(raiz, op, d);
    // 2) Sin imagen (o al prepararlas): WebGL de verdad.
    if (!comun()) return null;
    let vivo = null;
    if (CAPTURA) K.marco3dCaptura.push({ id, op, vivo: () => vivo || (vivo = crea(raiz, op)) });
    const cerca = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !vivo) vivo = crea(raiz, op); }, { rootMargin: '80% 0px' });
    const lejos = new IntersectionObserver(es => { if (vivo && es.every(e => !e.isIntersecting)) { vivo.suelta(); vivo = null; } }, { rootMargin: '160% 0px' });
    cerca.observe(raiz); lejos.observe(raiz);
    const s = K.escena(raiz, (t, dt) => { if (vivo) vivo.pinta(t, dt); });
    return { pinta: (t, dt) => vivo && vivo.pinta(t, dt), escena: s, tam: () => vivo && vivo.tam() };
  };

  const crea = (raiz, op) => {
    const { r3, mat } = G;
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d');
    const tel = op.tipo === 'telefono', pant = op.pantalla, capas = op.capas || [];
    const M = tel ? .6 : .32; // margen del lienzo alrededor de la raíz (para cantos, giro y sombra)
    cv.className = 'm3d-gl'; cv.setAttribute('aria-hidden', 'true');
    Object.assign(cv.style, { position: 'absolute', left: `${-M * 100}%`, top: `${-M * 100}%`, width: `${(1 + 2 * M) * 100}%`, height: `${(1 + 2 * M) * 100}%`, pointerEvents: 'none', zIndex: 0 });
    raiz.prepend(cv); raiz.classList.add('m3d');
    for (const el of [pant, ...capas]) { el.style.transformOrigin = '0 0'; el.style.position = el === pant ? 'relative' : el.style.position || 'absolute'; el.style.zIndex = el === pant ? 1 : 2; el.style.backfaceVisibility = 'hidden'; }
    const brillo = document.createElement('div'); brillo.className = 'm3d-brillo'; brillo.setAttribute('aria-hidden', 'true');
    Object.assign(brillo.style, { position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 1, transformOrigin: '0 0', borderRadius: getComputedStyle(pant).borderRadius, mixBlendMode: 'screen' });
    pant.after(brillo);

    const scene = escenaBase(), cam = new T.PerspectiveCamera(30, 1, .1, 400);
    const SW = 10; let SH = 5.625, D = tel ? .9 : .55, BZ = tel ? .32 : .2;
    const grupo = new T.Group(); scene.add(grupo);
    const plano = new T.PlaneGeometry(1, 1), sombra = new T.Mesh(plano, mat.sombra), glow = new T.Mesh(plano, mat.glow);
    scene.add(sombra); grupo.add(glow);
    let cuerpo, filo, losas = [], botones = [];
    const construye = () => {
      [cuerpo, filo, ...losas, ...botones].forEach(m => { if (m) grupo.remove(m); });
      const R = parseFloat(getComputedStyle(pant).borderTopLeftRadius) || 16, k = SW / raiz.clientWidth, rad = R * k;
      cuerpo = new T.Mesh(caja(SW + BZ * 2, SH + BZ * 2, D, rad + BZ, Math.min(.12, D * .3)), mat.grafito); cuerpo.position.z = -D / 2; grupo.add(cuerpo);
      filo = new T.Mesh(caja(SW + BZ * 2 + .05, SH + BZ * 2 + .05, D * .34, rad + BZ + .03, .03), mat.canto); filo.position.z = -D * .55; grupo.add(filo);
      botones = tel ? [[.9, .7], [-.4, .5], [-1.3, .5]].map(([y, l], i) => { const b = new T.Mesh(caja(.1, l, D * .4, .05, .02), mat.canto); b.position.set(i ? -(SW / 2 + BZ) - .02 : SW / 2 + BZ + .02, y * SH / 4, -D / 2); grupo.add(b); return b; }) : [];
      losas = capas.map(el => { const m = new T.Mesh(caja(Math.max(.2, el.offsetWidth * k), Math.max(.2, el.offsetHeight * k), .14, Math.min(.5, 14 * k + .02), .04), mat.losa); grupo.add(m); return m; });
      glow.scale.set(SW * 1.5, SH * 1.5, 1); glow.position.z = -D - .6;
    };
    const v = new T.Vector3();
    let W = 0, H = 0, Wc = 0, Hc = 0, cambio = '';
    const tam = () => {
      W = raiz.clientWidth; H = raiz.clientHeight; if (!W || !H) return;
      SH = SW * H / W; Wc = W * (1 + 2 * M); Hc = H * (1 + 2 * M);
      const pr = r3.getPixelRatio(); cv.width = Math.round(Wc * pr); cv.height = Math.round(Hc * pr);
      cam.aspect = Wc / Hc; cam.fov = 30;
      cam.position.set(0, 0, (SH * (1 + 2 * M) / 2) / Math.tan(T.MathUtils.degToRad(15))); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
      const c = [W, H, pant.offsetWidth, pant.offsetHeight, ...capas.map(e => e.offsetWidth + 'x' + e.offsetHeight)].join(',');
      if (c !== cambio) { cambio = c; construye(); }
    };
    const ro = new ResizeObserver(tam); ro.observe(raiz); ro.observe(pant); tam();
    // De un punto del mundo a píxeles de la raíz
    const aPx = (x, y, z, m) => { v.set(x, y, z).applyMatrix4(m).project(cam); return [(v.x + 1) / 2 * Wc - M * W, (1 - v.y) / 2 * Hc - M * H]; };
    const proyecta = (el, w, h, cx, cy, z, m, ox = 0, oy = 0) => {
      const P = [[cx - w / 2, cy + h / 2], [cx + w / 2, cy + h / 2], [cx + w / 2, cy - h / 2], [cx - w / 2, cy - h / 2]].map(([x, y]) => { const q = aPx(x, y, z, m); return [q[0] - ox, q[1] - oy]; });
      el.style.transform = homografia(el.offsetWidth || 1, el.offsetHeight || 1, P);
    };
    const pinta = (t, dt, forzada) => {
      if (!W) { tam(); if (!W) return; }
      const ps = forzada || (op.pose ? op.pose(t, dt) : {}), k = SW / W;
      grupo.rotation.set(ps.rx || 0, ps.ry || 0, ps.rz || 0); grupo.position.set((ps.x || 0) * k, -(ps.y || 0) * k, (ps.z || 0) * k); grupo.scale.setScalar(ps.esc || 1);
      grupo.updateMatrixWorld(true); const m = grupo.matrixWorld;
      // sombra en el «suelo» detrás y debajo, que se aleja con el giro
      sombra.position.set(grupo.position.x + Math.sin(grupo.rotation.y) * 1.2, grupo.position.y - SH * .18, -D - 2.2); sombra.scale.set(SW * 1.55 * (ps.esc || 1), SH * 1.3 * (ps.esc || 1), 1);
      // la cara se proyecta con SU tamaño real (si no llena la raíz, no se estira)
      const pw = pant.offsetWidth * k, ph = pant.offsetHeight * k, pcx = (pant.offsetLeft + pant.offsetWidth / 2) * k - SW / 2, pcy = SH / 2 - (pant.offsetTop + pant.offsetHeight / 2) * k;
      proyecta(pant, pw, ph, pcx, pcy, 0, m, pant.offsetLeft, pant.offsetTop);
      brillo.style.width = pant.offsetWidth + 'px'; brillo.style.height = pant.offsetHeight + 'px';
      proyecta(brillo, pw, ph, pcx, pcy, .001, m, brillo.offsetLeft, brillo.offsetTop);
      const ang = (grupo.rotation.y * 60 + grupo.rotation.x * 40).toFixed(1);
      brillo.style.background = `linear-gradient(${115 + +ang}deg, rgba(255,255,255,${(.07 + Math.abs(grupo.rotation.y) * .12).toFixed(3)}), transparent 32%, transparent 68%, rgba(227,154,98,.07))`;
      capas.forEach((el, i) => {
        const w = el.offsetWidth * k, h = el.offsetHeight * k, cx = (el.offsetLeft + el.offsetWidth / 2) * k - SW / 2, cy = SH / 2 - (el.offsetTop + el.offsetHeight / 2) * k;
        const z = (ps.capaZ ? ps.capaZ(el, i) : 40) * k;
        if (losas[i]) losas[i].position.set(cx, cy, z - .075); proyecta(el, w, h, cx, cy, z, m, el.offsetLeft, el.offsetTop);
      });
      // dibuja en el WebGL común (solo crece, nunca se encoge) y copia el trozo a este lienzo
      if (Wc > G.bw || Hc > G.bh) { G.bw = Math.max(G.bw, Math.ceil(Wc)); G.bh = Math.max(G.bh, Math.ceil(Hc)); r3.setSize(G.bw, G.bh, false); }
      const pr = r3.getPixelRatio(), bwp = r3.domElement.width, bhp = r3.domElement.height, w = cv.width, h = cv.height;
      r3.setViewport(0, G.bh - Hc, Wc, Hc); r3.setScissor(0, G.bh - Hc, Wc, Hc); r3.setScissorTest(true); r3.clear();
      r3.render(scene, cam); r3.setScissorTest(false);
      ctx.clearRect(0, 0, w, h); ctx.drawImage(r3.domElement, 0, 0, Math.min(w, bwp), Math.min(h, bhp), 0, 0, w, h);
    };
    const suelta = () => {
      ro.disconnect(); cv.remove(); brillo.remove(); raiz.classList.remove('m3d');
      for (const el of [pant, ...capas]) el.style.transform = '';
    };
    // Para preparar las imágenes: dibuja una pose concreta y devuelve el cuerpo como WebP.
    // sin halo ni sombra (van en CSS: pesan mucho en imagen)
    const foto = ps => { sombra.visible = glow.visible = false; tam(); losas.forEach(l => { l.visible = false; }); pinta(0, 0, ps); return { url: cv.toDataURL('image/webp', .8), W, H, M }; };
    return { pinta, tam, suelta, foto };
  };

  /* Pantalla con el cuerpo como imagen prehecha: la cara (HTML) se proyecta con la misma cámara y la misma pose con
     que se hizo la imagen, calculada aquí a mano (sin three.js). La entrada al bajar mueve y escala imagen y cara juntas.
     La portada trae fotogramas de su giro al bajar: se ve uno solo cada vez, ya decodificado. */
  const conImagen = (raiz, op, d) => {
    const pant = op.pantalla, capas = op.capas || [], M = d.M, fot = op.fotogramas && d.f.length > 1 ? op.fotogramas : null;
    const caja = document.createElement('div'); caja.className = 'm3d-gl'; caja.setAttribute('aria-hidden', 'true');
    Object.assign(caja.style, { position: 'absolute', left: `${-M * 100}%`, top: `${-M * 100}%`, width: `${(1 + 2 * M) * 100}%`, height: `${(1 + 2 * M) * 100}%`, pointerEvents: 'none', zIndex: 0, transformOrigin: '50% 50%' });
    const imgs = d.f.map((f, i) => { const im = new Image(); im.alt = ''; im.decoding = 'async'; if (fot) im.fetchPriority = i === d.f.length - 1 || !i ? 'high' : 'auto'; else im.loading = 'lazy'; im.src = BASE + f;
      Object.assign(im.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', visibility: i ? 'hidden' : 'visible' }); caja.append(im); return im; });
    if (fot) imgs.forEach(im => { if (im.decode) im.decode().catch(() => {}); });
    // sombra debajo y brillo de cobre detrás, en CSS
    caja.style.background = 'radial-gradient(closest-side at 50% 60%, rgba(0,0,0,.55), rgba(0,0,0,.22) 55%, transparent), radial-gradient(closest-side, rgba(227,154,98,.13), rgba(227,154,98,.05) 55%, transparent)';
    raiz.prepend(caja); raiz.classList.add('m3d'); if (fot) caja.style.transformOrigin = '0 0';
    for (const el of [pant, ...capas]) { el.style.transformOrigin = '0 0'; el.style.position = el === pant ? 'relative' : el.style.position || 'absolute'; el.style.zIndex = el === pant ? 1 : 2; el.style.backfaceVisibility = 'hidden'; }
    const brillo = document.createElement('div'); brillo.className = 'm3d-brillo'; brillo.setAttribute('aria-hidden', 'true');
    Object.assign(brillo.style, { position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 1, transformOrigin: '0 0', borderRadius: getComputedStyle(pant).borderRadius, mixBlendMode: 'screen' });
    pant.after(brillo);
    const SW = 10, TF = Math.tan(15 * Math.PI / 180);
    let ultimo = '', visto = 0;
    const pinta = (t, dt) => {
      const W = raiz.clientWidth, H = raiz.clientHeight; if (!W || !H) return;
      const SH = SW * H / W, Wc = W * (1 + 2 * M), Hc = H * (1 + 2 * M), asp = Wc / Hc, dist = (SH * (1 + 2 * M) / 2) / TF, k = SW / W;
      let ps, psF = null, dy = 0, es = 1;
      if (fot) {
        // Un solo fotograma a la vez (nunca dos fundidos: se veían dobles), el más cercano; la pequeña diferencia hasta la
        // pose de verdad se cubre deformando la imagen (ver más abajo), así el giro es continuo y la cara va siempre encima.
        const qv = Math.max(0, Math.min(1, fot.q())), n = imgs.length, i0 = Math.round(qv * (n - 1));
        if (i0 !== visto) { imgs.forEach((im, i) => { im.style.visibility = i === i0 ? 'visible' : 'hidden'; }); visto = i0; }
        ps = fot.en(qv); psF = fot.en(i0 / (n - 1)); dy = fot.desplaza ? fot.desplaza() : 0;
      } else {
        const vivo = op.pose ? op.pose(t, dt) : {};
        ps = { ...d.reposo, capaZ: vivo.capaZ }; dy = (vivo.y || 0) - (d.reposo.y || 0); es = (vivo.esc || 1) / (d.reposo.esc || 1);
      }
      // rotación XYZ como three.js (R = Rx·Ry·Rz)
      const proyector = (ps, dy, es) => {
        const cx = Math.cos(ps.rx || 0), sx = Math.sin(ps.rx || 0), cy = Math.cos(ps.ry || 0), sy = Math.sin(ps.ry || 0), cz = Math.cos(ps.rz || 0), sz = Math.sin(ps.rz || 0);
        const R = [cy * cz, -cy * sz, sy, sx * sy * cz + cx * sz, -sx * sy * sz + cx * cz, -sx * cy, -cx * sy * cz + sx * sz, cx * sy * sz + sx * cz, cx * cy];
        const e = ps.esc || 1, gx = (ps.x || 0) * k, gy = -(ps.y || 0) * k, gz = (ps.z || 0) * k;
        return (x, y, z) => {
          const X = gx + e * (R[0] * x + R[1] * y + R[2] * z), Y = gy + e * (R[3] * x + R[4] * y + R[5] * z), Z = gz + e * (R[6] * x + R[7] * y + R[8] * z) - dist;
          const u = (X / -Z / (TF * asp) + 1) / 2 * Wc - M * W, v = (1 - Y / -Z / TF) / 2 * Hc - M * H;
          return [W / 2 + (u - W / 2) * es, H / 2 + (v - H / 2) * es + dy];
        };
      };
      const aPx = proyector(ps, dy, es);
      let tr;
      if (psF) {
        // El fotograma se hizo con la pose psF y sin desplazar; se lleva a la pose de ahora con una homografía del plano del cuerpo.
        const aF = proyector(psF, 0, 1), esq = [[-SW / 2, SH / 2], [SW / 2, SH / 2], [SW / 2, -SH / 2], [-SW / 2, -SH / 2]];
        const T = mul3(cuadro(esq.map(([x, y]) => aPx(x, y, 0))), inv3(cuadro(esq.map(([x, y]) => aF(x, y, 0)))));
        const x0 = -M * W, y0 = -M * H, x1 = (1 + M) * W, y1 = (1 + M) * H;
        tr = homografia(Wc, Hc, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => { const q = ap3(T, p); return [q[0] - x0, q[1] - y0]; }));
      } else tr = `translate3d(0,${dy.toFixed(1)}px,0) scale(${es.toFixed(4)})`;
      if (tr !== ultimo) { caja.style.transform = tr; ultimo = tr; }
      const proyecta = (el, w, h, ccx, ccy, z, ox, oy) => {
        const P = [[ccx - w / 2, ccy + h / 2], [ccx + w / 2, ccy + h / 2], [ccx + w / 2, ccy - h / 2], [ccx - w / 2, ccy - h / 2]].map(([x, y]) => { const q = aPx(x, y, z); return [q[0] - ox, q[1] - oy]; });
        el.style.transform = homografia(el.offsetWidth || 1, el.offsetHeight || 1, P);
      };
      const pw = pant.offsetWidth * k, ph = pant.offsetHeight * k, pcx = (pant.offsetLeft + pant.offsetWidth / 2) * k - SW / 2, pcy = SH / 2 - (pant.offsetTop + pant.offsetHeight / 2) * k;
      proyecta(pant, pw, ph, pcx, pcy, 0, pant.offsetLeft, pant.offsetTop);
      brillo.style.width = pant.offsetWidth + 'px'; brillo.style.height = pant.offsetHeight + 'px';
      proyecta(brillo, pw, ph, pcx, pcy, .001, brillo.offsetLeft, brillo.offsetTop);
      const ang = ((ps.ry || 0) * 60 + (ps.rx || 0) * 40).toFixed(1);
      brillo.style.background = `linear-gradient(${115 + +ang}deg, rgba(255,255,255,${(.07 + Math.abs(ps.ry || 0) * .12).toFixed(3)}), transparent 32%, transparent 68%, rgba(227,154,98,.07))`;
      capas.forEach((el, i) => {
        const w = el.offsetWidth * k, h = el.offsetHeight * k, ccx = (el.offsetLeft + el.offsetWidth / 2) * k - SW / 2, ccy = SH / 2 - (el.offsetTop + el.offsetHeight / 2) * k;
        proyecta(el, w, h, ccx, ccy, (ps.capaZ ? ps.capaZ(el, i) : 40) * k, el.offsetLeft, el.offsetTop);
      });
    };
    const s = K.escena(raiz, pinta);
    return { pinta, escena: s, tam: () => {} };
  };
})();
