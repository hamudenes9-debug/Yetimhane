/**
 * Yetimhane — oyun motoru.
 *
 * Çatıdan bağımsız vanilla TypeScript. Hem Next.js uygulaması hem de tek
 * dosyalık HTML sürümü aynı motoru kullanır; böylece iki kopya kod ayrışmaz.
 *
 * 15 aşama, her aşamada farklı koridor / anahtar yeri / atmosfer.
 */
import * as THREE from "three";
import { USDLoader } from "three/examples/jsm/loaders/USDLoader.js";

import { TOTAL_LEVELS, makeLevel, type BedSlot } from "./levels";

export type ControlMode = "desktop" | "mobile";

export interface GameOptions {
  /** Oyunun kurulacağı kapsayıcı. */
  mount: HTMLElement;
  /** Hastane yatağı modeli (.usdz). Verilmezse prosedürel yatak kullanılır. */
  bedModelUrl?: string;
  /** Test ortamları için renderer üretimi. Varsayılan: THREE.WebGLRenderer. */
  rendererFactory?: () => THREE.WebGLRenderer | null;
}

export interface GameHandle {
  dispose(): void;
}

const EYE_HEIGHT = 1.65;
const PLAYER_MARGIN = 0.45;
const WALK_SPEED = 2.3;
const RUN_SPEED = 4.2;
const INTERACT_DISTANCE = 2.6;
const KEY_HINT_DELAY = 12_000;
const MODEL_TIMEOUT = 9_000;
const MAX_Z = 6;
const PROGRESS_KEY = "yetimhane:level";
const STYLE_ID = "yetimhane-styles";

type BedStatus = "bekliyor" | "yükleniyor" | "model" | "yedek" | "gecikme";

interface UiRefs {
  host: HTMLDivElement;
  canvasHost: HTMLDivElement;
  menu: HTMLDivElement;
  menuNote: HTMLParagraphElement;
  startDesktop: HTMLButtonElement;
  startMobile: HTMLButtonElement;
  hud: HTMLDivElement;
  levelLabel: HTMLSpanElement;
  keyStatus: HTMLSpanElement;
  prompt: HTMLDivElement;
  hint: HTMLDivElement;
  pause: HTMLDivElement;
  win: HTMLDivElement;
  winTitle: HTMLHeadingElement;
  winText: HTMLParagraphElement;
  winButton: HTMLButtonElement;
  touch: HTMLDivElement;
  stick: HTMLDivElement;
  stickKnob: HTMLDivElement;
  lookPad: HTMLDivElement;
  interactBtn: HTMLButtonElement;
  debug: HTMLDivElement;
}

interface Bounds {
  halfWidth: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export function createGame({ mount, bedModelUrl, rendererFactory }: GameOptions): GameHandle {
  injectStyles();

  const ui = buildUi(mount);

  // --- Sahne ---------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04050a);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 140);
  camera.position.set(0, EYE_HEIGHT, MAX_Z - 1.2);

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

  scene.add(new THREE.AmbientLight(0x223046, 0.65));
  scene.add(new THREE.HemisphereLight(0x3b4a68, 0x0a0c12, 0.6));

  // --- Durum ---------------------------------------------------------
  const state = {
    level: 1,
    config: makeLevel(1),
    bounds: { halfWidth: 2.4, minZ: -8, maxZ: MAX_Z, height: 3.1 } as Bounds,
    mode: null as ControlMode | null,
    running: false,
    won: false,
    hasKey: false,
    doorOpen: false,
    yaw: 0,
    pitch: 0,
    walkTime: 0,
    keyPosition: new THREE.Vector3(),
    exitZ: 0,
    keyAcquiredAt: null as number | null,
    ambientHint: null as string | null,
  };

  let levelGroup: THREE.Group | null = null;
  let bedContainer: THREE.Group | null = null;
  let keyGroup: THREE.Group | null = null;
  let keyLight: THREE.PointLight | null = null;
  let exitDoor: THREE.Mesh | null = null;
  let exitPivot: THREE.Group | null = null;
  let flickerLights: { light: THREE.PointLight; base: number; phase: number }[] = [];
  let bedTemplate: THREE.Group | null = null;
  let bedStatus: BedStatus = bedModelUrl ? "yükleniyor" : "yedek";
  let currentSlots: BedSlot[] = [];

  const timer = new THREE.Timer();
  const keys = new Set<string>();
  const moveInput = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const movement = new THREE.Vector3();
  let frame = 0;
  let lastPrompt: string | null = null;
  let lastHint: string | null = null;

  // --- Kalıcı ilerleme ------------------------------------------------
  const readProgress = (): number => {
    try {
      const raw = window.localStorage.getItem(PROGRESS_KEY);
      const parsed = raw ? Number.parseInt(raw, 10) : 1;
      return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 1), TOTAL_LEVELS) : 1;
    } catch {
      return 1;
    }
  };

  const writeProgress = (level: number) => {
    try {
      const saved = readProgress();
      window.localStorage.setItem(PROGRESS_KEY, String(Math.max(saved, level)));
    } catch {
      /* gizli mod / depolama kapalı — sorun değil */
    }
  };

  // --- Arayüz yardımcıları --------------------------------------------
  const setPrompt = (text: string | null) => {
    if (text === lastPrompt) return;
    lastPrompt = text;
    ui.prompt.textContent = text ?? "";
    ui.prompt.hidden = text === null;
    ui.interactBtn.hidden = text === null || state.mode !== "mobile";
  };

  const setHint = (text: string | null) => {
    if (text === lastHint) return;
    lastHint = text;
    ui.hint.textContent = text ?? "";
    ui.hint.hidden = text === null;
  };

  const updateKeyHud = () => {
    ui.keyStatus.textContent = state.hasKey ? "🔑 Anahtar sende" : "🔑 Anahtar yok";
    ui.keyStatus.classList.toggle("yh-has-key", state.hasKey);
  };

  const updateLevelHud = () => {
    ui.levelLabel.textContent = `AŞAMA ${state.level} / ${TOTAL_LEVELS}`;
    ui.menuNote.textContent = `Seçim yaptığında oyun tam ekran açılır. ${state.config.subtitle}`;
  };

  const updateDebug = () => {
    if (ui.debug.hidden) return;
    ui.debug.textContent = `aşama ${state.level} · yatak: ${bedStatus} · anahtar: ${state.hasKey ? "alındı" : "duruyor"}`;
  };

  // --- Seviye inşası ---------------------------------------------------
  const disposeObject = (object: THREE.Object3D) => {
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      // Modelden klonlanan yatakların geometri/materyalleri şablonla paylaşılır.
      if (child.userData.yhShared) return;
      child.geometry.dispose();
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) value.dispose();
        }
        material.dispose();
      }
    });
  };

  const disposeLevel = () => {
    if (levelGroup) {
      disposeObject(levelGroup);
      scene.remove(levelGroup);
    }
    levelGroup = null;
    bedContainer = null;
    keyGroup = null;
    keyLight = null;
    exitDoor = null;
    exitPivot = null;
    flickerLights = [];
  };

  /** Prosedürel hastane yatağı — model yüklenmese de her zaman görünür. */
  const addFallbackBeds = (container: THREE.Group, slots: BedSlot[]) => {
    const metal = new THREE.MeshStandardMaterial({
      color: 0x9aa4b4,
      metalness: 0.6,
      roughness: 0.45,
    });
    const sheet = new THREE.MeshStandardMaterial({ color: 0xeef2f8, roughness: 0.95 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xd9e2f0, roughness: 1 });

    for (const slot of slots) {
      const bed = new THREE.Group();

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 2.0), metal);
      frame.position.y = 0.52;
      bed.add(frame);

      for (const dx of [-0.4, 0.4]) {
        for (const dz of [-0.85, 0.85]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.08), metal);
          leg.position.set(dx, 0.26, dz);
          bed.add(leg);
        }
      }

      const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.16, 1.9), sheet);
      mattress.position.y = 0.66;
      bed.add(mattress);

      const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.42), pillowMat);
      pillow.position.set(0, 0.79, -0.62);
      bed.add(pillow);

      // Yan korkuluk
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 1.1), metal);
      rail.position.set(0.47, 0.82, 0.1);
      bed.add(rail);

      bed.position.set(slot.x, 0, slot.z);
      bed.rotation.y = slot.rotation;
      container.add(bed);
    }
  };

  const fillBeds = (container: THREE.Group, slots: BedSlot[]) => {
    // Önce temizle.
    for (const child of [...container.children]) {
      disposeObject(child);
      container.remove(child);
    }

    if (bedTemplate) {
      try {
        for (const slot of slots) {
          const bed = bedTemplate.clone(true);
          bed.traverse((child) => {
            child.userData.yhShared = true;
          });
          bed.position.set(slot.x, 0, slot.z);
          bed.rotation.y = slot.rotation;
          container.add(bed);
        }

        // Güvenlik kontrolü: klonlar gerçekten makul bir hacim kaplıyor mu?
        const box = new THREE.Box3().setFromObject(container);
        const size = box.getSize(new THREE.Vector3());
        const sane =
          Number.isFinite(size.x) &&
          Number.isFinite(size.y) &&
          size.x > 0.3 &&
          size.y > 0.2 &&
          size.z > 0.3;

        if (!sane) throw new Error("yatak modeli geçersiz hacim");
        bedStatus = "model";
        updateDebug();
        return;
      } catch {
        for (const child of [...container.children]) {
          disposeObject(child);
          container.remove(child);
        }
        bedStatus = "yedek";
      }
    }

    addFallbackBeds(container, slots);
    updateDebug();
  };

  const buildLevel = (index: number) => {
    disposeLevel();

    const config = makeLevel(index);
    const minZ = MAX_Z - config.length;

    state.level = index;
    state.config = config;
    state.bounds = {
      halfWidth: config.halfWidth,
      minZ,
      maxZ: MAX_Z,
      height: config.height,
    };
    state.exitZ = config.exitZ;
    state.keyPosition.set(config.key.x, config.key.y, config.key.z);
    state.hasKey = false;
    state.doorOpen = false;
    state.won = false;
    state.keyAcquiredAt = null;
    state.ambientHint = null;
    state.yaw = 0;
    state.pitch = 0;
    state.walkTime = 0;
    camera.position.set(0, EYE_HEIGHT, MAX_Z - 1.2);
    camera.rotation.set(0, 0, 0, "YXZ");

    scene.fog = new THREE.FogExp2(0x04050a, config.fogDensity);

    const group = new THREE.Group();
    scene.add(group);
    levelGroup = group;

    const { halfWidth, height } = config;
    const length = config.length;
    const centerZ = (MAX_Z + minZ) / 2;
    const width = halfWidth * 2;

    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x3c4150, roughness: 0.92 });
    const metalMaterial = new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.7 });

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, length),
      new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.96 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, centerZ);
    group.add(floor);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(width, length),
      new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 1 }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, height, centerZ);
    group.add(ceiling);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, height, length), wallMaterial);
      wall.position.set(side * halfWidth, height / 2, centerZ);
      group.add(wall);
    }

    for (const z of [MAX_Z, minZ]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.2), wallMaterial);
      cap.position.set(0, height / 2, z);
      group.add(cap);
    }

    for (const z of config.sideDoors) {
      for (const side of [-1, 1]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 1), metalMaterial);
        door.position.set(side * (halfWidth - 0.11), 1.075, z);
        group.add(door);
      }
    }

    // Lambalar
    config.lampPositions.forEach((z, lampIndex) => {
      const lamp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.7, 0.7),
        new THREE.MeshBasicMaterial({ color: config.lampColor }),
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, height - 0.06, z);
      group.add(lamp);

      const light = new THREE.PointLight(config.lampColor, 10, 13, 2);
      light.position.set(0, height - 0.35, z);
      group.add(light);

      if (config.flickerIndexes.includes(lampIndex)) {
        flickerLights.push({ light, base: light.intensity, phase: lampIndex * 1.7 });
      }
    });

    // Yataklar
    const beds = new THREE.Group();
    group.add(beds);
    bedContainer = beds;
    currentSlots = config.beds;
    fillBeds(beds, config.beds);

    // Anahtar
    const key = new THREE.Group();
    const keyMaterial = new THREE.MeshStandardMaterial({
      color: 0xffcf4d,
      emissive: 0xffa000,
      emissiveIntensity: 1.1,
      metalness: 0.8,
      roughness: 0.3,
    });

    key.add(new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.024, 12, 24), keyMaterial));
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), keyMaterial);
    shaft.position.y = -0.16;
    key.add(shaft);
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.03, 0.03), keyMaterial);
    tooth.position.set(0.045, -0.24, 0);
    key.add(tooth);

    key.position.copy(state.keyPosition);
    group.add(key);
    keyGroup = key;

    const glow = new THREE.PointLight(0xffb52e, 3, 4, 2);
    glow.position.copy(state.keyPosition).add(new THREE.Vector3(0, 0.25, 0));
    group.add(glow);
    keyLight = glow;

    // Çıkış kapısı
    const pivot = new THREE.Group();
    pivot.position.set(-0.62, 0, config.exitZ);
    group.add(pivot);
    exitPivot = pivot;

    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 2.25, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x2a0d0d,
        emissive: 0x8c1c1c,
        emissiveIntensity: 0.5,
        roughness: 0.6,
      }),
    );
    doorMesh.position.set(0.62, 1.125, 0);
    pivot.add(doorMesh);
    exitDoor = doorMesh;

    const exitLight = new THREE.PointLight(0xff3b3b, 4, 7, 2);
    exitLight.position.set(0, 1.9, config.exitZ + 0.8);
    group.add(exitLight);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x35ff9e }),
    );
    sign.position.set(0, 2.6, config.exitZ + 0.07);
    group.add(sign);

    updateLevelHud();
    updateKeyHud();
    updateDebug();
    setPrompt(null);
    setHint(null);
  };

  // --- Yatak modelini bir kez yükle ------------------------------------
  if (bedModelUrl) {
    const loader = new USDLoader();

    const onModel = (model: THREE.Object3D) => {
      try {
        const prepared = new THREE.Group();
        const measure = new THREE.Box3().setFromObject(model);
        const size = measure.getSize(new THREE.Vector3());
        const longest = Math.max(size.x, size.y, size.z) || 1;

        model.scale.setScalar(2.1 / longest);
        model.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.set(-center.x, -box.min.y, -center.z);

        // Görünürlük sağlamlaştırması: bazı USDZ materyalleri şeffaf/tek yüzlü
        // gelir ya da normalleri eksiktir; bunlar modeli görünmez kılabilir.
        model.traverse((child) => {
          if (!(child instanceof THREE.Mesh)) return;
          if (!child.geometry.getAttribute("normal")) child.geometry.computeVertexNormals();

          const materials = Array.isArray(child.material) ? child.material : [child.material];
          for (const material of materials) {
            material.side = THREE.DoubleSide;
            material.transparent = false;
            material.opacity = 1;
            material.depthWrite = true;
            material.needsUpdate = true;
          }
        });

        prepared.add(model);

        bedTemplate = prepared;
        if (bedContainer) fillBeds(bedContainer, currentSlots);
      } catch {
        bedStatus = "yedek";
        updateDebug();
      }
    };

    loader.load(bedModelUrl, onModel, undefined, () => {
      bedStatus = "yedek";
      updateDebug();
    });

    // Model çok gecikirse prosedürel yataklarla devam et.
    window.setTimeout(() => {
      if (!bedTemplate) {
        bedStatus = "gecikme";
        updateDebug();
      }
    }, MODEL_TIMEOUT);
  }

  // --- Aşamayı kur -----------------------------------------------------
  buildLevel(readProgress());

  // --- Tam ekran -------------------------------------------------------
  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement && ui.host.requestFullscreen) {
        await ui.host.requestFullscreen();
      }
    } catch {
      /* izin yok */
    }
    try {
      const orientation = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      await orientation?.lock?.("landscape");
    } catch {
      /* desteklenmiyor */
    }
  };

  // --- Oyun akışı ------------------------------------------------------
  const start = (chosen: ControlMode) => {
    state.mode = chosen;
    state.running = true;
    state.won = false;
    ui.menu.classList.add("yh-hidden");
    ui.hud.classList.remove("yh-hidden");
    ui.win.classList.add("yh-hidden");
    ui.touch.classList.toggle("yh-hidden", chosen !== "mobile");
    document.body.classList.add("yh-playing");

    if (chosen === "desktop") {
      ui.pause.classList.add("yh-hidden");
      gl.domElement.requestPointerLock?.();
    } else {
      ui.pause.classList.add("yh-hidden");
    }

    void enterFullscreen();
    window.setTimeout(() => {
      if (!state.hasKey && !state.won) {
        state.ambientHint = "Anahtar ranzalardan birinin yanında parlıyor.";
      }
    }, KEY_HINT_DELAY);
  };

  const goToLevel = (index: number) => {
    buildLevel(index);
    writeProgress(index);
    state.won = false;
    state.running = true;
    ui.win.classList.add("yh-hidden");
    ui.hud.classList.remove("yh-hidden");
    setHint(null);
    setPrompt(null);
    if (state.mode === "desktop") gl.domElement.requestPointerLock?.();
    else ui.touch.classList.remove("yh-hidden");
  };

  const completeLevel = () => {
    state.doorOpen = true;
    state.won = true;
    state.running = false;
    if (exitDoor) {
      const material = exitDoor.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 2.4;
    }
    if (exitPivot) {
      // Kapı içeri doğru açılır.
      exitPivot.rotation.y = -Math.PI / 2.1;
    }
    writeProgress(state.level + 1);
    if (document.pointerLockElement) document.exitPointerLock();

    const isLast = state.level >= TOTAL_LEVELS;
    ui.winTitle.textContent = isLast ? "KAÇTIN" : `AŞAMA ${state.level} BİTTİ`;
    ui.winText.textContent = isLast
      ? "15 aşamanın hepsini bitirdin. Koridorlar arkanda kaldı."
      : state.level + 1 <= TOTAL_LEVELS
        ? `Sıradaki aşama: ${state.level + 1} / ${TOTAL_LEVELS}`
        : "";
    ui.winButton.textContent = isLast ? "Baştan oyna" : "Sonraki aşama";

    window.setTimeout(() => {
      ui.win.classList.remove("yh-hidden");
      ui.hud.classList.add("yh-hidden");
      ui.touch.classList.add("yh-hidden");
      setPrompt(null);
      setHint(null);
    }, 550);
  };

  // --- Etkileşim -------------------------------------------------------
  const interact = () => {
    if (!state.running || state.won) return;

    const keyDistance = camera.position.distanceTo(state.keyPosition);
    if (!state.hasKey && keyDistance < INTERACT_DISTANCE) {
      state.hasKey = true;
      state.keyAcquiredAt = performance.now();
      state.ambientHint = null;
      if (keyGroup) keyGroup.visible = false;
      if (keyLight) keyLight.visible = false;
      if (exitDoor) {
        (exitDoor.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.4;
      }
      updateKeyHud();
      updateDebug();
      setPrompt(null);
      return;
    }

    const doorDistance = Math.hypot(camera.position.x, camera.position.z - state.exitZ);
    if (doorDistance < INTERACT_DISTANCE) {
      if (!state.hasKey) {
        setHint("Kapı kilitli. Anahtarı bulman gerek.");
        return;
      }
      if (!state.doorOpen) completeLevel();
    }
  };

  // --- Girdi: masaüstü -------------------------------------------------
  const clampPitch = () => {
    const limit = Math.PI / 2 - 0.05;
    state.pitch = Math.max(-limit, Math.min(limit, state.pitch));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!state.running) return;
    keys.add(event.code);
    if (event.code === "KeyE") interact();
  };

  const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);

  const onMouseMove = (event: MouseEvent) => {
    if (state.mode !== "desktop" || !state.running) return;
    if (document.pointerLockElement !== gl.domElement) return;
    state.yaw -= event.movementX * 0.0022;
    state.pitch -= event.movementY * 0.0022;
    clampPitch();
  };

  const onPointerLockChange = () => {
    if (state.mode !== "desktop" || state.won) return;
    const locked = document.pointerLockElement === gl.domElement;
    ui.pause.classList.toggle("yh-hidden", locked || !state.running);
    if (!locked) keys.clear();
  };

  const onCanvasClick = () => {
    if (state.mode === "desktop" && state.running && !document.pointerLockElement) {
      gl.domElement.requestPointerLock?.();
    }
  };

  // --- Girdi: mobil ----------------------------------------------------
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
      state.yaw -= (touch.clientX - lookState.lastX) * 0.005;
      state.pitch -= (touch.clientY - lookState.lastY) * 0.005;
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

  // --- Bağlama ---------------------------------------------------------
  ui.startDesktop.addEventListener("click", () => start("desktop"));
  ui.startMobile.addEventListener("click", () => start("mobile"));
  ui.interactBtn.addEventListener("click", interact);
  ui.pause.addEventListener("click", () => gl.domElement.requestPointerLock?.());
  gl.domElement.addEventListener("click", onCanvasClick);

  ui.winButton.addEventListener("click", () => {
    if (state.level >= TOTAL_LEVELS) {
      goToLevel(1);
    } else {
      goToLevel(state.level + 1);
    }
  });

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

  // --- Döngü -----------------------------------------------------------
  const animate = () => {
    frame = requestAnimationFrame(animate);
    timer.update();

    const delta = Math.min(timer.getDelta(), 0.1);
    const elapsed = timer.getElapsed();

    for (const { light, base, phase } of flickerLights) {
      const noise = Math.sin(elapsed * 17 + phase) * 0.12 + Math.sin(elapsed * 3.1 + phase) * 0.08;
      light.intensity = Math.max(0, base * (0.78 + noise));
    }

    if (keyGroup && keyGroup.visible) {
      keyGroup.rotation.y += delta * 1.6;
      keyGroup.position.y = state.keyPosition.y + Math.sin(elapsed * 2.2) * 0.05;
    }

    const { bounds } = state;

    if (state.running) {
      let inputX = moveInput.x;
      let inputY = moveInput.y;

      if (state.mode === "desktop") {
        inputX = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
        inputY = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
      }

      const moving = Math.abs(inputX) > 0.01 || Math.abs(inputY) > 0.01;

      if (moving) {
        forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
        right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

        movement.set(0, 0, 0);
        movement.addScaledVector(forward, -inputY);
        movement.addScaledVector(right, inputX);

        if (movement.lengthSq() > 0) {
          movement.normalize();
          const sprinting = keys.has("ShiftLeft") || keys.has("ShiftRight");
          const speed = sprinting ? RUN_SPEED : WALK_SPEED;
          camera.position.addScaledVector(movement, speed * delta);
          state.walkTime += delta * speed;
        }
      }

      camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        -(bounds.halfWidth - PLAYER_MARGIN),
        bounds.halfWidth - PLAYER_MARGIN,
      );
      camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        bounds.minZ + PLAYER_MARGIN,
        bounds.maxZ - PLAYER_MARGIN,
      );
      camera.position.y = EYE_HEIGHT + (moving ? Math.sin(state.walkTime * 4.5) * 0.035 : 0);
      camera.rotation.set(state.pitch, state.yaw, 0, "YXZ");

      const keyDistance = camera.position.distanceTo(state.keyPosition);
      const doorDistance = Math.hypot(camera.position.x, camera.position.z - state.exitZ);
      const nearDoor = doorDistance < INTERACT_DISTANCE;
      const nearKey = !state.hasKey && keyDistance < INTERACT_DISTANCE;

      if (nearKey) {
        setPrompt(state.mode === "mobile" ? "Anahtarı al" : "E — Anahtarı al");
      } else if (state.hasKey && nearDoor) {
        setPrompt(state.mode === "mobile" ? "Kapıyı aç" : "E — Kapıyı aç");
      } else {
        setPrompt(null);
      }

      const recentlyPickedKey =
        state.hasKey &&
        state.keyAcquiredAt !== null &&
        performance.now() - state.keyAcquiredAt < 6000;

      if (!state.hasKey && nearDoor) {
        setHint("Kapı kilitli. Anahtarı bulman gerek.");
      } else if (recentlyPickedKey) {
        setHint("Anahtarı aldın. Koridorun sonundaki kapıya git.");
      } else {
        setHint(state.ambientHint);
      }
    }

    gl.render(scene, camera);
  };

  updateKeyHud();
  animate();

  // --- Temizlik --------------------------------------------------------
  const dispose = () => {
    cancelAnimationFrame(frame);

    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);
    document.removeEventListener("mousemove", onMouseMove);
    document.removeEventListener("pointerlockchange", onPointerLockChange);
    window.removeEventListener("resize", resize);

    if (document.pointerLockElement === gl.domElement) document.exitPointerLock();

    disposeLevel();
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
  align-items: center; justify-content: center; gap: 1.8rem; padding: 2rem;
  background: radial-gradient(circle at 50% 40%, rgba(24, 30, 48, 0.92), rgba(4, 5, 10, 0.98)); }
.yh-menu-title { margin: 0; font-size: clamp(2.4rem, 8.5vw, 4.6rem); font-weight: 800;
  letter-spacing: 0.26em; text-indent: 0.26em; text-shadow: 0 0 40px rgba(255, 59, 59, 0.35); }
.yh-menu-sub { margin: -1rem 0 0; color: #98a3ba; font-size: clamp(0.85rem, 2.6vw, 1rem);
  letter-spacing: 0.16em; text-transform: uppercase; text-align: center; }
.yh-menu-question { margin: 0; color: #dbe2f0; font-size: clamp(1rem, 3vw, 1.2rem);
  letter-spacing: 0.05em; opacity: 0.85; }
.yh-menu-buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; width: min(680px, 100%); }
@media (max-width: 560px) { .yh-menu-buttons { grid-template-columns: 1fr; } }
.yh-menu-btn { display: flex; flex-direction: column; align-items: center; gap: 0.45rem;
  padding: 1.5rem 1rem; border-radius: 16px; border: 1px solid rgba(255,255,255,0.16);
  background: linear-gradient(160deg, rgba(58,68,92,0.55), rgba(20,24,34,0.85)); color: inherit;
  font: inherit; font-size: clamp(1rem, 2.6vw, 1.12rem); font-weight: 600; letter-spacing: 0.06em;
  cursor: pointer; transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease; }
.yh-menu-btn:hover, .yh-menu-btn:focus-visible { transform: translateY(-3px);
  border-color: rgba(255, 120, 120, 0.65); background: linear-gradient(160deg, rgba(88,48,58,0.6), rgba(24,18,22,0.9)); }
.yh-menu-btn small { font-weight: 400; opacity: 0.65; letter-spacing: 0; }
.yh-menu-btn span.yh-emoji { font-size: 1.9rem; line-height: 1; }
.yh-menu-note { margin: 0; color: #7f8aa3; font-size: 0.8rem; text-align: center; max-width: 34rem; }
.yh-menu-error { color: #ffb3b3; font-size: 1.1rem; text-align: center; line-height: 1.8; }

/* ---------- HUD ---------- */
.yh-hud { position: absolute; top: 1.1rem; left: 1.25rem; z-index: 20; pointer-events: none;
  text-shadow: 0 2px 12px rgba(0,0,0,0.9); }
.yh-hud-title { margin: 0; font-size: 0.95rem; font-weight: 700; letter-spacing: 0.32em; }
.yh-level { display: block; margin-top: 0.15rem; font-size: 0.72rem; letter-spacing: 0.22em; color: #7f8aa3; }
.yh-key-status { display: inline-block; margin-top: 0.4rem; padding: 0.2rem 0.6rem; border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.18); background: rgba(10,12,18,0.6); font-size: 0.78rem; color: #b9c3d8; }
.yh-key-status.yh-has-key { color: #ffe08a; border-color: rgba(255, 197, 56, 0.7);
  background: rgba(80, 60, 10, 0.55); }
.yh-debug { position: absolute; top: 1.1rem; right: 1.25rem; z-index: 20; font-size: 0.7rem;
  color: #6f7a92; font-family: ui-monospace, monospace; pointer-events: none; }

.yh-prompt { position: absolute; left: 50%; bottom: 8.5rem; transform: translateX(-50%); z-index: 20;
  padding: 0.45rem 1rem; border-radius: 8px; background: rgba(8,10,16,0.82);
  border: 1px solid rgba(255,255,255,0.22); font-size: 0.95rem; pointer-events: none; white-space: nowrap; }
.yh-hint { position: absolute; left: 50%; bottom: 2.2rem; transform: translateX(-50%); z-index: 20;
  margin: 0; max-width: min(92vw, 34rem); text-align: center; padding: 0.55rem 1.1rem; border-radius: 8px;
  background: rgba(140, 28, 28, 0.4); border: 1px solid #ff3b3b; font-size: 0.95rem; pointer-events: none; }

.yh-pause { position: absolute; inset: 0; z-index: 25; display: flex; align-items: center; justify-content: center;
  background: rgba(4,5,10,0.7); color: #dbe2f0; font-size: 1.15rem; letter-spacing: 0.05em; cursor: pointer; }

.yh-win { position: absolute; inset: 0; z-index: 40; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 1.4rem; text-align: center; padding: 2rem;
  background: radial-gradient(circle at center, rgba(30, 60, 40, 0.9), rgba(4,5,10,0.98)); }
.yh-win h2 { margin: 0; font-size: clamp(1.8rem, 6vw, 3.2rem); letter-spacing: 0.18em; color: #7dffb0; }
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
          <small>Klavye + fare</small>
        </button>
        <button class="yh-menu-btn" type="button" data-mode="mobile">
          <span class="yh-emoji" aria-hidden="true">📱</span>
          Mobil
          <small>Dokunmatik</small>
        </button>
      </div>
      <p class="yh-menu-note">
        Seçim yaptığında oyun tam ekran açılır. 15 aşama var; anahtarı bul, kapıyı aç.
      </p>
    </div>

    <div class="yh-hud yh-hidden">
      <p class="yh-hud-title">YETİMHANE</p>
      <span class="yh-level">AŞAMA 1 / 15</span>
      <span class="yh-key-status"></span>
    </div>

    <div class="yh-debug" hidden></div>
    <div class="yh-prompt" hidden></div>
    <p class="yh-hint" hidden></p>

    <div class="yh-pause yh-hidden">Devam etmek için tıkla</div>

    <div class="yh-win yh-hidden">
      <h2>AŞAMA BİTTİ</h2>
      <p></p>
      <button type="button" class="yh-win-restart">Sonraki aşama</button>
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

  const debug = need<HTMLDivElement>(".yh-debug");
  try {
    if (new URLSearchParams(window.location.search).get("debug") === "1") {
      debug.hidden = false;
    }
  } catch {
    /* URL okunamadı */
  }

  return {
    host,
    canvasHost: need(".yh-canvas"),
    menu: need(".yh-menu"),
    menuNote: need(".yh-menu-note"),
    startDesktop: need('[data-mode="desktop"]'),
    startMobile: need('[data-mode="mobile"]'),
    hud: need(".yh-hud"),
    levelLabel: need(".yh-level"),
    keyStatus: need(".yh-key-status"),
    prompt: need(".yh-prompt"),
    hint: need(".yh-hint"),
    pause: need(".yh-pause"),
    win: need(".yh-win"),
    winTitle: need(".yh-win h2"),
    winText: need(".yh-win p"),
    winButton: need(".yh-win-restart"),
    touch: need(".yh-touch"),
    stick: need(".yh-stick"),
    stickKnob: need(".yh-stick-knob"),
    lookPad: need(".yh-look"),
    interactBtn: need(".yh-interact"),
    debug,
  };
}
