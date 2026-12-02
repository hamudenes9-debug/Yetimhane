/**
 * Yetimhane — oyun motoru.
 *
 * Çatıdan bağımsız vanilla TypeScript. Hem Next.js uygulaması hem de tek
 * dosyalık HTML sürümü aynı motoru kullanır; böylece iki kopya kod ayrışmaz.
 */
import * as THREE from "three";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";

export type ControlMode = "desktop" | "mobile";

export interface GameOptions {
  /** Oyunun kurulacağı kapsayıcı. */
  mount: HTMLElement;
  /** Hastane yatağı modeli (.usdz). Verilmezse basit yataklar kullanılır. */
  bedModelUrl?: string;
  /**
   * Test ortamları için renderer üretimi. Varsayılan: THREE.WebGLRenderer.
   * WebGL yoksa `null` döner ve motor açıklayıcı mesaj gösterir.
   */
  rendererFactory?: () => THREE.WebGLRenderer | null;
}

export interface GameHandle {
  dispose(): void;
}

const EYE_HEIGHT = 1.65;
const ROOM = { halfWidth: 2.6, minZ: -15.5, maxZ: 6, height: 3.2 };
const PLAYER_MARGIN = 0.45;
const WALK_SPEED = 2.3;
const RUN_SPEED = 4.2;
const INTERACT_DISTANCE = 2.4;
const KEY_HINT_DELAY = 18_000; // ms — anahtar bulunamazsa ipucu
const STYLE_ID = "yetimhane-styles";

/** Yatakların koridordaki yerleri. */
const BED_SLOTS = [1, -3, -7.5, -12];
/** Anahtarın saklandığı yer: sağ taraftaki ranzanın altı. */
const KEY_POSITION = new THREE.Vector3(1.55, 0.32, -7.6);
/** Çıkış kapısının yeri. */
const EXIT_Z = ROOM.minZ + 0.12;

interface UiRefs {
  host: HTMLDivElement;
  canvasHost: HTMLDivElement;
  menu: HTMLDivElement;
  startDesktop: HTMLButtonElement;
  startMobile: HTMLButtonElement;
  hud: HTMLDivElement;
  keyStatus: HTMLSpanElement;
  prompt: HTMLDivElement;
  hint: HTMLDivElement;
  pause: HTMLDivElement;
  win: HTMLDivElement;
  winRestart: HTMLButtonElement;
  touch: HTMLDivElement;
  stick: HTMLDivElement;
  stickKnob: HTMLDivElement;
  lookPad: HTMLDivElement;
  interactBtn: HTMLButtonElement;
}

export function createGame({ mount, bedModelUrl, rendererFactory }: GameOptions): GameHandle {
  injectStyles();

  const ui = buildUi(mount);

  // --- Sahne ---------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04050a);
  scene.fog = new THREE.FogExp2(0x04050a, 0.05);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 120);
  camera.position.set(0, EYE_HEIGHT, ROOM.maxZ - 1.2);

  const makeRenderer =
    rendererFactory ??
    (() => {
      try {
        return new THREE.WebGLRenderer({ antialias: true });
      } catch {
        return null;
      }
    });

  const renderer = makeRenderer();

  if (!renderer) {
    ui.menu.innerHTML =
      '<p class="yh-menu-error">Tarayıcın WebGL desteklemiyor.<br />Güncel bir tarayıcı dene.</p>';
    return { dispose: () => ui.host.remove() };
  }

  const gl = renderer;
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  ui.canvasHost.appendChild(gl.domElement);

  const resize = () => {
    const w = ui.canvasHost.clientWidth || window.innerWidth;
    const h = ui.canvasHost.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    gl.setSize(w, h);
  };
  resize();

  // --- Işıklar -------------------------------------------------------
  scene.add(new THREE.AmbientLight(0x223046, 0.6));
  scene.add(new THREE.HemisphereLight(0x3b4a68, 0x0a0c12, 0.55));

  const flickerLights: { light: THREE.PointLight; base: number; phase: number }[] = [];

  [4, -1, -6, -11, -15].forEach((z, index) => {
    const lamp = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 0.7),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    );
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, ROOM.height - 0.06, z);
    scene.add(lamp);

    const light = new THREE.PointLight(0xffc98a, 9, 12, 2);
    light.position.set(0, ROOM.height - 0.35, z);
    scene.add(light);

    if (index === 2 || index === 4) {
      flickerLights.push({ light, base: light.intensity, phase: index * 1.7 });
    }
  });

  // --- Koridor -------------------------------------------------------
  const length = ROOM.maxZ - ROOM.minZ;
  const centerZ = (ROOM.maxZ + ROOM.minZ) / 2;
  const width = ROOM.halfWidth * 2;

  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x3c4150, roughness: 0.92 });
  const metalMaterial = new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.7 });

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.96 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, centerZ);
  scene.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, ROOM.height, centerZ);
  scene.add(ceiling);

  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, ROOM.height, length), wallMaterial);
    wall.position.set(side * ROOM.halfWidth, ROOM.height / 2, centerZ);
    scene.add(wall);
  }

  for (const z of [ROOM.maxZ, ROOM.minZ]) {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(width, ROOM.height, 0.2), wallMaterial);
    cap.position.set(0, ROOM.height / 2, z);
    scene.add(cap);
  }

  for (const z of [2.5, -2, -6.5, -11]) {
    for (const side of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 1), metalMaterial);
      door.position.set(side * (ROOM.halfWidth - 0.11), 1.075, z);
      scene.add(door);
    }
  }

  // --- Yataklar ------------------------------------------------------
  const bedGroup = new THREE.Group();
  scene.add(bedGroup);

  /** Model yüklenene kadar (veya yüklenemezse) basit yataklar. */
  const addPlaceholderBeds = () => {
    const wood = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.85 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x8fa4c4, roughness: 1 });

    for (const z of BED_SLOTS) {
      for (const side of [-1, 1]) {
        const bed = new THREE.Group();

        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 1.95), wood);
        frame.position.y = 0.32;
        bed.add(frame);

        const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 1.85), cloth);
        mattress.position.y = 0.54;
        bed.add(mattress);

        bed.position.set(side * (ROOM.halfWidth - 0.75), 0, z);
        bedGroup.add(bed);
      }
    }
  };

  addPlaceholderBeds();

  /**
   * USDZ modelini yükler, ölçekleyip yere oturtur ve tüm ranza yerlerine klonlar.
   * Yüklenemezse basit yataklar sahnede kalır (oyun çökmez).
   */
  if (bedModelUrl) {
    const loader = new USDLoader();
    loader.load(
      bedModelUrl,
      (model) => {
        const prepared = new THREE.Group();
        const measure = new THREE.Box3().setFromObject(model);
        const size = measure.getSize(new THREE.Vector3());
        const longest = Math.max(size.x, size.y, size.z) || 1;

        // Yatağın uzun kenarı ~2.1 m olsun.
        const scale = 2.1 / longest;
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        // Merkezi x/z'de sıfıra, tabanı y=0'a getir.
        model.position.set(-center.x, -box.min.y, -center.z);
        prepared.add(model);

        bedGroup.clear();
        for (const z of BED_SLOTS) {
          for (const side of [-1, 1]) {
            const bed = prepared.clone(true);
            bed.position.set(side * (ROOM.halfWidth - 1.0), 0, z);
            bed.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
            bed.traverse((child) => {
              if (child instanceof THREE.Mesh) child.castShadow = false;
            });
            bedGroup.add(bed);
          }
        }
      },
      undefined,
      () => {
        // Sessizce yedek yataklarla devam.
      },
    );
  }

  // --- Anahtar -------------------------------------------------------
  const keyGroup = new THREE.Group();
  const keyMaterial = new THREE.MeshStandardMaterial({
    color: 0xffcf4d,
    emissive: 0xffa000,
    emissiveIntensity: 0.9,
    metalness: 0.8,
    roughness: 0.3,
  });

  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 12, 24), keyMaterial);
  keyGroup.add(keyRing);

  const keyShaft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), keyMaterial);
  keyShaft.position.y = -0.16;
  keyGroup.add(keyShaft);

  const keyTooth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.03), keyMaterial);
  keyTooth.position.set(0.045, -0.24, 0);
  keyGroup.add(keyTooth);

  keyGroup.position.copy(KEY_POSITION);
  scene.add(keyGroup);

  const keyLight = new THREE.PointLight(0xffb52e, 2.4, 3.2, 2);
  keyLight.position.copy(KEY_POSITION).add(new THREE.Vector3(0, 0.25, 0));
  scene.add(keyLight);

  // --- Çıkış kapısı --------------------------------------------------
  const exitPivot = new THREE.Group();
  exitPivot.position.set(-0.62, 0, EXIT_Z);
  scene.add(exitPivot);

  const exitDoor = new THREE.Mesh(
    new THREE.BoxGeometry(1.25, 2.25, 0.12),
    new THREE.MeshStandardMaterial({
      color: 0x2a0d0d,
      emissive: 0x8c1c1c,
      emissiveIntensity: 0.45,
      roughness: 0.6,
    }),
  );
  exitDoor.position.set(0.62, 1.125, 0);
  exitPivot.add(exitDoor);

  const exitLight = new THREE.PointLight(0xff3b3b, 4, 7, 2);
  exitLight.position.set(0, 1.9, EXIT_Z + 0.8);
  scene.add(exitLight);

  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.75, 0.24),
    new THREE.MeshBasicMaterial({ color: 0x35ff9e }),
  );
  exitSign.position.set(0, 2.6, EXIT_Z + 0.07);
  scene.add(exitSign);

  // --- Durum ---------------------------------------------------------
  let mode: ControlMode | null = null;
  let hasKey = false;
  let doorOpen = false;
  let running = false;
  let won = false;
  let yaw = 0;
  let pitch = 0;
  let walkTime = 0;
  let keyAcquiredAt: number | null = null;
  /** Anahtar uzun süre bulunamazsa gösterilen ipucu. */
  let ambientHint: string | null = null;
  let frame = 0;
  let lastPrompt: string | null = null;

  const keys = new Set<string>();
  const moveInput = new THREE.Vector2(); // x: sağ/sol, y: ileri/geri
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const movement = new THREE.Vector3();
  const timer = new THREE.Timer();

  // --- UI yardımcıları -----------------------------------------------
  const setPrompt = (text: string | null) => {
    if (text === lastPrompt) return;
    lastPrompt = text;
    ui.prompt.textContent = text ?? "";
    ui.prompt.hidden = text === null;
    ui.interactBtn.hidden = text === null || mode !== "mobile";
  };

  let lastHint: string | null = null;
  const setHint = (text: string | null) => {
    if (text === lastHint) return;
    lastHint = text;
    ui.hint.textContent = text ?? "";
    ui.hint.hidden = text === null;
  };

  const updateKeyHud = () => {
    ui.keyStatus.textContent = hasKey ? "🔑 Anahtar sende" : "🔑 Anahtar yok";
    ui.keyStatus.classList.toggle("yh-has-key", hasKey);
  };

  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement && ui.host.requestFullscreen) {
        await ui.host.requestFullscreen();
      }
    } catch {
      /* tarayıcı izin vermediyse sorun değil */
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      await orientation?.lock?.("landscape");
    } catch {
      /* masaüstünde/izin yoksa yok say */
    }
  };

  const start = (chosen: ControlMode) => {
    mode = chosen;
    running = true;
    ui.menu.classList.add("yh-hidden");
    ui.hud.classList.remove("yh-hidden");
    ui.touch.classList.toggle("yh-hidden", chosen !== "mobile");
    document.body.classList.add("yh-playing");

    if (chosen === "mobile") {
      ui.pause.classList.add("yh-hidden");
    } else {
      gl.domElement.requestPointerLock?.();
    }

    void enterFullscreen();
    setTimeout(() => {
      if (!hasKey && !won) ambientHint = "Anahtar ranzalardan birinin altında olabilir.";
    }, KEY_HINT_DELAY);
  };

  const restart = () => {
    // Konumu ve durumu sıfırla.
    camera.position.set(0, EYE_HEIGHT, ROOM.maxZ - 1.2);
    yaw = 0;
    pitch = 0;
    hasKey = false;
    doorOpen = false;
    won = false;
    keyAcquiredAt = null;
    ambientHint = null;
    keyGroup.visible = true;
    keyLight.visible = true;
    exitDoor.material.emissiveIntensity = 0.45;
    exitPivot.rotation.y = 0;
    ui.win.classList.add("yh-hidden");
    ui.hud.classList.remove("yh-hidden");
    setPrompt(null);
    setHint(null);
    updateKeyHud();
    running = true;
    mode = "desktop";
    ui.touch.classList.add("yh-hidden");
    gl.domElement.requestPointerLock?.();
    void enterFullscreen();
  };

  // --- Etkileşim -----------------------------------------------------
  const interact = () => {
    if (!running || won) return;

    const keyDistance = camera.position.distanceTo(KEY_POSITION);
    if (!hasKey && keyDistance < INTERACT_DISTANCE) {
      hasKey = true;
      keyAcquiredAt = performance.now();
      ambientHint = null;
      keyGroup.visible = false;
      keyLight.visible = false;
      updateKeyHud();
      setPrompt(null);
      setHint("Anahtarı aldın. Koridorun sonundaki kapıya git.");
      exitDoor.material.emissiveIntensity = 1.1;
      return;
    }

    const doorDistance = Math.hypot(camera.position.x, camera.position.z - EXIT_Z);
    if (doorDistance < INTERACT_DISTANCE) {
      if (!hasKey) {
        setHint("Kapı kilitli. Önce anahtarı bulman gerek.");
        return;
      }
      if (!doorOpen) {
        doorOpen = true;
        won = true;
        running = false;
        exitDoor.material.emissiveIntensity = 2.4;
        setPrompt(null);
        setHint(null);
        if (document.pointerLockElement) document.exitPointerLock();
        setTimeout(() => {
          ui.win.classList.remove("yh-hidden");
          ui.hud.classList.add("yh-hidden");
          ui.touch.classList.add("yh-hidden");
        }, 600);
      }
    }
  };

  // --- Girdi: masaüstü -----------------------------------------------
  const onKeyDown = (event: KeyboardEvent) => {
    if (!running) return;
    keys.add(event.code);
    if (event.code === "KeyE") interact();
  };

  const onKeyUp = (event: KeyboardEvent) => {
    keys.delete(event.code);
  };

  const onMouseMove = (event: MouseEvent) => {
    if (mode !== "desktop" || !running) return;
    if (document.pointerLockElement !== gl.domElement) return;
    yaw -= event.movementX * 0.0022;
    pitch -= event.movementY * 0.0022;
    clampPitch();
  };

  const clampPitch = () => {
    const limit = Math.PI / 2 - 0.05;
    pitch = Math.max(-limit, Math.min(limit, pitch));
  };

  const onPointerLockChange = () => {
    if (mode !== "desktop" || won) return;
    const locked = document.pointerLockElement === gl.domElement;
    ui.pause.classList.toggle("yh-hidden", locked || !running);
    if (!locked) keys.clear();
  };

  const onCanvasClick = () => {
    if (mode === "desktop" && running && !document.pointerLockElement) {
      gl.domElement.requestPointerLock?.();
    }
  };

  // --- Girdi: mobil ---------------------------------------------------
  const stickState = { active: false, id: -1, startX: 0, startY: 0 };
  const lookState = { active: false, id: -1, lastX: 0, lastY: 0 };

  const onStickStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    stickState.active = true;
    stickState.id = touch.identifier;
    stickState.startX = touch.clientX;
    stickState.startY = touch.clientY;
    ui.stickKnob.style.transform = "translate(-50%, -50%)";
    event.preventDefault();
  };

  const onStickMove = (event: TouchEvent) => {
    if (!stickState.active) return;
    for (const touch of Array.from(event.changedTouches)) {
      if (touch.identifier !== stickState.id) continue;
      const dx = touch.clientX - stickState.startX;
      const dy = touch.clientY - stickState.startY;
      const max = 48;
      const dist = Math.min(Math.hypot(dx, dy), max);
      const angle = Math.atan2(dy, dx);
      ui.stickKnob.style.transform = `translate(calc(-50% + ${Math.cos(angle) * dist}px), calc(-50% + ${Math.sin(angle) * dist}px))`;
      moveInput.set(Math.cos(angle) * (dist / max), Math.sin(angle) * (dist / max));
    }
    event.preventDefault();
  };

  const onStickEnd = (event: TouchEvent) => {
    for (const touch of Array.from(event.changedTouches)) {
      if (touch.identifier !== stickState.id) continue;
      stickState.active = false;
      stickState.id = -1;
      moveInput.set(0, 0);
      ui.stickKnob.style.transform = "translate(-50%, -50%)";
    }
  };

  const onLookStart = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    if (!touch) return;
    lookState.active = true;
    lookState.id = touch.identifier;
    lookState.lastX = touch.clientX;
    lookState.lastY = touch.clientY;
    event.preventDefault();
  };

  const onLookMove = (event: TouchEvent) => {
    if (!lookState.active) return;
    for (const touch of Array.from(event.changedTouches)) {
      if (touch.identifier !== lookState.id) continue;
      yaw -= (touch.clientX - lookState.lastX) * 0.005;
      pitch -= (touch.clientY - lookState.lastY) * 0.005;
      lookState.lastX = touch.clientX;
      lookState.lastY = touch.clientY;
      clampPitch();
    }
    event.preventDefault();
  };

  const onLookEnd = (event: TouchEvent) => {
    for (const touch of Array.from(event.changedTouches)) {
      if (touch.identifier !== lookState.id) continue;
      lookState.active = false;
      lookState.id = -1;
    }
  };

  const onTouchMovePrevent = (event: TouchEvent) => {
    if (event.cancelable) event.preventDefault();
  };

  // --- Olay bağlama ---------------------------------------------------
  ui.startDesktop.addEventListener("click", () => start("desktop"));
  ui.startMobile.addEventListener("click", () => start("mobile"));
  ui.winRestart.addEventListener("click", restart);
  ui.interactBtn.addEventListener("click", interact);
  ui.pause.addEventListener("click", () => gl.domElement.requestPointerLock?.());
  gl.domElement.addEventListener("click", onCanvasClick);

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("mousemove", onMouseMove);
  document.addEventListener("pointerlockchange", onPointerLockChange);

  ui.stick.addEventListener("touchstart", onStickStart, { passive: false });
  ui.stick.addEventListener("touchmove", onStickMove, { passive: false });
  ui.stick.addEventListener("touchend", onStickEnd);
  ui.stick.addEventListener("touchcancel", onStickEnd);
  ui.lookPad.addEventListener("touchstart", onLookStart, { passive: false });
  ui.lookPad.addEventListener("touchmove", onLookMove, { passive: false });
  ui.lookPad.addEventListener("touchend", onLookEnd);
  ui.lookPad.addEventListener("touchcancel", onLookEnd);
  ui.touch.addEventListener("touchmove", onTouchMovePrevent, { passive: false });

  window.addEventListener("resize", resize);
  window.addEventListener("blur", () => keys.clear());

  // --- Döngü ---------------------------------------------------------
  const animate = () => {
    frame = requestAnimationFrame(animate);
    timer.update();

    const delta = Math.min(timer.getDelta(), 0.1);
    const elapsed = timer.getElapsed();

    for (const { light, base, phase } of flickerLights) {
      const noise = Math.sin(elapsed * 17 + phase) * 0.12 + Math.sin(elapsed * 3.1 + phase) * 0.08;
      light.intensity = Math.max(0, base * (0.78 + noise));
    }

    if (keyGroup.visible) {
      keyGroup.rotation.y += delta * 1.6;
      keyGroup.position.y = KEY_POSITION.y + Math.sin(elapsed * 2.2) * 0.04;
    }

    if (running) {
      let inputX = moveInput.x;
      let inputY = moveInput.y;

      if (mode === "desktop") {
        inputX = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
        inputY = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
      }

      const moving = Math.abs(inputX) > 0.01 || Math.abs(inputY) > 0.01;

      if (moving) {
        forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));

        movement.set(0, 0, 0);
        movement.addScaledVector(forward, -inputY);
        movement.addScaledVector(right, inputX);

        if (movement.lengthSq() > 0) {
          movement.normalize();
          const running_ = keys.has("ShiftLeft") || keys.has("ShiftRight");
          const speed = running_ ? RUN_SPEED : WALK_SPEED;
          camera.position.addScaledVector(movement, speed * delta);
          walkTime += delta * speed;
        }
      }

      camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        -(ROOM.halfWidth - PLAYER_MARGIN),
        ROOM.halfWidth - PLAYER_MARGIN,
      );
      camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        ROOM.minZ + PLAYER_MARGIN,
        ROOM.maxZ - PLAYER_MARGIN,
      );
      camera.position.y = EYE_HEIGHT + (moving ? Math.sin(walkTime * 4.5) * 0.035 : 0);
      camera.rotation.set(pitch, yaw, 0, "YXZ");

      // Yakındaki etkileşim hedefi.
      const keyDistance = camera.position.distanceTo(KEY_POSITION);
      const doorDistance = Math.hypot(camera.position.x, camera.position.z - EXIT_Z);

      if (!hasKey && keyDistance < INTERACT_DISTANCE) {
        setPrompt(mode === "mobile" ? "Anahtarı al" : "E — Anahtarı al");
      } else if (hasKey && doorDistance < INTERACT_DISTANCE) {
        setPrompt(mode === "mobile" ? "Kapıyı aç" : "E — Kapıyı aç");
      } else {
        setPrompt(null);
      }

      const nearDoor = doorDistance < INTERACT_DISTANCE;
      const recentlyPickedKey =
        hasKey && keyAcquiredAt !== null && performance.now() - keyAcquiredAt < 6000;

      if (!hasKey && nearDoor) {
        setHint("Kapı kilitli. Anahtarı bulman gerek.");
      } else if (recentlyPickedKey) {
        setHint("Anahtarı aldın. Koridordaki kapıya git.");
      } else {
        setHint(ambientHint);
      }
    }

    gl.render(scene, camera);
  };

  updateKeyHud();
  animate();

  // --- Temizlik -------------------------------------------------------
  const dispose = () => {
    cancelAnimationFrame(frame);

    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("pointerlockchange", onPointerLockChange);
    window.removeEventListener("resize", resize);

    if (document.pointerLockElement === gl.domElement) document.exitPointerLock();

    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          material.dispose();
        }
      }
    });

    gl.dispose();
    gl.domElement.remove();
    ui.host.remove();
  };

  return { dispose };
}

/* ------------------------------------------------------------------ */
/* DOM ve stiller                                                      */
/* ------------------------------------------------------------------ */

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;

  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
:root { color-scheme: dark; }
.yh-root { position: fixed; inset: 0; background: #04050a; color: #e8ecf5;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow: hidden;
  -webkit-user-select: none; user-select: none; }
.yh-canvas { position: absolute; inset: 0; }
.yh-canvas canvas { display: block; width: 100%; height: 100%; }
.yh-hidden { display: none !important; }

/* ---------- Menü ---------- */
.yh-menu { position: absolute; inset: 0; z-index: 30; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 2rem; padding: 2rem;
  background: radial-gradient(circle at 50% 40%, rgba(24, 30, 48, 0.92), rgba(4, 5, 10, 0.98)); }
.yh-menu-title { margin: 0; font-size: clamp(2.6rem, 9vw, 5rem); font-weight: 800;
  letter-spacing: 0.28em; text-indent: 0.28em; text-shadow: 0 0 40px rgba(255, 59, 59, 0.35); }
.yh-menu-sub { margin: -1rem 0 0; color: #98a3ba; font-size: clamp(0.85rem, 2.6vw, 1.05rem);
  letter-spacing: 0.16em; text-transform: uppercase; text-align: center; }
.yh-menu-question { margin: 0; color: #dbe2f0; font-size: clamp(1rem, 3vw, 1.25rem);
  letter-spacing: 0.05em; opacity: 0.85; }
.yh-menu-buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; width: min(680px, 100%); }
@media (max-width: 560px) { .yh-menu-buttons { grid-template-columns: 1fr; } }
.yh-menu-btn { display: flex; flex-direction: column; align-items: center; gap: 0.5rem;
  padding: 1.6rem 1rem; border-radius: 16px; border: 1px solid rgba(255,255,255,0.16);
  background: linear-gradient(160deg, rgba(58,68,92,0.55), rgba(20,24,34,0.85)); color: inherit;
  font: inherit; font-size: clamp(1rem, 2.6vw, 1.15rem); font-weight: 600; letter-spacing: 0.06em;
  cursor: pointer; transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease; }
.yh-menu-btn:hover, .yh-menu-btn:focus-visible { transform: translateY(-3px);
  border-color: rgba(255, 120, 120, 0.65); background: linear-gradient(160deg, rgba(88,48,58,0.6), rgba(24,18,22,0.9)); }
.yh-menu-btn span.yh-emoji { font-size: 2rem; line-height: 1; }
.yh-menu-note { margin: 0; color: #7f8aa3; font-size: 0.8rem; text-align: center; max-width: 32rem; }
.yh-menu-error { color: #ffb3b3; font-size: 1.1rem; text-align: center; line-height: 1.8; }

/* ---------- HUD ---------- */
.yh-hud { position: absolute; top: 1.1rem; left: 1.25rem; z-index: 20; pointer-events: none;
  text-shadow: 0 2px 12px rgba(0,0,0,0.9); }
.yh-hud-title { margin: 0; font-size: 1rem; font-weight: 700; letter-spacing: 0.34em; }
.yh-key-status { display: inline-block; margin-top: 0.35rem; padding: 0.2rem 0.6rem; border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.18); background: rgba(10,12,18,0.6); font-size: 0.78rem; color: #b9c3d8; }
.yh-key-status.yh-has-key { color: #ffe08a; border-color: rgba(255, 197, 56, 0.7);
  background: rgba(80, 60, 10, 0.55); }

.yh-prompt { position: absolute; left: 50%; bottom: 8.5rem; transform: translateX(-50%); z-index: 20;
  padding: 0.45rem 1rem; border-radius: 8px; background: rgba(8,10,16,0.82);
  border: 1px solid rgba(255,255,255,0.22); font-size: 0.95rem; pointer-events: none; white-space: nowrap; }
.yh-hint { position: absolute; left: 50%; bottom: 2.2rem; transform: translateX(-50%); z-index: 20;
  margin: 0; max-width: min(92vw, 34rem); text-align: center; padding: 0.55rem 1.1rem; border-radius: 8px;
  background: rgba(140, 28, 28, 0.4); border: 1px solid #ff3b3b; font-size: 0.95rem; pointer-events: none; }

.yh-pause { position: absolute; inset: 0; z-index: 25; display: flex; align-items: center; justify-content: center;
  background: rgba(4,5,10,0.7); color: #dbe2f0; font-size: 1.15rem; letter-spacing: 0.05em; cursor: pointer; }

.yh-win { position: absolute; inset: 0; z-index: 40; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 1.5rem; text-align: center; padding: 2rem;
  background: radial-gradient(circle at center, rgba(30, 60, 40, 0.9), rgba(4,5,10,0.98)); }
.yh-win h2 { margin: 0; font-size: clamp(2rem, 7vw, 3.5rem); letter-spacing: 0.2em; color: #7dffb0; }
.yh-win p { margin: 0; color: #b6c2d6; max-width: 30rem; }
.yh-win button { padding: 0.9rem 2rem; border-radius: 10px; border: 1px solid rgba(255,255,255,0.25);
  background: rgba(255,255,255,0.08); color: inherit; font: inherit; font-size: 1rem; cursor: pointer; }
.yh-win button:hover { background: rgba(255,255,255,0.16); }

/* ---------- Mobil kontroller ---------- */
.yh-touch { position: absolute; inset: 0; z-index: 15; touch-action: none; }
.yh-touch::after { content: "Bakmak için sağ tarafı sürükle"; position: absolute; right: 1rem; top: 1rem;
  color: rgba(255,255,255,0.45); font-size: 0.72rem; pointer-events: none; }
.yh-look { position: absolute; inset: 0; touch-action: none; }
.yh-stick { position: absolute; left: 1.5rem; bottom: 1.75rem; width: 120px; height: 120px; border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.22); background: rgba(12,16,24,0.45); touch-action: none; }
.yh-stick-knob { position: absolute; left: 50%; top: 50%; width: 54px; height: 54px; border-radius: 50%;
  background: rgba(255,255,255,0.28); border: 1px solid rgba(255,255,255,0.5);
  transform: translate(-50%, -50%); transition: transform 0.05s linear; }
.yh-interact { position: absolute; right: 1.75rem; bottom: 2rem; width: 96px; height: 96px; border-radius: 50%;
  border: 2px solid rgba(255, 197, 56, 0.75); background: rgba(90, 66, 12, 0.6); color: #ffe08a;
  font: inherit; font-size: 0.85rem; font-weight: 600; letter-spacing: 0.04em; touch-action: none; }
body.yh-playing { overflow: hidden; }
`;
  document.head.appendChild(style);
}

function buildUi(mount: HTMLElement): UiRefs {
  const host = document.createElement("div");
  host.className = "yh-root";
  host.innerHTML = `
    <div class="yh-canvas"></div>

    <div class="yh-menu">
      <h1 class="yh-menu-title">YETİMHANE</h1>
      <p class="yh-menu-sub">Buradan çıkmalısın.</p>
      <p class="yh-menu-question">Nasıl oynamak istersin?</p>
      <div class="yh-menu-buttons">
        <button class="yh-menu-btn" type="button" data-mode="desktop">
          <span class="yh-emoji" aria-hidden="true">🖥️</span>
          Bilgisayar
          <small style="font-weight:400;opacity:.65;letter-spacing:0">Klavye + fare</small>
        </button>
        <button class="yh-menu-btn" type="button" data-mode="mobile">
          <span class="yh-emoji" aria-hidden="true">📱</span>
          Mobil
          <small style="font-weight:400;opacity:.65;letter-spacing:0">Dokunmatik</small>
        </button>
      </div>
      <p class="yh-menu-note">
        Seçim yaptığında oyun tam ekran açılır. Anahtarı bul, koridorun sonundaki kapıyı aç.
      </p>
    </div>

    <div class="yh-hud yh-hidden">
      <p class="yh-hud-title">YETİMHANE</p>
      <span class="yh-key-status"></span>
    </div>

    <div class="yh-prompt" hidden></div>
    <p class="yh-hint" hidden></p>

    <div class="yh-pause yh-hidden">Devam etmek için tıkla</div>

    <div class="yh-win yh-hidden">
      <h2>KAÇTIN</h2>
      <p>Koridor arkanda kaldı. Dışarısı soğuk ama özgürsün.</p>
      <button type="button" class="yh-win-restart">Yeniden oyna</button>
    </div>

    <div class="yh-touch yh-hidden">
      <div class="yh-look"></div>
      <div class="yh-stick"><div class="yh-stick-knob"></div></div>
      <button class="yh-interact" type="button" hidden>Etkileşim</button>
    </div>
  `;

  mount.appendChild(host);

  const need = <T extends HTMLElement>(selector: string): T => {
    const element = host.querySelector<T>(selector);
    if (!element) throw new Error(`Yetimhane: ${selector} bulunamadı`);
    return element;
  };

  return {
    host,
    canvasHost: need(".yh-canvas"),
    menu: need(".yh-menu"),
    startDesktop: need('[data-mode="desktop"]'),
    startMobile: need('[data-mode="mobile"]'),
    hud: need(".yh-hud"),
    keyStatus: need(".yh-key-status"),
    prompt: need(".yh-prompt"),
    hint: need(".yh-hint"),
    pause: need(".yh-pause"),
    win: need(".yh-win"),
    winRestart: need(".yh-win-restart"),
    touch: need(".yh-touch"),
    stick: need(".yh-stick"),
    stickKnob: need(".yh-stick-knob"),
    lookPad: need(".yh-look"),
    interactBtn: need(".yh-interact"),
  };
}
