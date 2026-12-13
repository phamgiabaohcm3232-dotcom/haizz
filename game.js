// ============================================================
// SECTION 14–17 — CHỐNG XUYÊN TƯỜNG & ĐẠO CỤ CUTSCENE
// ============================================================
let redButtonGroup = null;
let endingMissilesSpawned = false;
let endingNukeSpawned = false;
let endingExplosionTriggered = false;
let sacrificeNukesSpawned = false;
const securityGuards = [];

function _safeSound(fnName, fallbackName, arg) {
  if (typeof soundEngine === 'undefined') return;
  if (typeof soundEngine[fnName] === 'function') soundEngine[fnName](arg);
  else if (fallbackName && typeof soundEngine[fallbackName] === 'function') soundEngine[fallbackName](arg);
}

// Xử lý va chạm 2 vòng + bỏ qua gờ sàn thấp (0.25m) để chống xuyên góc tường & không kẹt sàn nhà xe
function _resolveNoClipCollisions(pos, radius) {
  const feetY = pos.y + 0.25;
  const headY = pos.y + 1.7;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (headY < c.minY || feetY > c.maxY) continue;
      const cx = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const cz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - cx, dz = pos.z - cz;
      const dSq = dx * dx + dz * dz;
      if (dSq > 1e-4) {
        const d = Math.sqrt(dSq);
        if (d < radius) {
          const push = (radius - d) / d;
          pos.x += dx * push;
          pos.z += dz * push;
        }
      } else {
        const dL = pos.x - c.minX + radius, dR = c.maxX - pos.x + radius;
        const dT = pos.z - c.minZ + radius, dB = c.maxZ - pos.z + radius;
        const m = Math.min(dL, dR, dT, dB);
        if (m === dL) pos.x = c.minX - radius;
        else if (m === dR) pos.x = c.maxX + radius;
        else if (m === dT) pos.z = c.minZ - radius;
        else pos.z = c.maxZ + radius;
      }
    }
  }
}

// Di chuyển chia nhỏ bước tối đa 0.12m, tách riêng trục X và Z -> tuyệt đối không xuyên tường mỏng 0.15m
function moveEntityNoClip(pos, moveX, moveZ, radius) {
  const dist = Math.hypot(moveX, moveZ);
  if (dist < 1e-5) return;
  const steps = Math.max(1, Math.ceil(dist / 0.12));
  const sx = moveX / steps;
  const sz = moveZ / steps;
  for (let s = 0; s < steps; s++) {
    pos.x += sx;
    _resolveNoClipCollisions(pos, radius);
    pos.z += sz;
    _resolveNoClipCollisions(pos, radius);
  }
}

function buildMissileMesh(accentHex) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.32, 3.6, 10),
    new THREE.MeshLambertMaterial({ color: 0xe2e8f0 })
  );
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.28, 1.1, 10),
    new THREE.MeshLambertMaterial({ color: accentHex || 0xdc2626 })
  );
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 2.35;
  g.add(nose);

  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.35, 10),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  stripe.rotation.x = Math.PI / 2;
  stripe.position.z = 0.8;
  g.add(stripe);

  const finMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.85, 0.7), finMat);
    const a = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.35, Math.sin(a) * 0.35, -1.55);
    fin.rotation.z = a;
    g.add(fin);
  }

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 1.8, 8),
    new THREE.MeshBasicMaterial({ color: 0xff6b00 })
  );
  flame.rotation.x = -Math.PI / 2;
  flame.position.z = -2.6;
  g.add(flame);
  g.userData.flame = flame;

  markDynamic(g);
  return g;
}

function buildRedButtonProp() {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.14, 0.44),
    new THREE.MeshLambertMaterial({ color: 0x1e293b })
  );
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.12, 0.05, 16),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  rim.position.y = 0.09;
  const btn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.09, 0.09, 16),
    new THREE.MeshBasicMaterial({ color: 0xff1111 })
  );
  btn.position.y = 0.13;
  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.35, 8),
    new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
  );
  antenna.position.set(0.12, 0.2, -0.16);
  g.add(box, rim, btn, antenna);
  g.userData.btnMesh = btn;
  markDynamic(g);
  return g;
}

function clearCutsceneProjectiles() {
  endingMissiles.forEach(m => { if (m.mesh) scene.remove(m.mesh); });
  endingMissiles = [];
  if (endingNuke) { scene.remove(endingNuke); endingNuke = null; }
  sacrificeMissiles.forEach(m => { if (m.mesh) scene.remove(m.mesh); });
  sacrificeMissiles = [];
  sacrificeNukes.forEach(n => { if (n.mesh) scene.remove(n.mesh); });
  sacrificeNukes = [];
  if (redButtonGroup) { scene.remove(redButtonGroup); redButtonGroup = null; }
  if (nukeMesh) { scene.remove(nukeMesh); nukeMesh = null; }
  if (mushroomCloudMesh) { scene.remove(mushroomCloudMesh); mushroomCloudMesh = null; }
}

function showCutsceneCaption(speaker, text) {
  const box = document.getElementById('dialogue-box');
  const sp = document.getElementById('dialogue-speaker');
  const tx = document.getElementById('dialogue-text');
  if (!box || !sp || !tx) return;
  if (sp.textContent !== speaker || tx.textContent !== text) {
    sp.textContent = speaker;
    tx.textContent = text;
  }
  box.classList.remove('hidden');
}

function hideCutsceneCaption() {
  const box = document.getElementById('dialogue-box');
  if (box) box.classList.add('hidden');
}

// ============================================================
// SECTION 18 — ENDING CUTSCENE (2 Thầy dịch chuyển bị húc bay + Nút Đỏ + Tên lửa tứ phương + Bom Little Boy/Fat Man)
// ============================================================
function triggerScene6Ending() {
  gameState = 'ENDING';
  handGroup.visible = false;
  document.exitPointerLock();
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('interact-prompt').classList.add('hidden');
  const gUI = document.getElementById('ghost-countdown-ui');
  if (gUI) gUI.style.display = 'none';
  clearCutsceneProjectiles();
  soundEngine.playTankRoar();

  Object.assign(endingCutscene, {
    active: true, time: 0, shakeTime: 0, shakeIntensity: 0,
    doorBurst: false, collision: false, bossLanded: false,
    viceCollision: false, viceLanded: false, buttonPressed: false,
    gateBroken: false, endShown: false, cloudsShown: false
  });
  endingMissilesSpawned = false;
  endingNukeSpawned = false;
  endingExplosionTriggered = false;
  endingCutscene.bossVel.set(0, 0, 0);
  endingCutscene.bossAngular.set(0, 0, 0);
  endingCutscene.viceVel.set(0, 0, 0);
  endingCutscene.viceAngular.set(0, 0, 0);

  tankGroup.position.set(0, 0, -45);
  tankGroup.rotation.set(0, 0, 0);
  tankGroup.matrixAutoUpdate = true;
  tankGroup.updateMatrix();

  // Dù đang ở đâu trên bản đồ, 2 Thầy lập tức dịch chuyển ra giữa sân trước đường lao của xe tăng
  bossGroup.position.set(-1.6, 0, 12);
  bossGroup.rotation.set(0, Math.PI, 0);
  bossGroup.matrixAutoUpdate = true;
  bossGroup.updateMatrix();
  if (bossGroup.userData.leftArm) {
    bossGroup.userData.leftArm.rotation.set(0, 0, 0);
    bossGroup.userData.rightArm.rotation.set(0, 0, 0);
    bossGroup.userData.leftLeg.rotation.set(0, 0, 0);
    bossGroup.userData.rightLeg.rotation.set(0, 0, 0);
  }

  viceBossGroup.position.set(1.6, 0, 18);
  viceBossGroup.rotation.set(0, Math.PI, 0);
  viceBossGroup.matrixAutoUpdate = true;
  viceBossGroup.updateMatrix();
  if (viceBossGroup.userData.leftArm) {
    viceBossGroup.userData.leftArm.rotation.set(0, 0, 0);
    viceBossGroup.userData.rightArm.rotation.set(0, 0, 0);
    viceBossGroup.userData.leftLeg.rotation.set(0, 0, 0);
    viceBossGroup.userData.rightLeg.rotation.set(0, 0, 0);
  }

  ['quy', 'tinh', 'nhien', 'thach', 'huan', 'vu'].forEach(id => {
    if (npcs[id]) npcs[id].visible = false;
  });
  minionGhosts.forEach(m => { m.group.visible = false; });
  securityGuards.forEach(g => { g.group.visible = false; });

  if (mainGateMesh) {
    mainGateMesh.position.set(0, 1.7, 126);
    mainGateMesh.rotation.set(0, 0, 0);
    mainGateMesh.matrixAutoUpdate = true;
    mainGateMesh.updateMatrix();
  }

  camera.up.set(0, 1, 0);
  camera.position.set(5, 1.8, -36);
  camera.lookAt(0, 1.5, -45);
}

function updateEndingCutscene(dt) {
  if (!endingCutscene.active) return;
  endingCutscene.time += dt;
  const t = endingCutscene.time;

  let shakeOffset = null;
  if (endingCutscene.shakeTime > 0) {
    endingCutscene.shakeTime -= dt;
    const s = endingCutscene.shakeIntensity * Math.max(0, endingCutscene.shakeTime / 0.8);
    shakeOffset = {
      x: (Math.random() - 0.5) * s * 2,
      y: (Math.random() - 0.5) * s * 2,
      z: (Math.random() - 0.5) * s * 2
    };
  }

  // Pha 1 (0 -> 2.2s): Xe tăng gầm rú phá cửa nhà kho lao ra sân
  if (t < 2.2) {
    if (!endingCutscene.doorBurst && t > 0.35) {
      endingCutscene.doorBurst = true;
      soundEngine.playHakiBurst();
    }
    showCutsceneCaption('CÔ VOTHITHUHA', 'Động cơ xe tăng đã nổ máy! Phá cửa nhà kho lao thẳng ra sân trường!');
    camera.position.set(6, 2.1, -34);
    camera.lookAt(0, 1.5, -42);
    if (t < 1.3) {
      tankGroup.position.set(Math.sin(t * 28) * 0.05, Math.abs(Math.sin(t * 22)) * 0.04, -45);
    } else {
      tankGroup.position.set(0, 0, -45 + (t - 1.3) * 16);
    }

  // Pha 2 (2.2 -> 4.6s): 2 Thầy dịch chuyển ra giữa sân kết ấn "Bành trướng lãnh địa..." chưa kịp dứt câu!
  } else if (t < 4.6) {
    const lt = t - 2.2;
    tankGroup.position.set(0, 0, -30.6 + lt * 18.2);
    showCutsceneCaption('THẦY LVL & PHÓ HIỆU TRƯỞNG ĐĐQ', '*DỊCH CHUYỂN!* "Đứng lại! BÀNH TRƯỚNG LÃNH ĐỊA: VÔ HẠN VỖ—"');
    if (lt < 0.25) soundEngine.playDomainExpansion();
    if (bossGroup.userData.leftArm) {
      const lift = Math.min(1, lt / 0.9);
      bossGroup.userData.leftArm.rotation.x = -2.3 * lift;
      bossGroup.userData.rightArm.rotation.x = -2.3 * lift;
      viceBossGroup.userData.leftArm.rotation.x = -2.3 * lift;
      viceBossGroup.userData.rightArm.rotation.x = -2.3 * lift;
    }
    camera.position.set(8, 2.4, 24);
    camera.lookAt(0, 1.6, 8);

  // Pha 3 (4.6 -> 7.6s): Chưa kịp dứt câu bị Xe Tăng húc bay cả 2 Thầy + tông sập Cổng Trường
  } else if (t < 7.6) {
    const lt = t - 4.6;
    tankGroup.position.set(0, 0, 11 + lt * 43);

    if (!endingCutscene.collision && tankGroup.position.z >= 11.5) {
      endingCutscene.collision = true;
      endingCutscene.shakeTime = 0.85; endingCutscene.shakeIntensity = 1.1;
      soundEngine.playTankRoar(); soundEngine.playHakiBurst();
      endingCutscene.bossVel.set(-3.5, 16, -9);
      endingCutscene.bossAngular.set(7, 3, 6);
      showCutsceneCaption('💥 RẦM!!!', '"Á Á Á Á Á!!!" — Chưa kịp đọc xong tên chiêu, cả 2 Thầy đã bị xe tăng húc bay vút lên trời!');
    }
    if (!endingCutscene.viceCollision && tankGroup.position.z >= 17.5) {
      endingCutscene.viceCollision = true;
      endingCutscene.shakeTime = 0.7; endingCutscene.shakeIntensity = 1.1;
      soundEngine.playHakiBurst();
      endingCutscene.viceVel.set(3.5, 17, -8);
      endingCutscene.viceAngular.set(6, -3, 5);
    }

    if (endingCutscene.collision) {
      endingCutscene.bossVel.y -= 20 * dt;
      bossGroup.position.x += endingCutscene.bossVel.x * dt;
      bossGroup.position.y += endingCutscene.bossVel.y * dt;
      bossGroup.position.z += endingCutscene.bossVel.z * dt;
      bossGroup.rotation.x += endingCutscene.bossAngular.x * dt;
      bossGroup.rotation.z += endingCutscene.bossAngular.z * dt;
    }
    if (endingCutscene.viceCollision) {
      endingCutscene.viceVel.y -= 20 * dt;
      viceBossGroup.position.x += endingCutscene.viceVel.x * dt;
      viceBossGroup.position.y += endingCutscene.viceVel.y * dt;
      viceBossGroup.position.z += endingCutscene.viceVel.z * dt;
      viceBossGroup.rotation.x += endingCutscene.viceAngular.x * dt;
      viceBossGroup.rotation.z += endingCutscene.viceAngular.z * dt;
    }

    if (!endingCutscene.gateBroken && tankGroup.position.z >= 123) {
      endingCutscene.gateBroken = true;
      endingCutscene.shakeTime = 0.6; endingCutscene.shakeIntensity = 0.9;
      unlockDoorAABB('main_gate');
      soundEngine.playHakiBurst();
      if (mainGateMesh) {
        mainGateMesh.position.set(0, 0.2, 131);
        mainGateMesh.rotation.set(Math.PI / 2, 0, 0);
        mainGateMesh.updateMatrix();
      }
      showCutsceneCaption('CỔNG TRƯỜNG BỊ HÚC SẬP!', 'Xe tăng tông bay cánh cổng sắt, thoát hẳn ra ngoài khuôn viên trường!');
    }

    camera.position.set(11, 4.2, Math.min(138, tankGroup.position.z + 10));
    camera.lookAt(0, 2.0, tankGroup.position.z - 2);

  // Pha 4 (7.6 -> 9.8s): Cô VoThiThuHa lấy ra 1 chiếc nút đỏ và bấm vào!
  } else if (t < 9.8) {
    const lt = t - 7.6;
    if (!endingCutscene.bossLanded) {
      endingCutscene.bossLanded = true;
      bossGroup.position.set(-3, 12.6, -26);
      bossGroup.rotation.set(Math.PI / 2, 0, 0);
    }
    if (!endingCutscene.viceLanded) {
      endingCutscene.viceLanded = true;
      viceBossGroup.position.set(3, 12.6, -26);
      viceBossGroup.rotation.set(Math.PI / 2, 0, 0);
    }
    tankGroup.position.set(0, 0, 140);

    if (!redButtonGroup) {
      redButtonGroup = buildRedButtonProp();
      redButtonGroup.position.set(0, 3.0, 141.2);
      redButtonGroup.rotation.set(0.35, 0, 0);
      scene.add(redButtonGroup);
    }

    showCutsceneCaption('CÔ VOTHITHUHA', '"Thoát rồi... nhưng ngôi trường ma ám này không thể để tồn tại được! Tạm biệt!" — *LẤY NÚT ĐỎ RA BẤM!*');
    if (lt > 1.1 && !endingCutscene.buttonPressed) {
      endingCutscene.buttonPressed = true;
      if (redButtonGroup.userData.btnMesh) redButtonGroup.userData.btnMesh.position.y = 0.095;
      soundEngine.playGunshot();
      _safeSound('playAlarm', 'playHakiBurst');
    }
    camera.position.set(0, 3.45, 142.1);
    camera.lookAt(0, 3.0, 141.2);

  // Pha 5 (9.8 -> 13.0s): 8 quả tên lửa từ tứ phương bay đến dội xuống trường!
  } else if (t < 13.0) {
    if (redButtonGroup) redButtonGroup.visible = false;
    if (!endingMissilesSpawned) {
      endingMissilesSpawned = true;
      soundEngine.playTankRoar();
      const colors = [0xdc2626, 0x2563eb, 0xf8fafc, 0xfacc15];
      const count = 8;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + 0.25;
        const dist = 160 + (i % 3) * 20;
        const startPos = new THREE.Vector3(Math.cos(ang) * dist, 75 + (i % 4) * 14, Math.sin(ang) * dist - 10);
        const endPos = new THREE.Vector3((Math.random() - 0.5) * 44, 2, -15 + (Math.random() - 0.5) * 35);
        const mesh = buildMissileMesh(colors[i % colors.length]);
        mesh.position.copy(startPos);
        mesh.lookAt(endPos);
        scene.add(mesh);
        endingMissiles.push({ mesh, start: startPos, end: endPos, hit: false });
      }
    }

    const p = Math.min(1, (t - 9.8) / 2.6);
    showCutsceneCaption('🚀 MƯA TÊN LỬA TỨ PHƯƠNG!', '8 quả tên lửa từ bốn phương tám hướng rẽ mây lao thẳng xuống dội bom toàn bộ ngôi trường!');
    endingMissiles.forEach(m => {
      m.mesh.position.lerpVectors(m.start, m.end, p);
      m.mesh.lookAt(m.end);
      if (m.mesh.userData.flame) m.mesh.userData.flame.scale.setScalar(0.8 + Math.sin(t * 40) * 0.25);
      if (p >= 0.98 && !m.hit) {
        m.hit = true;
        m.mesh.visible = false;
        endingCutscene.shakeTime = 0.7;
        endingCutscene.shakeIntensity = 1.2;
        soundEngine.playHakiBurst();
      }
    });

    camera.position.set(0, 52, 152);
    camera.lookAt(0, 12, -10);

  // Pha 6 (13.0 -> 16.0s): 1 quả bom hạt nhân siêu to kiểu Little Boy / Fat Man rơi thẳng xuống!
  } else if (t < 16.0) {
    if (!endingNukeSpawned) {
      endingNukeSpawned = true;
      endingNuke = buildNukeMesh();
      endingNuke.scale.set(2.8, 2.8, 2.8);
      endingNuke.position.set(0, 135, -10);
      markDynamic(endingNuke);
      scene.add(endingNuke);
      soundEngine.playTankRoar();
    }
    const p = Math.min(1, (t - 13.0) / 2.9);
    const fall = p * p;
    endingNuke.position.y = 135 - fall * 131;
    endingNuke.rotation.y += dt * 2.2;
    if (endingNuke.userData.blinkMat) {
      endingNuke.userData.blinkMat.color.setHex(Math.floor(t * 10) % 2 === 0 ? 0xff0000 : 0xffff00);
    }

    showCutsceneCaption('☢️ LITTLE BOY & FAT MAN', 'Một quả BOM HẠT NHÂN SIÊU TO KHỔNG LỒ rít gió lao thẳng từ tầng mây xuống giữa sân trường!');
    camera.position.set(26, Math.max(18, endingNuke.position.y + 8), 40);
    camera.lookAt(0, endingNuke.position.y, -10);

  // Pha 7 (16.0 -> 20.0s): Vụ nổ cột nấm siêu khổng lồ + 6 học sinh vẫn vỗ tay trên mây
  } else if (t < 20.0) {
    const lt = t - 16.0;
    if (!endingExplosionTriggered) {
      endingExplosionTriggered = true;
      endingCutscene.shakeTime = 1.8;
      endingCutscene.shakeIntensity = 2.4;
      if (endingNuke) { scene.remove(endingNuke); endingNuke = null; }
      _safeSound('playBoom', 'playTankRoar');
      soundEngine.playDomainExpansion();
      mushroomCloudMesh = buildMushroomCloud();
      mushroomCloudMesh.position.set(0, 0, -10);
      mushroomCloudMesh.scale.set(0.1, 0.1, 0.1);
      scene.add(mushroomCloudMesh);
    }

    if (lt < 0.35) scene.background.setHex(0xffffff);
    else if (lt < 0.8) scene.background.setHex(0xffaa00);
    else if (lt < 1.5) scene.background.setHex(0x661a00);
    else scene.background.setHex(0x1f0705);

    const grow = Math.min(1, lt / 2.2);
    const gs = 1.0 + grow * 4.5;
    if (mushroomCloudMesh) mushroomCloudMesh.scale.set(gs, gs * 1.25, gs);

    if (!endingCutscene.cloudsShown && lt > 1.2) {
      endingCutscene.cloudsShown = true;
      ['quy', 'tinh', 'nhien', 'thach', 'huan', 'vu'].forEach((id, i) => {
        if (npcs[id]) {
          npcs[id].visible = true;
          npcs[id].position.set(-10 + i * 4, 58, 12);
          npcs[id].rotation.set(0, 0, 0);
        }
      });
      soundEngine.playMemeLaugh();
    }

    showCutsceneCaption('☢️ CHIẾN THẮNG TUYỆT ĐỐI!', 'Cột nấm hạt nhân khổng lồ như Hiroshima & Nagasaki bốc lên ngút trời — còn 6 học trò vẫn lơ lửng vỗ tay trên mây...');
    camera.position.set(0, 56, 158);
    camera.lookAt(0, 42, -10);

  } else {
    if (!endingCutscene.endShown) {
      endingCutscene.endShown = true;
      hideCutsceneCaption();
      document.getElementById('end-title').textContent = '🏆 CHIẾN THẮNG — THE END!';
      document.getElementById('end-desc').textContent = player.inventory.shell
        ? 'Cô VoThiThuHa đã lái xe tăng húc bay 2 Thầy ngay lúc chưa kịp Bành Trướng Lãnh Địa, bấm nút đỏ dội mưa tên lửa và quả bom hạt nhân siêu to (kèm Đạn Pháo giả)! 6 học trò vẫn vỗ tay trên mây...'
        : 'Cô VoThiThuHa đã húc bay 2 Thầy trước khi kịp Bành Trướng Lãnh Địa, tông sập cổng trường rồi bấm nút đỏ gọi mưa tên lửa cùng bom hạt nhân siêu to xóa sổ ngôi trường!';
      document.getElementById('btn-retry').style.display = 'none';
      document.getElementById('end-screen').classList.remove('hidden');
    }
  }

  if (shakeOffset) {
    camera.position.x += shakeOffset.x;
    camera.position.y += shakeOffset.y;
    camera.position.z += shakeOffset.z;
  }

  tankGroup.updateMatrixWorld(true);
  bossGroup.updateMatrixWorld(true);
  viceBossGroup.updateMatrixWorld(true);
  if (endingNuke) endingNuke.updateMatrixWorld(true);
  if (mushroomCloudMesh) mushroomCloudMesh.updateMatrixWorld(true);
}

// ============================================================
// SECTION 19 — GROUND HEIGHT
// ============================================================
function getGroundHeightAt(x, yFeet, z) {
  if (x >= -36 && x <= 36 && z >= -32 && z <= -20) {
    if (x >= 29.8 && x <= 36.0 && z <= -20.0 && z >= -29.8 && yFeet <= 4.6) {
      return THREE.MathUtils.clamp((-20.2 - z) / 9.2, 0, 1) * 4.0;
    }
    if (x >= -36.0 && x <= -29.8 && z <= -20.0 && z >= -29.8 && yFeet >= 3.5 && yFeet <= 8.6) {
      return 4.0 + THREE.MathUtils.clamp((-20.2 - z) / 9.2, 0, 1) * 4.0;
    }
    if (yFeet >= 7.4 && !(x <= -29.8 && z <= -20.0 && z >= -29.6)) return 8.0;
    if (yFeet >= 3.4 && !(x >= 29.8 && z <= -20.0 && z >= -29.6)) return 4.0;
  }
  return 0;
}

// ============================================================
// SECTION 20 — GAMEPLAY LOOP
// ============================================================
const _gpFwd = new THREE.Vector3();
const _gpRight = new THREE.Vector3();
const _gpInput = new THREE.Vector3();

function updateGameplay(dt) {
  if (!document.getElementById('computer-modal').classList.contains('hidden')) return;

  _gpFwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
  _gpRight.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
  _gpInput.set(0, 0, 0);
  if (inputState.forward) _gpInput.add(_gpFwd);
  if (inputState.backward) _gpInput.sub(_gpFwd);
  if (inputState.right) _gpInput.add(_gpRight);
  if (inputState.left) _gpInput.sub(_gpRight);
  if (_gpInput.lengthSq() > 0) _gpInput.normalize();

  const isSprinting = inputState.sprint && player.stamina > 5 && !player.crouching && _gpInput.lengthSq() > 0;
  let targetSpeed = player.walkSpeed;
  if (isSprinting) { targetSpeed = player.sprintSpeed; player.stamina = Math.max(0, player.stamina - 20 * dt); }
  else player.stamina = Math.min(100, player.stamina + 25 * dt);
  if (player.crouching) targetSpeed *= 0.55;

  const accel = Math.min(1, 18 * dt);
  player.vel.x += (_gpInput.x * targetSpeed - player.vel.x) * accel;
  player.vel.z += (_gpInput.z * targetSpeed - player.vel.z) * accel;

  if (inputState.jump && player.onGround) { player.vel.y = player.jumpForce; player.onGround = false; }
  player.vel.y -= player.gravity * dt;

  player.pos.x = THREE.MathUtils.clamp(player.pos.x + player.vel.x * dt, -128, 128);
  player.pos.z = THREE.MathUtils.clamp(player.pos.z + player.vel.z * dt, -128, 128);
  player.pos.y += player.vel.y * dt;

  const currentEyeH = player.crouching ? 1.1 : player.eyeHeight;
  resolvePlayerCollisions(player.pos, currentEyeH);

  const feetY = player.pos.y - currentEyeH;
  const floorY = getGroundHeightAt(player.pos.x, feetY + 0.35, player.pos.z);
  if (feetY <= floorY && player.vel.y <= 0) {
    player.pos.y = floorY + currentEyeH; player.vel.y = 0; player.onGround = true;
  } else if (feetY > floorY + 0.08) player.onGround = false;
  if (player.onGround && Math.abs(feetY - floorY) <= 0.35) player.pos.y = floorY + currentEyeH;

  const horizSpeed = Math.hypot(player.vel.x, player.vel.z);
  const walkBob = (player.onGround && horizSpeed > 0.5) ? Math.sin(clock.elapsedTime * 13) * 0.04 : 0;
  camera.up.set(0, 1, 0);
  camera.position.set(player.pos.x, player.pos.y + walkBob, player.pos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = player.yaw;
  camera.rotation.x = player.pitch;
  camera.rotation.z = 0;

  if (player.batonCooldown > 0) {
    player.batonCooldown = Math.max(0, player.batonCooldown - dt);
    updateBatonUI();
  }
  if (player.pickupBoostTimer > 0) player.pickupBoostTimer = Math.max(0, player.pickupBoostTimer - dt);

  if (batonMesh && batonMesh.userData.tipMat) {
    const pulse = 0.7 + Math.sin(clock.elapsedTime * 12) * 0.3;
    batonMesh.userData.tipMat.color.setRGB(0.13 * pulse, 0.83 * pulse, 0.93 * pulse);
  }

  const staminaEl = document.getElementById('stamina-fill');
  if (staminaEl) staminaEl.style.width = `${player.stamina}%`;
  const stealthEl = document.getElementById('stealth-status');
  if (stealthEl) stealthEl.textContent = !player.onGround
    ? 'Đang nhảy' : (player.crouching ? 'Đang cúi (Êm)' : (isSprinting ? 'Chạy nhanh (Ồn)' : 'Đi bộ'));

  if (gameState === 'SCENE2_PLAY') {
    if (player.pos.distanceTo(npcs.nhien.position) < 5.0) {
      playDialogueSequence([
        { speaker: 'NHIÊN', text: 'Tới Phòng Hội Đồng rồi nè Vũ! Trường rộng thế này không biết ông LVL giờ này ngủ chưa hay vẫn đang đi soi học sinh nữa haha.' },
        { speaker: 'VŨ', text: 'Ông LVL mà nghe thấy câu này chắc bắt cả đám chép phạt 100 trang quá!' }
      ], startScene3);
    }
    return;
  }

  let nearItem = null; let bestDist = 4.6;
  for (const item of interactables) {
    if (!item.active) continue;
    item.mesh.rotation.y += dt * 2.0;
    const dx = player.pos.x - item.pos.x;
    const dz = player.pos.z - item.pos.z;
    const hd = Math.hypot(dx, dz);
    const sameLevel = Math.abs((player.pos.y - currentEyeH) - (item.pos.y - 1.0)) < 2.6;
    if (sameLevel && hd < bestDist) { bestDist = hd; nearItem = item; }
  }
  const promptEl = document.getElementById('interact-prompt');
  if (nearItem) {
    if (promptEl) {
      promptEl.classList.remove('hidden');
      promptEl.innerHTML = `Nhấn <b>[E]</b>: ${nearItem.name}`;
    }
    if (inputState.interact) { inputState.interact = false; nearItem.onUse(nearItem); }
  } else if (promptEl) promptEl.classList.add('hidden');

  updateBossAI(dt, isSprinting);
  updateViceBossAI(dt, isSprinting);
  updateMinionGhosts(dt);
  updateSecurityGuards(dt);
  updateGhostCountdownUI();
}

// ============================================================
// SECTION 21 — BOSS 1 LVL AI (Chống xuyên tường 100% + Chống bắt xuyên tường + Buff tốc)
// ============================================================
function updateBossAI(dt, playerSprinting) {
  if (bossV9.pickupBoostTimer > 0) bossV9.pickupBoostTimer = Math.max(0, bossV9.pickupBoostTimer - dt);
  if (bossV9.stunTimer > 0) {
    bossV9.stunTimer -= dt;
    bossGroup.rotation.z = Math.sin(clock.elapsedTime * 30) * 0.35;
    if (bossV9.stunTimer <= 0) bossGroup.rotation.z = 0;
    return;
  }

  const eyeH = player.crouching ? 1.1 : player.eyeHeight;
  const playerFeetY = player.pos.y - eyeH;
  const horizDist = Math.hypot(player.pos.x - bossAI.pos.x, player.pos.z - bossAI.pos.z);
  const yDiff = Math.abs(playerFeetY - bossAI.pos.y);
  if (horizDist <= 1.95 && yDiff <= 2.2 && _v9HasLineOfSight(bossAI.pos, player.pos, eyeH)) { handlePlayerCaught(); return; }

  const distToPlayer = bossAI.pos.distanceTo(player.pos);
  const sameFloor = yDiff < 2.4;
  const viewRange = player.crouching ? 11 : 24;

  let canSee = false;
  if (distToPlayer < 45) {
    if (clock.elapsedTime - bossV9.lastLoSAt > 0.12) {
      bossV9.lastLoSAt = clock.elapsedTime;
      bossV9.lastCanSee = sameFloor
        && _isInConeYaw(bossGroup, bossAI.pos, player.pos, 115, viewRange)
        && _v9HasLineOfSight(bossAI.pos, player.pos, eyeH);
    }
    canSee = bossV9.lastCanSee;
  } else {
    bossV9.lastCanSee = false;
  }

  if (canSee) {
    bossV9.lastKnownPos.copy(player.pos);
    bossV9.lastKnownValid = true;
    bossV9.lostSightTimer = 0;
    if (bossV9.state !== 'CHASE') { bossV9.state = 'CHASE'; bossV9.searchTimer = 0; }
  } else if (bossV9.state === 'CHASE') {
    bossV9.lostSightTimer += dt;
    if (bossV9.lostSightTimer > 2.5) {
      bossV9.state = 'SEARCH'; bossV9.searchTimer = 3.5; bossV9.lostSightTimer = 0;
      bossV9.speedBoostActive = false;
    }
  }

  if (bossV9.state !== 'CHASE') {
    for (let i = _v9NoiseQueue.length - 1; i >= 0; i--) {
      const ev = _v9NoiseQueue[i];
      const dx = bossAI.pos.x - ev.x, dz = bossAI.pos.z - ev.z;
      const dy = Math.abs(bossAI.pos.y - ev.y);
      const nd = Math.sqrt(dx * dx + dz * dz);
      if (nd <= ev.radius && dy < 3.0) {
        bossV9.state = 'INVESTIGATE';
        bossV9.lastKnownPos.set(ev.x, bossAI.pos.y, ev.z);
        bossV9.lastKnownValid = true;
        bossV9.searchTimer = 0; bossV9.lostSightTimer = 0;
        _v9NoiseQueue.splice(i, 1);
        break;
      }
    }
  }

  const baseSpeed = difficulty === 'hard' ? 6.5 : 5.0;
  const chaseSpeed = difficulty === 'hard' ? 8.6 : 7.2;
  let speed = baseSpeed;
  let target = null;
  let lookRotate = 0;

  if (bossV9.state === 'CHASE') {
    speed = chaseSpeed;
    target = canSee ? player.pos : bossV9.lastKnownPos;
  } else if (bossV9.state === 'INVESTIGATE') {
    if (bossAI.pos.distanceTo(bossV9.lastKnownPos) < 2.2) {
      bossV9.state = 'SEARCH'; bossV9.searchTimer = 3.5;
    } else { speed = baseSpeed * 1.15; target = bossV9.lastKnownPos; }
  } else if (bossV9.state === 'SEARCH') {
    if (bossAI.pos.distanceTo(bossV9.lastKnownPos) > 1.5) { speed = baseSpeed * 1.15; target = bossV9.lastKnownPos; }
    else {
      speed = 0; lookRotate = 1.5;
      bossV9.searchTimer -= dt;
      if (bossV9.searchTimer <= 0) { bossV9.state = 'PATROL'; bossV9.speedBoostActive = false; }
    }
  } else {
    if (bossAI.pos.distanceTo(bossAI.targetPoint) < 1.8) {
      bossAI.targetPoint.copy(bossAI.waypoints[Math.floor(Math.random() * bossAI.waypoints.length)]);
    }
    target = bossAI.targetPoint;
  }

  if (bossV9.pickupBoostTimer > 0) speed *= 1.65;
  else if (bossV9.speedBoostActive) speed *= 1.3;

  let moved = false;
  if (target && speed > 0.01) {
    _v9BossFwd.set(target.x - bossAI.pos.x, 0, target.z - bossAI.pos.z);
    const dLen = _v9BossFwd.length();
    if (dLen > 0.05) {
      _v9BossFwd.multiplyScalar(1 / dLen);
      moveEntityNoClip(bossAI.pos, _v9BossFwd.x * speed * dt, _v9BossFwd.z * speed * dt, 0.45);
      bossGroup.position.set(bossAI.pos.x, bossAI.pos.y, bossAI.pos.z);
      const tAngle = Math.atan2(_v9BossFwd.x, _v9BossFwd.z);
      bossGroup.rotation.y = _lerpAngle(bossGroup.rotation.y, tAngle, Math.min(1, 8 * dt));
      bossV9.walkCycle += dt * speed * 1.6;
      const swing = Math.sin(bossV9.walkCycle) * 0.55;
      if (bossGroup.userData.leftLeg) {
        bossGroup.userData.leftLeg.rotation.x = swing;
        bossGroup.userData.rightLeg.rotation.x = -swing;
        bossGroup.userData.leftArm.rotation.x = -swing * 0.8;
        bossGroup.userData.rightArm.rotation.x = swing * 0.8;
      }
      moved = true;
    }
  }
  if (lookRotate > 0) bossGroup.rotation.y += dt * lookRotate;

  // Thoát kẹt tường cho mọi trạng thái (kể cả PATROL)
  const mv = bossAI.pos.distanceToSquared(bossV9.prevPos);
  if (moved && mv < 0.0004) {
    bossV9.stuckTimer += dt;
    if (bossV9.stuckTimer > 1.0) {
      bossV9.stuckTimer = 0;
      bossV9.speedBoostActive = false;
      bossV9.state = 'PATROL';
      bossAI.targetPoint.copy(bossAI.waypoints[Math.floor(Math.random() * bossAI.waypoints.length)]);
    }
  } else bossV9.stuckTimer = 0;
  bossV9.prevPos.copy(bossAI.pos);

  bossV9.clapCooldown -= dt;
  if (distToPlayer < 26 && bossV9.clapCooldown <= 0) {
    const vol = Math.max(0.05, 1 - distToPlayer / 26);
    soundEngine.playClap(vol);
    bossV9.clapCooldown = THREE.MathUtils.clamp(distToPlayer / 20, 0.28, 1.1);
    const vig = document.getElementById('danger-vignette');
    if (vig) vig.style.boxShadow = `inset 0 0 120px rgba(220, 38, 38, ${vol * 0.65})`;
  } else if (distToPlayer >= 26) {
    const vig = document.getElementById('danger-vignette');
    if (vig) vig.style.boxShadow = 'inset 0 0 120px rgba(220, 38, 38, 0)';
  }

  if (playerSprinting && Math.hypot(player.vel.x, player.vel.z) > 3) {
    if (clock.elapsedTime - bossV9.lastSprintNoise > 0.6) {
      bossV9.lastSprintNoise = clock.elapsedTime;
      emitNoise(player.pos, 20, 'sprint');
    }
  }

  for (let i = _v9NoiseQueue.length - 1; i >= 0; i--) {
    if (clock.elapsedTime - _v9NoiseQueue[i].t > 5.0) _v9NoiseQueue.splice(i, 1);
  }
}

// ============================================================
// SECTION 22 — BOSS 2 ĐĐQ AI (Chống xuyên tường 100% + Chống bắt xuyên tường + Buff tốc)
// ============================================================
function updateViceBossAI(dt, playerSprinting) {
  if (viceBossV11.pickupBoostTimer > 0) viceBossV11.pickupBoostTimer = Math.max(0, viceBossV11.pickupBoostTimer - dt);
  if (viceBossV11.stunTimer > 0) {
    viceBossV11.stunTimer -= dt;
    viceBossGroup.rotation.z = Math.sin(clock.elapsedTime * 30) * 0.35;
    if (viceBossV11.stunTimer <= 0) viceBossGroup.rotation.z = 0;
    return;
  }

  const eyeH = player.crouching ? 1.1 : player.eyeHeight;
  const playerFeetY = player.pos.y - eyeH;
  const horizDist = Math.hypot(player.pos.x - viceBossAI.pos.x, player.pos.z - viceBossAI.pos.z);
  const yDiff = Math.abs(playerFeetY - viceBossAI.pos.y);
  if (horizDist <= 1.95 && yDiff <= 2.2 && _v9HasLineOfSight(viceBossAI.pos, player.pos, eyeH)) { handlePlayerCaught(); return; }

  const distToPlayer = viceBossAI.pos.distanceTo(player.pos);
  const sameFloor = yDiff < 2.4;
  const viewRange = player.crouching ? 11 : 24;

  let canSee = false;
  if (distToPlayer < 45) {
    if (clock.elapsedTime - viceBossV11.lastLoSAt > 0.12) {
      viceBossV11.lastLoSAt = clock.elapsedTime;
      viceBossV11.lastCanSee = sameFloor
        && _isInConeYaw(viceBossGroup, viceBossAI.pos, player.pos, 115, viewRange)
        && _v9HasLineOfSight(viceBossAI.pos, player.pos, eyeH);
    }
    canSee = viceBossV11.lastCanSee;
  } else {
    viceBossV11.lastCanSee = false;
  }

  if (canSee) {
    viceBossV11.lastKnownPos.copy(player.pos);
    viceBossV11.lastKnownValid = true;
    viceBossV11.lostSightTimer = 0;
    if (viceBossV11.state !== 'CHASE') { viceBossV11.state = 'CHASE'; viceBossV11.searchTimer = 0; }
  } else if (viceBossV11.state === 'CHASE') {
    viceBossV11.lostSightTimer += dt;
    if (viceBossV11.lostSightTimer > 2.5) {
      viceBossV11.state = 'SEARCH'; viceBossV11.searchTimer = 3.5; viceBossV11.lostSightTimer = 0;
      viceBossV11.speedBoostActive = false;
    }
  }

  if (viceBossV11.state !== 'CHASE') {
    for (let i = _v9NoiseQueue.length - 1; i >= 0; i--) {
      const ev = _v9NoiseQueue[i];
      const dx = viceBossAI.pos.x - ev.x, dz = viceBossAI.pos.z - ev.z;
      const dy = Math.abs(viceBossAI.pos.y - ev.y);
      const nd = Math.sqrt(dx * dx + dz * dz);
      if (nd <= ev.radius && dy < 3.0) {
        viceBossV11.state = 'INVESTIGATE';
        viceBossV11.lastKnownPos.set(ev.x, viceBossAI.pos.y, ev.z);
        viceBossV11.lastKnownValid = true;
        viceBossV11.searchTimer = 0; viceBossV11.lostSightTimer = 0;
        break;
      }
    }
  }

  const baseSpeed = difficulty === 'hard' ? 6.5 : 5.0;
  const chaseSpeed = difficulty === 'hard' ? 8.6 : 7.2;
  let speed = baseSpeed;
  let target = null;
  let lookRotate = 0;

  if (viceBossV11.state === 'CHASE') {
    speed = chaseSpeed;
    target = canSee ? player.pos : viceBossV11.lastKnownPos;
  } else if (viceBossV11.state === 'INVESTIGATE') {
    if (viceBossAI.pos.distanceTo(viceBossV11.lastKnownPos) < 2.2) {
      viceBossV11.state = 'SEARCH'; viceBossV11.searchTimer = 3.5;
    } else { speed = baseSpeed * 1.15; target = viceBossV11.lastKnownPos; }
  } else if (viceBossV11.state === 'SEARCH') {
    if (viceBossAI.pos.distanceTo(viceBossV11.lastKnownPos) > 1.5) { speed = baseSpeed * 1.15; target = viceBossV11.lastKnownPos; }
    else {
      speed = 0; lookRotate = 1.5;
      viceBossV11.searchTimer -= dt;
      if (viceBossV11.searchTimer <= 0) { viceBossV11.state = 'PATROL'; viceBossV11.speedBoostActive = false; }
    }
  } else {
    if (viceBossAI.pos.distanceTo(viceBossAI.targetPoint) < 1.8) {
      viceBossAI.targetPoint.copy(viceBossAI.waypoints[Math.floor(Math.random() * viceBossAI.waypoints.length)]);
    }
    target = viceBossAI.targetPoint;
  }

  if (viceBossV11.pickupBoostTimer > 0) speed *= 1.65;
  else if (viceBossV11.speedBoostActive) speed *= 1.3;

  let moved = false;
  if (target && speed > 0.01) {
    _v9BossFwd.set(target.x - viceBossAI.pos.x, 0, target.z - viceBossAI.pos.z);
    const dLen = _v9BossFwd.length();
    if (dLen > 0.05) {
      _v9BossFwd.multiplyScalar(1 / dLen);
      moveEntityNoClip(viceBossAI.pos, _v9BossFwd.x * speed * dt, _v9BossFwd.z * speed * dt, 0.45);
      viceBossGroup.position.set(viceBossAI.pos.x, viceBossAI.pos.y, viceBossAI.pos.z);
      const tAngle = Math.atan2(_v9BossFwd.x, _v9BossFwd.z);
      viceBossGroup.rotation.y = _lerpAngle(viceBossGroup.rotation.y, tAngle, Math.min(1, 8 * dt));
      viceBossV11.walkCycle += dt * speed * 1.6;
      const swing = Math.sin(viceBossV11.walkCycle) * 0.55;
      if (viceBossGroup.userData.leftLeg) {
        viceBossGroup.userData.leftLeg.rotation.x = swing;
        viceBossGroup.userData.rightLeg.rotation.x = -swing;
        viceBossGroup.userData.leftArm.rotation.x = -swing * 0.8;
        viceBossGroup.userData.rightArm.rotation.x = swing * 0.8;
      }
      moved = true;
    }
  }
  if (lookRotate > 0) viceBossGroup.rotation.y += dt * lookRotate;

  // Thoát kẹt tường cho mọi trạng thái (kể cả PATROL)
  const mv = viceBossAI.pos.distanceToSquared(viceBossV11.prevPos);
  if (moved && mv < 0.0004) {
    viceBossV11.stuckTimer += dt;
    if (viceBossV11.stuckTimer > 1.0) {
      viceBossV11.stuckTimer = 0;
      viceBossV11.speedBoostActive = false;
      viceBossV11.state = 'PATROL';
      viceBossAI.targetPoint.copy(viceBossAI.waypoints[Math.floor(Math.random() * viceBossAI.waypoints.length)]);
    }
  } else viceBossV11.stuckTimer = 0;
  viceBossV11.prevPos.copy(viceBossAI.pos);

  viceBossV11.clapCooldown -= dt;
  if (distToPlayer < 24 && viceBossV11.clapCooldown <= 0) {
    const vol = Math.max(0.05, 1 - distToPlayer / 24);
    soundEngine.playClap(vol * 0.8);
    viceBossV11.clapCooldown = THREE.MathUtils.clamp(distToPlayer / 20, 0.3, 1.2);
  }
}

// ============================================================
// SECTION 23 — 7 HỒN MA (COOLDOWN VÔ HIỆU HÓA 20S + BUFF BOSS) & 5 BẢO VỆ TUẦN ĐÊM (CHỐNG XUYÊN TƯỜNG)
// ============================================================
function initSecurityGuards() {
  if (securityGuards.length > 0) return;
  const routes = [
    [new THREE.Vector3(-28, 0, 34), new THREE.Vector3(28, 0, 34),  new THREE.Vector3(28, 0, -10), new THREE.Vector3(-28, 0, -10)], // BV 1: Sân trường trung tâm
    [new THREE.Vector3(-40, 0, 32), new THREE.Vector3(-62, 0, 32), new THREE.Vector3(-62, 0, -12), new THREE.Vector3(-36, 0, -12)], // BV 2: Khu Tây
    [new THREE.Vector3(36, 0, 32),  new THREE.Vector3(58, 0, 32),  new THREE.Vector3(58, 0, -15), new THREE.Vector3(36, 0, -15)],  // BV 3: Khu Đông
    [new THREE.Vector3(-35, 0, 68), new THREE.Vector3(35, 0, 68),  new THREE.Vector3(35, 0, 112), new THREE.Vector3(-35, 0, 112)], // BV 4: Sân vận động & Cổng chính
    [new THREE.Vector3(-24, 0, -40), new THREE.Vector3(60, 0, -40), new THREE.Vector3(60, 0, -52), new THREE.Vector3(-24, 0, -52)] // BV 5: Phía sau Nhà Kho & Tháp Đồng Hồ
  ];

  routes.forEach((route, idx) => {
    const g = new THREE.Group();
    const shirtMat = new THREE.MeshLambertMaterial({ color: 0x1e3a8a });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.30), shirtMat); body.position.y = 1.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), skinMat); head.position.y = 1.94;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10), shirtMat); cap.position.y = 2.12;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.88, 0.20), pantsMat); legL.position.set(-0.15, 0.44, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.88, 0.20), pantsMat); legR.position.set(0.15, 0.44, 0);
    g.add(body, head, cap, legL, legR);
    g.position.copy(route[0]);
    markDynamic(g);
    scene.add(g);
    securityGuards.push({ group: g, legL, legR, route, ri: 1, alertCd: 0, walkCycle: idx, stuckTimer: 0, prevPos: route[0].clone() });
  });
}

function updateSecurityGuards(dt) {
  if (securityGuards.length === 0) initSecurityGuards();
  const eyeH = player.crouching ? 1.1 : player.eyeHeight;
  const playerFeetY = player.pos.y - eyeH;
  const visionRange = player.crouching ? 9 : 18;

  for (const b of securityGuards) {
    if (!b.group.visible) b.group.visible = true;
    if (b.alertCd > 0) b.alertCd -= dt;
    const target = b.route[b.ri];
    const dx = target.x - b.group.position.x;
    const dz = target.z - b.group.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 1.0) {
      b.ri = (b.ri + 1) % b.route.length;
      b.stuckTimer = 0;
    } else {
      const spd = 4.6;
      moveEntityNoClip(b.group.position, (dx / dist) * spd * dt, (dz / dist) * spd * dt, 0.4);
      const tAngle = Math.atan2(dx, dz);
      b.group.rotation.y = _lerpAngle(b.group.rotation.y, tAngle, Math.min(1, 8 * dt));
      b.walkCycle += dt * 8;
      const sw = Math.sin(b.walkCycle) * 0.5;
      b.legL.rotation.x = sw;
      b.legR.rotation.x = -sw;

      if (b.group.position.distanceToSquared(b.prevPos) < 0.0004) {
        b.stuckTimer += dt;
        if (b.stuckTimer > 1.2) { b.stuckTimer = 0; b.ri = (b.ri + 1) % b.route.length; }
      } else b.stuckTimer = 0;
      b.prevPos.copy(b.group.position);
    }

    const dPlayer = b.group.position.distanceTo(player.pos);
    const sameFloor = Math.abs(b.group.position.y - playerFeetY) < 2.4;
    if (sameFloor && dPlayer <= visionRange && _isInConeYaw(b.group, b.group.position, player.pos, 110, visionRange) && _v9HasLineOfSight(b.group.position, player.pos, eyeH)) {
      bossV9.lastKnownPos.copy(player.pos); bossV9.lastKnownValid = true; bossV9.lostSightTimer = 0;
      bossV9.state = 'CHASE'; bossV9.speedBoostActive = true; bossV9.pickupBoostTimer = Math.max(bossV9.pickupBoostTimer, 3.0);
      viceBossV11.lastKnownPos.copy(player.pos); viceBossV11.lastKnownValid = true; viceBossV11.lostSightTimer = 0;
      viceBossV11.state = 'CHASE'; viceBossV11.speedBoostActive = true; viceBossV11.pickupBoostTimer = Math.max(viceBossV11.pickupBoostTimer, 3.0);

      if (b.alertCd <= 0) {
        b.alertCd = 5.0;
        emitNoise(player.pos, 65, 'guard_whistle');
        _safeSound('playAlarm', 'playClap', 0.5);
        showToast('🚨 BẢO VỆ TUẦN ĐÊM PHÁT HIỆN! Đã báo vị trí & tăng tốc cho 2 Thầy!');
      }
    }
  }
}

function updateMinionGhosts(dt) {
  // Tự động rút gọn còn đúng 7 bóng ma lang thang
  while (minionGhosts.length > 7) {
    const extra = minionGhosts.pop();
    if (extra && extra.group) scene.remove(extra.group);
  }

  const eyeH = player.crouching ? 1.1 : player.eyeHeight;
  const playerFeetY = player.pos.y - eyeH;

  const VISION_FOV = 100;
  const VISION_RANGE_STAND = 18;
  const VISION_RANGE_CROUCH = 8.5;
  const visionRange = player.crouching ? VISION_RANGE_CROUCH : VISION_RANGE_STAND;
  const HEARING_MAX_RADIUS = 36;
  const HEARING_RATIO = 0.70;
  const ATTACH_RANGE = 1.8;
  const ATTACH_DURATION = 2.0;
  const DISABLE_DURATION = 20.0; // Vô hiệu hóa 20 giây sau khi bám

  for (const m of minionGhosts) {
    if (!m.group.visible) continue;

    if (m.disabledTimer > 0) {
      m.disabledTimer -= dt;
      if (m.cloakMat) {
        m.cloakMat.color.setHex(0x555555);
        m.cloakMat.opacity = 0.35;
      }
      m.group.rotation.y += dt * 0.4;
      m.group.position.y = m.pos.y + Math.sin(clock.elapsedTime * 1.2 + m.pos.x) * 0.06;
      if (m.disabledTimer <= 0) {
        m.state = 'PATROL';
        m.attachCooldown = 0;
        if (m.cloakMat) { m.cloakMat.color.setHex(0x0a0a1a); m.cloakMat.opacity = 0.88; }
        m.target.set(m.homePos.x + (Math.random() - 0.5) * 40, m.homePos.y, m.homePos.z + (Math.random() - 0.5) * 40);
      }
      continue;
    }

    if (m.attachCooldown > 0) m.attachCooldown = Math.max(0, m.attachCooldown - dt);

    if (m.attachedToPlayer) {
      m.attachTimer -= dt;
      m.pos.set(player.pos.x, player.pos.y + 1.2, player.pos.z);
      m.group.position.set(m.pos.x, m.pos.y + Math.sin(clock.elapsedTime * 10) * 0.1, m.pos.z);
      m.group.rotation.y += dt * 6;

      // Lộ vị trí + buff tốc độ cho cả 2 Boss
      bossV9.lastKnownPos.copy(player.pos); bossV9.lastKnownValid = true; bossV9.lostSightTimer = 0;
      bossV9.state = 'CHASE'; bossV9.speedBoostActive = true; bossV9.pickupBoostTimer = Math.max(bossV9.pickupBoostTimer, 2.5);
      viceBossV11.lastKnownPos.copy(player.pos); viceBossV11.lastKnownValid = true; viceBossV11.lostSightTimer = 0;
      viceBossV11.state = 'CHASE'; viceBossV11.speedBoostActive = true; viceBossV11.pickupBoostTimer = Math.max(viceBossV11.pickupBoostTimer, 2.5);

      if (Math.floor(m.attachTimer * 10) % 5 === 0) {
        emitNoise(player.pos, 60, 'ghost_attach');
        soundEngine.playClap(0.3);
      }

      if (m.attachTimer <= 0) {
        m.attachedToPlayer = false;
        m.attachCooldown = 4.0;
        m.disabledTimer = DISABLE_DURATION;
        m.pos.set(player.pos.x, player.pos.y - player.eyeHeight, player.pos.z);
        m.group.position.set(m.pos.x, m.pos.y + 1.0, m.pos.z);
        if (m.cloakMat) { m.cloakMat.color.setHex(0x555555); m.cloakMat.opacity = 0.35; }
        showToast('👻 Bóng ma cạn năng lượng — bị vô hiệu hóa 20s!');
      }
      continue;
    }

    const distToPlayerG = m.pos.distanceTo(player.pos);
    const sameFloor = Math.abs(m.pos.y - playerFeetY) < 2.4;

    let canSee = false;
    if (distToPlayerG < 45) {
      if (clock.elapsedTime - m.lastLoSAt > 0.12) {
        m.lastLoSAt = clock.elapsedTime;
        m.lastCanSee = sameFloor
          && _isInConeYaw(m.group, m.pos, player.pos, VISION_FOV, visionRange)
          && _v9HasLineOfSight(m.pos, player.pos, eyeH);
      }
      canSee = m.lastCanSee;
    } else {
      m.lastCanSee = false;
    }

    if (canSee) {
      m.state = 'CHASE';
      m.lostTimer = 0;
      m.investigateTimer = 0;
      m.lastKnownPos.copy(player.pos);
      m.lastKnownPos.y = m.pos.y;
      m.target.copy(m.lastKnownPos);

      if (distToPlayerG <= ATTACH_RANGE && m.attachCooldown <= 0) {
        m.attachedToPlayer = true;
        m.attachTimer = ATTACH_DURATION;
        emitNoise(player.pos, 70, 'ghost_attach_start');
        soundEngine.playHakiBurst();
        showToast('⚠️ BÓNG MA BÁM NGƯƠI! Cả 2 Boss đang tăng tốc lao tới!');
        continue;
      }

      m.howlCooldown -= dt;
      if (m.howlCooldown <= 0) {
        m.howlCooldown = 2.0;
        emitNoise(m.pos, 55, 'ghost_howl');
        soundEngine.playClap(0.35);
      }
    } else if (m.state === 'CHASE') {
      m.lostTimer += dt;
      if (m.lostTimer > 2.2) {
        m.state = 'PATROL'; m.lostTimer = 0; m.howlCooldown = 0;
        m.target.set(m.homePos.x + (Math.random() - 0.5) * 40, m.homePos.y, m.homePos.z + (Math.random() - 0.5) * 40);
      }
    }

    if (m.state === 'PATROL') {
      for (let i = _v9NoiseQueue.length - 1; i >= 0; i--) {
        const ev = _v9NoiseQueue[i];
        if (ev.label === 'ghost_howl' || ev.label === 'ghost_attach' || ev.label === 'ghost_attach_start') continue;
        const dx = m.pos.x - ev.x, dz = m.pos.z - ev.z;
        const dy = Math.abs(m.pos.y - ev.y);
        const nd = Math.sqrt(dx * dx + dz * dz);
        const hearR = Math.min(ev.radius * HEARING_RATIO, HEARING_MAX_RADIUS);
        if (nd <= hearR && dy < 3.0) {
          m.state = 'INVESTIGATE';
          m.lastKnownPos.set(ev.x, m.pos.y, ev.z);
          m.target.copy(m.lastKnownPos);
          m.investigateTimer = 0;
          break;
        }
      }
    }

    let speed = 7.6;
    if (m.state === 'CHASE') { speed = 11.8; m.target.copy(m.lastKnownPos); }
    else if (m.state === 'INVESTIGATE') {
      const d = m.pos.distanceTo(m.lastKnownPos);
      if (d < 1.5) {
        m.investigateTimer += dt;
        speed = 0;
        m.group.rotation.y += dt * 1.6;
        if (m.investigateTimer >= 2.5) {
          m.state = 'PATROL'; m.investigateTimer = 0;
          m.target.set(m.homePos.x + (Math.random() - 0.5) * 40, m.homePos.y, m.homePos.z + (Math.random() - 0.5) * 40);
        }
      } else { speed = 9.2; m.target.copy(m.lastKnownPos); }
    }

    if (speed > 0.01) {
      const dx = m.target.x - m.pos.x, dz = m.target.z - m.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1.5) {
        m.pos.x += (dx / dist) * speed * dt;
        m.pos.z += (dz / dist) * speed * dt;
        m.group.position.set(m.pos.x, m.pos.y + Math.sin(clock.elapsedTime * 2 + m.pos.x) * 0.15, m.pos.z);
        const tAngle = Math.atan2(dx, dz);
        m.group.rotation.y = _lerpAngle(m.group.rotation.y, tAngle, Math.min(1, 6 * dt));
      } else if (m.state === 'PATROL') {
        m.target.set(m.homePos.x + (Math.random() - 0.5) * 40, m.homePos.y, m.homePos.z + (Math.random() - 0.5) * 40);
      }
    } else {
      m.group.position.y = m.pos.y + Math.sin(clock.elapsedTime * 2 + m.pos.x) * 0.15;
    }
  }
}

// ============================================================
// SECTION 24 — STUN BATON
// ============================================================
function useStunBaton() {
  if (gameState !== 'SCENE5_PLAY') return;
  if (!player.hasBaton) return;
  if (player.batonCooldown > 0) {
    showToast(`Dùi cui đang sạc: còn ${player.batonCooldown.toFixed(1)}s`);
    return;
  }
  player.batonCooldown = 30;
  updateBatonUI();
  emitNoise(player.pos, 35, 'baton_swing');
  soundEngine.playGunshot();

  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  const flatCam = new THREE.Vector3(camDir.x, 0, camDir.z).normalize();
  let hitSomething = false;

  const toLvl = new THREE.Vector3().subVectors(bossAI.pos, player.pos);
  toLvl.y = 0;
  const distLvl = toLvl.length();
  if (distLvl <= 4.5 && distLvl > 0.01) {
    toLvl.normalize();
    if (flatCam.dot(toLvl) > 0.55 && Math.abs(bossAI.pos.y - (player.pos.y - player.eyeHeight)) < 2.4) {
      bossV9.stunTimer = 10;
      bossV9.state = 'SEARCH'; bossV9.searchTimer = 2.5; bossV9.speedBoostActive = false;
      bossV9.lastKnownPos.copy(player.pos); bossV9.lastKnownValid = true;
      hitSomething = true;
    }
  }
  const toVice = new THREE.Vector3().subVectors(viceBossAI.pos, player.pos);
  toVice.y = 0;
  const distVice = toVice.length();
  if (distVice <= 4.5 && distVice > 0.01) {
    toVice.normalize();
    if (flatCam.dot(toVice) > 0.55 && Math.abs(viceBossAI.pos.y - (player.pos.y - player.eyeHeight)) < 2.4) {
      viceBossV11.stunTimer = 10;
      viceBossV11.state = 'SEARCH'; viceBossV11.searchTimer = 2.5; viceBossV11.speedBoostActive = false;
      viceBossV11.lastKnownPos.copy(player.pos); viceBossV11.lastKnownValid = true;
      hitSomething = true;
    }
  }

  if (hitSomething) {
    soundEngine.playHakiBurst();
    showToast('⚡ TRÚNG ĐIỆN! Boss choáng 10 giây — Chạy mau!');
  } else {
    showToast('Đánh trượt! (Dùi cui vẫn vào hồi chiêu 30s)');
  }
}

// ============================================================
// SECTION 25 — HANDLE CAUGHT → SACRIFICE CUTSCENE
// ============================================================
function handlePlayerCaught() {
  if (gameState === 'SACRIFICE_CUTSCENE' || gameState === 'GAMEOVER' || gameState === 'ENDING') return;
  startSacrificeCutscene();
}

// ============================================================
// SECTION 26 — SACRIFICE CUTSCENE ("Allahu Akbar" + Tên lửa tứ phương + 3 Bom Hạt Nhân Siêu To)
// ============================================================
function buildNukeMesh() {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x365314 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 5.5, 14), bodyMat);
  g.add(body);
  const noseMat = new THREE.MeshLambertMaterial({ color: 0x1a2e05 });
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 14), noseMat);
  nose.position.y = -3.65;
  nose.rotation.x = Math.PI;
  g.add(nose);
  const finMat = new THREE.MeshLambertMaterial({ color: 0x18181b });
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.2, 1.4), finMat);
    const angle = (i / 4) * Math.PI * 2;
    fin.position.set(Math.cos(angle) * 1.1, 2.7, Math.sin(angle) * 1.1);
    fin.rotation.y = -angle;
    g.add(fin);
  }
  const warnYellow = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const warnRed = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.93, 0.93, 0.18, 14), i % 2 === 0 ? warnYellow : warnRed);
    ring.position.y = -1.8 + i * 1.4;
    g.add(ring);
  }
  const radiation = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
  radiation.position.set(0, 0, 0.91);
  g.add(radiation);
  const blink = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
  blink.position.y = -4.5;
  g.add(blink);
  g.userData.blinkMat = blink.material;
  g.rotation.x = Math.PI;
  return g;
}

function buildMushroomCloud() {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.88 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 7, 22, 16), stemMat);
  stem.position.y = 11;
  g.add(stem);
  const capMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.94 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(12, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.position.y = 23;
  cap.scale.set(1.15, 0.72, 1.15);
  g.add(cap);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.65 });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(14, 2.8, 8, 22), ringMat);
  ring1.position.y = 23;
  ring1.rotation.x = Math.PI / 2;
  g.add(ring1);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(19, 2.4, 8, 22), ringMat);
  ring2.position.y = 20;
  ring2.rotation.x = Math.PI / 2;
  g.add(ring2);
  const shock = new THREE.Mesh(
    new THREE.RingGeometry(4, 34, 28),
    new THREE.MeshBasicMaterial({ color: 0xff4500, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
  );
  shock.rotation.x = -Math.PI / 2;
  shock.position.y = 0.6;
  g.add(shock);
  const light = new THREE.PointLight(0xff8800, 3.5, 110);
  light.position.y = 18;
  g.add(light);
  return g;
}

function startSacrificeCutscene() {
  gameState = 'SACRIFICE_CUTSCENE';
  clearCutsceneProjectiles();
  Object.assign(sacrificeCutscene, {
    active: true, time: 0, shakeTime: 0, shakeIntensity: 0,
    nukeSpawned: false, explosionTriggered: false,
    mushroomSpawned: false, endShown: false,
    ritualStarted: false, missilesSpawned: false
  });
  sacrificeNukesSpawned = false;

  handGroup.visible = false;
  document.exitPointerLock();
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('interact-prompt').classList.add('hidden');
  const gUI = document.getElementById('ghost-countdown-ui');
  if (gUI) gUI.style.display = 'none';

  minionGhosts.forEach(m => { m.group.visible = false; });
  securityGuards.forEach(g => { g.group.visible = false; });

  const cx = player.pos.x;
  const cz = player.pos.z;

  bossAI.pos.set(cx - 3, 0, cz - 4);
  viceBossAI.pos.set(cx + 3, 0, cz - 4);
  bossGroup.position.copy(bossAI.pos);
  viceBossGroup.position.copy(viceBossAI.pos);
  bossGroup.lookAt(cx, 1, cz);
  viceBossGroup.lookAt(cx, 1, cz);
  if (bossGroup.userData.leftArm) {
    bossGroup.userData.leftArm.rotation.x = -2.8;
    bossGroup.userData.rightArm.rotation.x = -2.8;
    viceBossGroup.userData.leftArm.rotation.x = -2.8;
    viceBossGroup.userData.rightArm.rotation.x = -2.8;
  }

  const radius = 2.6;
  ['quy', 'tinh', 'nhien', 'thach', 'huan', 'vu'].forEach((id, i) => {
    const angle = (i / 6) * Math.PI * 2;
    npcs[id].visible = true;
    npcs[id].position.set(cx + Math.cos(angle) * radius, 0.5, cz + Math.sin(angle) * radius);
    npcs[id].rotation.y = -angle + Math.PI;
  });

  camera.up.set(0, 1, 0);
  camera.position.set(cx + 10, 8, cz + 10);
  camera.lookAt(cx, 2, cz);

  soundEngine.playDomainExpansion();
}

function updateSacrificeCutscene(dt) {
  if (!sacrificeCutscene.active) return;
  sacrificeCutscene.time += dt;
  const t = sacrificeCutscene.time;
  const cx = player.pos.x;
  const cz = player.pos.z;

  let shakeOffset = null;
  if (sacrificeCutscene.shakeTime > 0) {
    sacrificeCutscene.shakeTime -= dt;
    const s = sacrificeCutscene.shakeIntensity * Math.max(0, sacrificeCutscene.shakeTime / 0.8);
    shakeOffset = {
      x: (Math.random() - 0.5) * s * 2,
      y: (Math.random() - 0.5) * s * 2,
      z: (Math.random() - 0.5) * s * 2
    };
  }

  // Pha 1 (0 -> 3.0s): Nghi lễ hiến tế Cô VoThiThuHa + 6 học sinh & hô "Allahu Akbar"
  if (t < 3.0) {
    if (!sacrificeCutscene.ritualStarted && t > 0.2) {
      sacrificeCutscene.ritualStarted = true;
      soundEngine.playHakiBurst();
      sacrificeCutscene.shakeTime = 1.2;
      sacrificeCutscene.shakeIntensity = 0.5;
    }
    showCutsceneCaption('THẦY LVL & PHÓ HIỆU TRƯỞNG ĐĐQ', 'Hai Thầy hiến tế Cô VoThiThuHa cùng 6 học sinh và đồng thanh hô vang: "ALLAHU AKBAR!!!"');

    const angle = t * 0.85;
    camera.position.set(cx + Math.cos(angle) * 12, 6.5 + Math.sin(t * 2) * 0.5, cz + Math.sin(angle) * 12);
    camera.lookAt(cx, 2 + t * 0.65, cz);

    ['quy', 'tinh', 'nhien', 'thach', 'huan', 'vu'].forEach((id, i) => {
      if (npcs[id]) {
        npcs[id].position.y = 0.5 + Math.sin(t * 4 + i) * 0.25 + t * 0.8;
        npcs[id].rotation.y += dt * 1.5;
      }
    });

    if (bossGroup.userData.leftArm) {
      bossGroup.userData.leftArm.rotation.x = -2.8 - Math.sin(t * 8) * 0.1;
      bossGroup.userData.rightArm.rotation.x = -2.8 + Math.sin(t * 8) * 0.1;
      viceBossGroup.userData.leftArm.rotation.x = -2.8 - Math.cos(t * 8) * 0.1;
      viceBossGroup.userData.rightArm.rotation.x = -2.8 + Math.cos(t * 8) * 0.1;
    }

  // Pha 2 (3.0 -> 5.8s): 8 quả tên lửa (5-10 quả) từ tứ phương bay đến!
  } else if (t < 5.8) {
    if (!sacrificeCutscene.missilesSpawned) {
      sacrificeCutscene.missilesSpawned = true;
      soundEngine.playTankRoar();
      const colors = [0xdc2626, 0xfacc15, 0x2563eb, 0xf8fafc];
      const count = 8;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const dist = 150 + (i % 3) * 18;
        const startPos = new THREE.Vector3(cx + Math.cos(ang) * dist, 68 + (i % 4) * 12, cz + Math.sin(ang) * dist);
        const endPos = new THREE.Vector3(cx + (Math.random() - 0.5) * 30, 2, cz + (Math.random() - 0.5) * 30);
        const mesh = buildMissileMesh(colors[i % colors.length]);
        mesh.position.copy(startPos);
        mesh.lookAt(endPos);
        scene.add(mesh);
        sacrificeMissiles.push({ mesh, start: startPos, end: endPos, hit: false });
      }
    }

    const p = Math.min(1, (t - 3.0) / 2.5);
    showCutsceneCaption('🚀 BÃO TÊN LỬA TỨ PHƯƠNG!', '8 quả tên lửa xé gió từ bốn phương lao thẳng về phía ngôi trường!');
    sacrificeMissiles.forEach(m => {
      m.mesh.position.lerpVectors(m.start, m.end, p);
      m.mesh.lookAt(m.end);
      if (m.mesh.userData.flame) m.mesh.userData.flame.scale.setScalar(0.8 + Math.sin(t * 40) * 0.25);
      if (p >= 0.98 && !m.hit) {
        m.hit = true;
        m.mesh.visible = false;
        sacrificeCutscene.shakeTime = 0.7;
        sacrificeCutscene.shakeIntensity = 1.1;
        soundEngine.playHakiBurst();
      }
    });

    camera.position.set(cx + 38, 28, cz + 42);
    camera.lookAt(cx, 8, cz);

  // Pha 3 (5.8 -> 8.6s): 3 quả bom hạt nhân siêu to khổng lồ lao thẳng xuống trường!
  } else if (t < 8.6) {
    if (!sacrificeNukesSpawned) {
      sacrificeNukesSpawned = true;
      sacrificeCutscene.nukeSpawned = true;
      const offsets = [
        { dx: 0,   dz: 0,   y0: 120, sc: 2.8 },
        { dx: -14, dz: -12, y0: 132, sc: 2.5 },
        { dx: 14,  dz: 10,  y0: 140, sc: 2.5 }
      ];
      offsets.forEach(o => {
        const mesh = buildNukeMesh();
        mesh.scale.set(o.sc, o.sc, o.sc);
        mesh.position.set(cx + o.dx, o.y0, cz + o.dz);
        markDynamic(mesh);
        scene.add(mesh);
        sacrificeNukes.push({ mesh, y0: o.y0 });
      });
      soundEngine.playTankRoar();
    }

    const p = Math.min(1, (t - 5.8) / 2.75);
    const fall = p * p;
    let leadY = 120;
    sacrificeNukes.forEach((n, idx) => {
      n.mesh.position.y = Math.max(2, n.y0 - fall * (n.y0 - 2));
      n.mesh.rotation.y += dt * (2.4 + idx * 0.4);
      if (n.mesh.userData.blinkMat) {
        n.mesh.userData.blinkMat.color.setHex(Math.floor(t * 10 + idx) % 2 === 0 ? 0xff0000 : 0xffff00);
      }
      if (idx === 0) leadY = n.mesh.position.y;
    });

    showCutsceneCaption('☢️ 3 QUẢ BOM HẠT NHÂN SIÊU TO KHỔNG LỒ!', 'Ba đầu đạn hạt nhân khổng lồ lao thẳng xuống sân trường — không còn lối thoát!');
    camera.position.set(cx + 34, Math.max(14, leadY + 8), cz + 38);
    camera.lookAt(cx, leadY, cz);

  // Pha 4 (8.6 -> 12.2s): Vụ nổ siêu lớn xóa sổ toàn trường!
  } else if (t < 12.2) {
    if (!sacrificeCutscene.explosionTriggered) {
      sacrificeCutscene.explosionTriggered = true;
      sacrificeCutscene.shakeTime = 2.0;
      sacrificeCutscene.shakeIntensity = 2.8;
      _safeSound('playBoom', 'playTankRoar');
      soundEngine.playHakiBurst();
      soundEngine.playDomainExpansion();
      sacrificeNukes.forEach(n => scene.remove(n.mesh));
      sacrificeNukes = [];
    }
    const lt = t - 8.6;

    if (lt < 0.4) scene.background.setHex(0xffffff);
    else if (lt < 0.9) scene.background.setHex(0xffaa00);
    else if (lt < 1.6) scene.background.setHex(0x661100);
    else scene.background.setHex(0x220800);

    if (!sacrificeCutscene.mushroomSpawned) {
      sacrificeCutscene.mushroomSpawned = true;
      mushroomCloudMesh = buildMushroomCloud();
      mushroomCloudMesh.position.set(cx, 0, cz);
      mushroomCloudMesh.scale.set(0.1, 0.1, 0.1);
      scene.add(mushroomCloudMesh);
    }
    const growProgress = Math.min(1, lt / 2.0);
    const gs = 1.2 + growProgress * 5.0;
    mushroomCloudMesh.scale.set(gs, gs * 1.3, gs);

    showCutsceneCaption('☢️ VỤ NỔ HẠT NHÂN SIÊU LỚN!', 'Ba quả bom hạt nhân phát nổ cùng lúc tạo ra cột nấm khổng lồ xóa sổ hoàn toàn ngôi trường!');
    camera.position.set(cx + 75, 58, cz + 75);
    camera.lookAt(cx, 35, cz);

  } else {
    if (!sacrificeCutscene.endShown) {
      sacrificeCutscene.endShown = true;
      hideCutsceneCaption();
      document.getElementById('end-title').textContent = '☢️ BỊ HIẾN TẾ — 3 BOM HẠT NHÂN XÓA SỔ NGÔI TRƯỜNG!';
      document.getElementById('end-desc').textContent =
        'Cô VoThiThuHa cùng 6 học sinh đã bị Thầy LVL và Phó Hiệu Trưởng ĐĐQ hiến tế với tiếng hô "Allahu Akbar". 8 quả tên lửa cùng 3 quả bom hạt nhân siêu to khổng lồ đã xóa sổ toàn bộ ngôi trường...';
      document.getElementById('btn-retry').style.display = 'inline-block';
      document.getElementById('end-screen').classList.remove('hidden');
    }
  }

  if (shakeOffset) {
    camera.position.x += shakeOffset.x;
    camera.position.y += shakeOffset.y;
    camera.position.z += shakeOffset.z;
  }

  sacrificeNukes.forEach(n => n.mesh.updateMatrixWorld(true));
  if (mushroomCloudMesh) mushroomCloudMesh.updateMatrixWorld(true);
  bossGroup.updateMatrixWorld(true);
  viceBossGroup.updateMatrixWorld(true);
}

// ============================================================
// SECTION 27 — RETRY
// ============================================================
function retryGame() {
  document.getElementById('end-screen').classList.add('hidden');
  hideCutsceneCaption();
  endingCutscene.active = false;
  sacrificeCutscene.active = false;
  sacrificeCutscene.endShown = false;
  clearCutsceneProjectiles();
  scene.background = new THREE.Color(0x070c18);

  bossV9.state = 'PATROL'; bossV9.lostSightTimer = 0; bossV9.searchTimer = 0;
  bossV9.stunTimer = 0; bossV9.stuckTimer = 0; bossV9.lastKnownValid = false;
  bossV9.speedBoostActive = false; bossV9.pickupBoostTimer = 0;
  bossV9.lastLoSAt = 0; bossV9.lastCanSee = false;
  viceBossV11.state = 'PATROL'; viceBossV11.lostSightTimer = 0; viceBossV11.searchTimer = 0;
  viceBossV11.stunTimer = 0; viceBossV11.stuckTimer = 0; viceBossV11.lastKnownValid = false;
  viceBossV11.speedBoostActive = false; viceBossV11.pickupBoostTimer = 0;
  viceBossV11.lastLoSAt = 0; viceBossV11.lastCanSee = false;
  _v9NoiseQueue.length = 0;

  if (difficulty === 'hard') {
    Object.keys(player.inventory).forEach(k => player.inventory[k] = false);
    player.hasBaton = false; player.batonCooldown = 0; player.pcUnlocked = false;
    player.knowsPassword = false; player.knowsClockTowerCode = false; player.visitedMedbay = false;
    secretRooms.basement.unlocked = false;
    secretRooms.chemLab.unlocked = false;
    secretRooms.clockTower.unlocked = false;
    discoveredCodes.clockTower = false; discoveredCodes.basement = false; discoveredCodes.pc = false;

    addLockedDoorAABB('door_basement', 25, -35, 1, 0.2, 0, 2.8);
    addLockedDoorAABB('door_chemlab', -70, 35, 1.25, 0.2, 0, 3.2);
    addLockedDoorAABB('door_clocktower', 70, -56, 1.1, 0.2, 0, 3.2);

    interactables.forEach(it => { if (it.mesh) scene.remove(it.mesh); });
    interactables.length = 0;
    setupInteractables();

    const codeEl = document.getElementById('code-notes-content');
    if (codeEl) { codeEl.textContent = 'Chưa tìm thấy mật mã nào...'; codeEl.style.color = '#94a3b8'; }
    freezeStaticMatrices();
  }

  if (batonMesh) batonMesh.visible = player.hasBaton;
  bossGroup.position.set(0, 0, 14); bossGroup.rotation.set(0, 0, 0); bossGroup.updateMatrix();
  viceBossGroup.position.set(60, 0, 60); viceBossGroup.rotation.set(0, 0, 0); viceBossGroup.updateMatrix();
  tankGroup.position.set(0, 0, -45); tankGroup.rotation.set(0, 0, 0); tankGroup.updateMatrix();

  minionGhosts.forEach(m => {
    if (m.cloakMat) { m.cloakMat.color.setHex(0x0a0a1a); m.cloakMat.opacity = 0.88; }
    m.group.rotation.set(0, 0, 0);
  });
  securityGuards.forEach(g => { g.group.visible = true; g.alertCd = 0; g.stuckTimer = 0; });

  startScene5();
}

// ============================================================
// SECTION 28 — UI HELPERS
// ============================================================
function updateInventoryUI() {
  Object.keys(player.inventory).forEach(key => {
    const el = document.getElementById(`slot-${key}`);
    if (el) el.classList.toggle('collected', player.inventory[key]);
  });
  if (typeof updateObjective === 'function') updateObjective();
}

function showToast(msg) {
  const el = document.getElementById('toast-msg');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.add('hidden'), 3400);
}

function requestLock() {
  const canvas = document.getElementById('game-canvas');
  if (canvas && canvas.requestPointerLock) canvas.requestPointerLock();
}

// ============================================================
// SECTION 29 — ANIMATE LOOP
// ============================================================
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (gameState === 'SCENE2_PLAY' || gameState === 'SCENE5_PLAY') {
    updateGameplay(dt);
  } else if (gameState === 'ENDING') {
    updateEndingCutscene(dt);
  } else if (gameState === 'SACRIFICE_CUTSCENE') {
    updateSacrificeCutscene(dt);
  }

  renderer.render(scene, camera);
}

function startGame() {
  soundEngine.init();
  document.getElementById('main-menu').classList.add('hidden');
  initThreeJS();
  startScene1();
  animate();
}

function startDirectlyAtScene5() {
  soundEngine.init();
  document.getElementById('main-menu').classList.add('hidden');
  initThreeJS();
  startScene5();
  animate();
}

// ============================================================
// SECTION 30 — INPUT
// ============================================================
function setKeyInput(e, isDown) {
  const code = e.code;
  const k = (e.key || '').toLowerCase();
  if (code === 'KeyW' || code === 'ArrowUp' || k === 'w' || k === 'ư') inputState.forward = isDown;
  if (code === 'KeyS' || code === 'ArrowDown' || k === 's') inputState.backward = isDown;
  if (code === 'KeyA' || code === 'ArrowLeft' || k === 'a') inputState.left = isDown;
  if (code === 'KeyD' || code === 'ArrowRight' || k === 'd') inputState.right = isDown;
  if (code === 'ShiftLeft' || code === 'ShiftRight' || e.shiftKey) inputState.sprint = isDown;
  if (code === 'Space') inputState.jump = isDown;
  if (code === 'KeyE' || k === 'e') inputState.interact = isDown;
}

window.addEventListener('keydown', (e) => {
  setKeyInput(e, true);
  const k = (e.key || '').toLowerCase();
  if ((e.code === 'KeyC' || k === 'c') && !e.repeat) player.crouching = !player.crouching;
  if ((e.code === 'KeyF' || k === 'f') && !e.repeat && flashlight) {
    flashlightOn = !flashlightOn;
    flashlight.intensity = flashlightOn ? 2.2 : 0;
  }
  if (gameState === 'CUTSCENE') {
    if (e.code === 'Space') advanceDialogue();
    if (e.code === 'Escape') { dialogueQueue = []; advanceDialogue(); }
  }
  if (gameState === 'SCENE2_PLAY' && (e.code === 'KeyK' || k === 'k')) startScene3();
});

window.addEventListener('keyup', (e) => setKeyInput(e, false));

window.addEventListener('blur', () => {
  Object.keys(inputState).forEach(k => inputState[k] = false);
});

window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement === document.getElementById('game-canvas')) {
    player.yaw -= e.movementX * 0.0022;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY * 0.0022, -1.2, 1.2);
  }
});

window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousedown', (e) => {
  if (gameState === 'CUTSCENE') { advanceDialogue(); return; }
  if (gameState === 'ENDING' || gameState === 'SACRIFICE_CUTSCENE') return;
  if (gameState === 'SCENE2_PLAY' || gameState === 'SCENE5_PLAY') {
    if (!document.getElementById('computer-modal').classList.contains('hidden')) return;
    if (document.pointerLockElement !== document.getElementById('game-canvas')) requestLock();
    else if ((e.button === 0 || e.button === 2) && gameState === 'SCENE5_PLAY') useStunBaton();
  }
});

// ============================================================
// BOOT
// ============================================================
initMenuAvatars();