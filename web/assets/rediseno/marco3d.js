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
  if (!T || !K) return;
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
  const caja = (w, h, d, r, bv) => {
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
  // Un halo suave (sombra o brillo) como textura de degradado radial.
  const halo = (col, a) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(.55, `rgba(${col},${a * .45})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };

  // ¿Hay WebGL? Se prueba una vez con un lienzo suelto, sin crear nada pesado.
  let hayGL;
  const pruebaGL = () => { if (hayGL === undefined) { try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); hayGL = !!g; const x = g && g.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch { hayGL = false; } } return hayGL; };

  /* Cada pantalla 3D se crea SOLO cuando se acerca a la vista y se suelta (libera su WebGL) cuando queda lejos:
     así la página carga rápido y nunca hay más de unas pocas escenas WebGL vivas a la vez (los móviles admiten pocas). */
  K.marco3d = (raiz, op = {}) => {
    if (!pruebaGL()) return null;
    let vivo = null;
    const cerca = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting) && !vivo) vivo = crea(raiz, op); }, { rootMargin: '60% 0px' });
    const lejos = new IntersectionObserver(es => { if (vivo && es.every(e => !e.isIntersecting)) { vivo.suelta(); vivo = null; } }, { rootMargin: '110% 0px' });
    cerca.observe(raiz); lejos.observe(raiz);
    const s = K.escena(raiz, (t, dt) => { if (vivo) vivo.pinta(t, dt); });
    return { pinta: (t, dt) => vivo && vivo.pinta(t, dt), escena: s, tam: () => vivo && vivo.tam() };
  };

  const crea = (raiz, op) => {
    const cv = document.createElement('canvas');
    let r3;
    try { r3 = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { return null; }
    if (!r3.getContext()) return null;
    const tel = op.tipo === 'telefono', pant = op.pantalla, capas = op.capas || [];
    const M = tel ? .6 : .32; // margen del lienzo alrededor de la raíz (para cantos, giro y sombra)
    cv.className = 'm3d-gl'; cv.setAttribute('aria-hidden', 'true');
    Object.assign(cv.style, { position: 'absolute', left: `${-M * 100}%`, top: `${-M * 100}%`, width: `${(1 + 2 * M) * 100}%`, height: `${(1 + 2 * M) * 100}%`, pointerEvents: 'none', zIndex: 0 });
    raiz.prepend(cv); raiz.classList.add('m3d');
    for (const el of [pant, ...capas]) { el.style.transformOrigin = '0 0'; el.style.position = el === pant ? 'relative' : el.style.position || 'absolute'; el.style.zIndex = el === pant ? 1 : 2; el.style.backfaceVisibility = 'hidden'; }
    const brillo = document.createElement('div'); brillo.className = 'm3d-brillo'; brillo.setAttribute('aria-hidden', 'true');
    Object.assign(brillo.style, { position: 'absolute', left: 0, top: 0, pointerEvents: 'none', zIndex: 1, transformOrigin: '0 0', borderRadius: getComputedStyle(pant).borderRadius, mixBlendMode: 'screen' });
    pant.after(brillo);

    r3.setPixelRatio(Math.min(Math.max(K.DPR || 1, 1.25), 2)); r3.outputColorSpace = T.SRGBColorSpace; r3.toneMapping = T.ACESFilmicToneMapping; r3.toneMappingExposure = 1.05;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(30, 1, .1, 400);
    scene.environment = new T.PMREMGenerator(r3).fromScene(new T.RoomEnvironment(), .04).texture;
    const luz = new T.DirectionalLight(0xffffff, 1.5); luz.position.set(-4, 7, 9); scene.add(luz);
    const cobre = new T.DirectionalLight(0xe39a62, 2.2); cobre.position.set(7, -2, 2); scene.add(cobre);
    const rim = new T.DirectionalLight(0xf6c79f, 1.2); rim.position.set(-6, 1, -4); scene.add(rim);
    scene.add(new T.AmbientLight(0xffffff, .12));

    const grafito = new T.MeshPhysicalMaterial({ color: 0x1f2126, metalness: .8, roughness: .32, clearcoat: .7, clearcoatRoughness: .18 });
    const canto = new T.MeshPhysicalMaterial({ color: 0xc98552, metalness: 1, roughness: .26, clearcoat: .5 });
    const losaMat = new T.MeshPhysicalMaterial({ color: 0x18191d, metalness: .6, roughness: .4, clearcoat: .6, clearcoatRoughness: .25 });
    const SW = 10; let SH = 5.625, D = tel ? .9 : .55, BZ = tel ? .32 : .2;
    const grupo = new T.Group(); scene.add(grupo);
    const sombra = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: halo('0,0,0', .85), transparent: true, depthWrite: false }));
    const glow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: halo('227,154,98', .38), transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    scene.add(sombra); grupo.add(glow);
    let cuerpo, filo, losas = [], botones = [];
    const construye = () => {
      [cuerpo, filo, ...losas, ...botones].forEach(m => { if (m) { grupo.remove(m); m.geometry.dispose(); } });
      const R = parseFloat(getComputedStyle(pant).borderTopLeftRadius) || 16, k = SW / raiz.clientWidth, rad = R * k;
      cuerpo = new T.Mesh(caja(SW + BZ * 2, SH + BZ * 2, D, rad + BZ, Math.min(.12, D * .3)), grafito); cuerpo.position.z = -D / 2; grupo.add(cuerpo);
      filo = new T.Mesh(caja(SW + BZ * 2 + .05, SH + BZ * 2 + .05, D * .34, rad + BZ + .03, .03), canto); filo.position.z = -D * .55; grupo.add(filo);
      botones = tel ? [[.9, .7], [-.4, .5], [-1.3, .5]].map(([y, l], i) => { const b = new T.Mesh(caja(.1, l, D * .4, .05, .02), canto); b.position.set(i ? -(SW / 2 + BZ) - .02 : SW / 2 + BZ + .02, y * SH / 4, -D / 2); grupo.add(b); return b; }) : [];
      losas = capas.map(el => { const m = new T.Mesh(caja(Math.max(.2, el.offsetWidth * k), Math.max(.2, el.offsetHeight * k), .14, Math.min(.5, 14 * k + .02), .04), losaMat); grupo.add(m); return m; });
      glow.scale.set(SW * 1.5, SH * 1.5, 1); glow.position.z = -D - .6;
    };
    const v = new T.Vector3();
    let W = 0, H = 0, Wc = 0, Hc = 0;
    const tam = () => {
      W = raiz.clientWidth; H = raiz.clientHeight; if (!W || !H) return;
      SH = SW * H / W; Wc = W * (1 + 2 * M); Hc = H * (1 + 2 * M);
      r3.setSize(Wc, Hc, false); cam.aspect = Wc / Hc; cam.fov = 30;
      cam.position.set(0, 0, (SH * (1 + 2 * M) / 2) / Math.tan(T.MathUtils.degToRad(15))); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
      brillo.style.width = W + 'px'; brillo.style.height = H + 'px'; construye();
    };
    const ro = new ResizeObserver(tam); ro.observe(raiz); ro.observe(pant); tam();
    // De un punto del mundo a píxeles de la raíz
    const aPx = (x, y, z, mat) => { v.set(x, y, z).applyMatrix4(mat).project(cam); return [(v.x + 1) / 2 * Wc - M * W, (1 - v.y) / 2 * Hc - M * H]; };
    const proyecta = (el, w, h, cx, cy, z, mat, ox = 0, oy = 0) => {
      const P = [[cx - w / 2, cy + h / 2], [cx + w / 2, cy + h / 2], [cx + w / 2, cy - h / 2], [cx - w / 2, cy - h / 2]].map(([x, y]) => { const q = aPx(x, y, z, mat); return [q[0] - ox, q[1] - oy]; });
      el.style.transform = homografia(el.offsetWidth || 1, el.offsetHeight || 1, P);
    };
    const pinta = (t, dt) => {
      if (!W) { tam(); if (!W) return; }
      const ps = op.pose ? op.pose(t, dt) : {}, k = SW / W;
      grupo.rotation.set(ps.rx || 0, ps.ry || 0, ps.rz || 0); grupo.position.set((ps.x || 0) * k, -(ps.y || 0) * k, (ps.z || 0) * k); grupo.scale.setScalar(ps.esc || 1);
      grupo.updateMatrixWorld(true); const mat = grupo.matrixWorld;
      // sombra en el «suelo» detrás y debajo, que se aleja con el giro
      sombra.position.set(grupo.position.x + Math.sin(grupo.rotation.y) * 1.2, grupo.position.y - SH * .18, -D - 2.2); sombra.scale.set(SW * 1.55 * (ps.esc || 1), SH * 1.3 * (ps.esc || 1), 1);
      // la cara se proyecta con SU tamaño real (si no llena la raíz, no se estira)
      const pw = pant.offsetWidth * k, ph = pant.offsetHeight * k, pcx = (pant.offsetLeft + pant.offsetWidth / 2) * k - SW / 2, pcy = SH / 2 - (pant.offsetTop + pant.offsetHeight / 2) * k;
      proyecta(pant, pw, ph, pcx, pcy, 0, mat, pant.offsetLeft, pant.offsetTop);
      brillo.style.width = pant.offsetWidth + 'px'; brillo.style.height = pant.offsetHeight + 'px';
      proyecta(brillo, pw, ph, pcx, pcy, .001, mat, brillo.offsetLeft, brillo.offsetTop);
      const ang = (grupo.rotation.y * 60 + grupo.rotation.x * 40).toFixed(1);
      brillo.style.background = `linear-gradient(${115 + +ang}deg, rgba(255,255,255,${(.07 + Math.abs(grupo.rotation.y) * .12).toFixed(3)}), transparent 32%, transparent 68%, rgba(227,154,98,.07))`;
      capas.forEach((el, i) => {
        const w = el.offsetWidth * k, h = el.offsetHeight * k, cx = (el.offsetLeft + el.offsetWidth / 2) * k - SW / 2, cy = SH / 2 - (el.offsetTop + el.offsetHeight / 2) * k;
        const z = (ps.capaZ ? ps.capaZ(el, i) : 40) * k;
        losas[i].position.set(cx, cy, z - .075); proyecta(el, w, h, cx, cy, z, mat, el.offsetLeft, el.offsetTop);
      });
      r3.render(scene, cam);
    };
    const suelta = () => {
      ro.disconnect(); scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); }); });
      if (scene.environment) scene.environment.dispose(); r3.dispose(); r3.forceContextLoss(); cv.remove(); brillo.remove(); raiz.classList.remove('m3d');
      for (const el of [pant, ...capas]) el.style.transform = '';
    };
    return { pinta, tam, suelta };
  };
})();
