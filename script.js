/* ================================
   1. AV City Simulation Replay
   ================================ */
(() => {
  const canvas = document.getElementById('bg-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const pal = {
    c1: '52, 211, 153',
    c2: '56, 189, 248',
    line: '148, 163, 184'
  };

  let width = 0;
  let height = 0;
  let t = 0;
  let lastNow = performance.now();
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  const mouse = { x: -9999, y: -9999, active: false };

  const cityBuildings = [];
  const cityVehicles = [];

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initCity() {
    cityBuildings.length = 0;
    const Z_MAX = 2600;
    for (let i = 0; i < 38; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const w = 130 + Math.random() * 150;
      const d = 140 + Math.random() * 160;
      const h = 150 + Math.random() * 440;
      const xOffset = 290 + Math.random() * 160;
      cityBuildings.push({
        x: side * (xOffset + w * 0.5),
        z: (i / 38) * Z_MAX + Math.random() * 40,
        w,
        h,
        d,
        alt: Math.random() > 0.55
      });
    }

    cityVehicles.length = 0;
    const lanes = [-145, -52, 52, 145];
    for (let i = 0; i < 8; i++) {
      const laneIdx = i % lanes.length;
      const oncoming = laneIdx < 2;
      cityVehicles.push({
        x: lanes[laneIdx],
        z: 240 + i * 290 + Math.random() * 90,
        w: 44,
        h: 34,
        d: 88,
        speed: oncoming ? 6.8 + Math.random() * 2.4 : 1.6 + Math.random() * 1.8,
        id: `VEH-${String(i + 1).padStart(2, '0')}`,
        conf: (0.95 + Math.random() * 0.04).toFixed(2),
        oncoming
      });
    }
  }

  function drawAVCityReplay(dt) {
    t += dt;
    const Z_MAX = 2600;
    const Z_NEAR = 55;
    const DRIVE_SPEED = 275;
    const fov = Math.min(width, height) * 0.78;
    const camY = 128 + (mouse.active ? (mouse.y / height - 0.5) * -32 : 0);
    const camX = mouse.active ? (mouse.x / width - 0.5) * 140 : Math.sin(t * 0.35) * 24;
    const horizonY = height * 0.43 + (mouse.active ? (mouse.y / height - 0.5) * 28 : 0);
    const centerX = width * 0.5;

    function project(wx, wy, wz) {
      if (wz <= 12) return null;
      const scale = fov / wz;
      return {
        x: centerX + (wx - camX) * scale,
        y: horizonY + (camY - wy) * scale,
        s: scale
      };
    }

    function drawBox(cx, cy, cz, w, h, d, strokeStyle, fillStyle, lineW = 1) {
      const hw = w * 0.5;
      const hd = d * 0.5;
      const zFront = cz - hd;
      const zBack = cz + hd;
      if (zBack < Z_NEAR || zFront > Z_MAX) return null;
      const zF = Math.max(zFront, Z_NEAR);

      const pts = [
        project(cx - hw, cy,     zF),
        project(cx + hw, cy,     zF),
        project(cx + hw, cy + h, zF),
        project(cx - hw, cy + h, zF),
        project(cx - hw, cy,     zBack),
        project(cx + hw, cy,     zBack),
        project(cx + hw, cy + h, zBack),
        project(cx - hw, cy + h, zBack)
      ];
      if (pts.some((p) => !p)) return null;

      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.lineTo(pts[2].x, pts[2].y);
        ctx.lineTo(pts[3].x, pts[3].y);
        ctx.closePath();
        ctx.fill();
      }

      const edges = [
        [0,1],[1,2],[2,3],[3,0],
        [4,5],[5,6],[6,7],[7,4],
        [0,4],[1,5],[2,6],[3,7]
      ];
      ctx.beginPath();
      for (const [a, b] of edges) {
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
      }
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineW;
      ctx.stroke();

      return pts;
    }

    // Horizon glow
    const hg = ctx.createLinearGradient(0, horizonY, width, horizonY);
    hg.addColorStop(0, `rgba(${pal.c1}, 0)`);
    hg.addColorStop(0.5, `rgba(${pal.c1}, 0.28)`);
    hg.addColorStop(1, `rgba(${pal.c2}, 0)`);
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(width, horizonY);
    ctx.strokeStyle = hg;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Ground city grid
    const gridSpacing = 120;
    const zOffset = (t * DRIVE_SPEED) % gridSpacing;
    for (let z = Z_MAX; z > Z_NEAR; z -= gridSpacing) {
      const gz = z - zOffset;
      if (gz < Z_NEAR) continue;
      const pL = project(-1350, 0, gz);
      const pR = project(1350, 0, gz);
      if (!pL || !pR) continue;
      const fade = Math.max(0, 1 - gz / Z_MAX);
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.strokeStyle = `rgba(${pal.c1}, ${fade * 0.14})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Road & sidewalk lines
    const roadXs = [-950, -650, -350, -210, -100, 0, 100, 210, 350, 650, 950];
    for (const rx of roadXs) {
      const pNear = project(rx, 0, Z_NEAR);
      const pFar = project(rx, 0, Z_MAX);
      if (!pNear || !pFar) continue;
      const isCurb = Math.abs(rx) === 210;
      const isCenter = rx === 0;
      ctx.beginPath();
      ctx.moveTo(pNear.x, pNear.y);
      ctx.lineTo(pFar.x, pFar.y);
      if (isCenter) {
        ctx.setLineDash([12, 16]);
        ctx.strokeStyle = `rgba(${pal.c2}, 0.28)`;
        ctx.lineWidth = 1.2;
      } else if (isCurb) {
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(${pal.c1}, 0.32)`;
        ctx.lineWidth = 1.3;
      } else {
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(${pal.line}, 0.1)`;
        ctx.lineWidth = 0.8;
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Planned ego trajectory ribbon
    const trajLeft = [];
    const trajRight = [];
    for (let z = 90; z <= 1300; z += 55) {
      const sway = Math.sin(z * 0.0028 - t * 1.4) * 14;
      const pL = project(52 - 18 + sway, 2, z);
      const pR = project(52 + 18 + sway, 2, z);
      if (pL && pR) {
        trajLeft.push(pL);
        trajRight.push(pR);
      }
    }
    if (trajLeft.length > 2) {
      ctx.beginPath();
      trajLeft.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      for (let i = trajRight.length - 1; i >= 0; i--) ctx.lineTo(trajRight[i].x, trajRight[i].y);
      ctx.closePath();
      const tg = ctx.createLinearGradient(0, height, 0, horizonY);
      tg.addColorStop(0, `rgba(${pal.c1}, 0.26)`);
      tg.addColorStop(1, `rgba(${pal.c2}, 0.02)`);
      ctx.fillStyle = tg;
      ctx.fill();

      ctx.beginPath();
      for (let i = 0; i < trajLeft.length; i++) {
        const mx = (trajLeft[i].x + trajRight[i].x) * 0.5;
        const my = (trajLeft[i].y + trajRight[i].y) * 0.5;
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      }
      ctx.strokeStyle = `rgba(${pal.c1}, 0.55)`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Wireframe buildings
    for (const b of cityBuildings) {
      b.z -= DRIVE_SPEED * dt;
      if (b.z < Z_NEAR - b.d) {
        b.z += Z_MAX;
        b.h = 150 + Math.random() * 440;
      }
    }
    cityBuildings.sort((a, b) => b.z - a.z);

    for (const b of cityBuildings) {
      const fade = Math.max(0, Math.min(1, 1 - b.z / Z_MAX));
      const nearFade = Math.max(0, Math.min(1, (b.z - 60) / 140));
      const alpha = fade * nearFade;
      const hue = b.alt ? pal.c2 : pal.c1;
      drawBox(
        b.x, 0, b.z, b.w, b.h, b.d,
        `rgba(${hue}, ${alpha * 0.22})`,
        `rgba(${hue}, ${alpha * 0.025})`,
        0.95
      );
    }

    // Tracked 3D vehicle bounding boxes
    for (const v of cityVehicles) {
      v.z -= v.speed * 60 * dt;
      if (v.z < Z_NEAR - 40) {
        v.z = Z_MAX - Math.random() * 200;
      }
    }
    cityVehicles.sort((a, b) => b.z - a.z);

    ctx.font = '9px "JetBrains Mono", monospace';
    for (const v of cityVehicles) {
      const fade = Math.max(0, Math.min(1, 1 - v.z / Z_MAX));
      const nearFade = Math.max(0, Math.min(1, (v.z - 80) / 120));
      const alpha = fade * nearFade;
      const hue = v.oncoming ? pal.c2 : pal.c1;
      const pts = drawBox(
        v.x, 2, v.z, v.w, v.h, v.d,
        `rgba(${hue}, ${alpha * 0.65})`,
        `rgba(${hue}, ${alpha * 0.09})`,
        1.25
      );

      if (pts && v.z > 180 && v.z < 1250) {
        const labelPt = pts[3];
        ctx.fillStyle = `rgba(${hue}, ${alpha * 0.72})`;
        ctx.fillText(`${v.id} · ${v.conf}`, labelPt.x, labelPt.y - 6);

        const pHead = project(v.x, 12, v.z);
        const pVel = project(v.x, 12, v.z + (v.oncoming ? -75 : 85));
        if (pHead && pVel) {
          ctx.beginPath();
          ctx.moveTo(pHead.x, pHead.y);
          ctx.lineTo(pVel.x, pVel.y);
          ctx.strokeStyle = `rgba(${hue}, ${alpha * 0.55})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }
    }
  }

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
    lastNow = now;
    ctx.clearRect(0, 0, width, height);
    drawAVCityReplay(dt);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', () => {
    resize();
    initCity();
  });

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
  }, { passive: true });

  window.addEventListener('mouseleave', () => {
    mouse.active = false;
  });

  resize();
  initCity();
  requestAnimationFrame(frame);
})();

/* ================================
   2. Ambient Cursor Glow
   ================================ */
(() => {
  const glow = document.getElementById('cursor-glow');
  if (!glow || window.matchMedia('(pointer: coarse)').matches) return;

  let tx = 0, ty = 0, cx = 0, cy = 0;

  window.addEventListener('mousemove', (e) => {
    tx = e.clientX;
    ty = e.clientY;
    glow.style.opacity = '1';
  }, { passive: true });

  window.addEventListener('mouseleave', () => {
    glow.style.opacity = '0';
  });

  function lerp() {
    cx += (tx - cx) * 0.1;
    cy += (ty - cy) * 0.1;
    glow.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
    requestAnimationFrame(lerp);
  }
  lerp();
})();

/* ================================
   3. 3D Tilt Card (Hero Portrait)
   ================================ */
(() => {
  const card = document.getElementById('tilt-card');
  if (!card || window.matchMedia('(pointer: coarse)').matches) return;

  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 12}deg)`;
  });

  card.addEventListener('mouseleave', () => {
    card.style.transform = 'rotateY(0deg) rotateX(0deg)';
  });
})();

/* ================================
   4. Spotlight Cards (Mouse-Tracking Border)
   ================================ */
document.querySelectorAll('.spotlight-card').forEach((card) => {
  card.addEventListener('mousemove', (e) => {
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    card.style.setProperty('--my', `${e.clientY - rect.top}px`);
  });
});

/* ================================
   5. Magnetic Buttons
   ================================ */
if (!window.matchMedia('(pointer: coarse)').matches) {
  document.querySelectorAll('.magnetic').forEach((btn) => {
    btn.addEventListener('mousemove', (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2;
      const y = e.clientY - rect.top - rect.height / 2;
      btn.style.transform = `translate(${x * 0.18}px, ${y * 0.24}px)`;
    });

    btn.addEventListener('mouseleave', () => {
      btn.style.transform = 'translate(0, 0)';
    });
  });
}

/* ================================
   6. Scroll Reveal Choreography
   ================================ */
(() => {
  const els = document.querySelectorAll('.reveal');
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  els.forEach((el) => observer.observe(el));
})();

/* ================================
   7. Scroll-Driven Trajectory Spine
   ================================ */
(() => {
  const container = document.getElementById('trajectory');
  const fill = document.getElementById('spine-fill');
  const beacon = document.getElementById('spine-beacon');
  const items = Array.from(document.querySelectorAll('[data-waypoint]'));
  if (!container || !fill || !beacon || !items.length) return;

  let ticking = false;

  function updateTrajectory() {
    ticking = false;
    const rect = container.getBoundingClientRect();
    const vh = window.innerHeight;
    const railHeight = Math.max(1, rect.height - 56);
    const focusY = vh * 0.42;
    const rawProgress = (focusY - (rect.top + 28)) / railHeight;
    const progress = Math.max(0, Math.min(1, rawProgress));

    fill.style.transform = `scaleY(${progress})`;
    beacon.style.transform = `translate(-50%, ${progress * railHeight}px)`;

    let activeIdx = 0;
    let closestDist = Infinity;

    items.forEach((item, idx) => {
      const r = item.getBoundingClientRect();
      const nodeY = r.top + 44;
      const dist = Math.abs(nodeY - focusY);
      if (dist < closestDist) {
        closestDist = dist;
        activeIdx = idx;
      }
      item.classList.toggle('reached', nodeY <= focusY + 40);
    });

    items.forEach((item, idx) => {
      item.classList.toggle('active', idx === activeIdx);
    });
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(updateTrajectory);
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  updateTrajectory();
})();

/* ================================
   8. Copy Email + Toast
   ================================ */
(() => {
  const toast = document.getElementById('toast');
  let timer;

  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => toast.classList.remove('show'), 2200);
  }

  document.querySelectorAll('[data-email]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const email = btn.getAttribute('data-email');
      try {
        await navigator.clipboard.writeText(email);
        showToast(`Copied ${email}`);
      } catch {
        showToast(email);
      }
    });
  });
})();
