/**
 * Yetimhane — oyun motoru.
 *
 * Çatıdan bağımsız vanilla TypeScript. Hem Next.js uygulaması hem de tek
 * dosyalık HTML sürümü aynı motoru kullanır.
 *
 * 20 aşama: koridor + odalar. Her koridorda bir nöbetçi hoca devriye gezer,
 * odalara da girer. Görülürsen ya da bir şey çalarsan şüphe barı dolar,
 * dolunca yakalanırsın.
 * Görev aşamaya göre değişir: dosya topla, anahtar bul, şalterleri indir.
 * Finalde sokakta bir güvenlik görevlisi seni kovalar; herhangi bir binaya
 * girip saklanınca oyun biter.
 * Koşmak sınırlı: dayanıklılık barı boşalınca durmak zorundasın.
 */
import * as THREE from "three";

import {
  buildChaserMesh,
  chaserCaught,
  createChaser,
  hidingSpotNear,
  stepChaser,
  type Chaser,
  type HidingSpot,
} from "./chase";
import { CREDITS_TAGLINE, creditsRowsHtml } from "./credits";
import { buildFurniture } from "./furniture";
import {
  addSuspicion,
  buildGuardMesh,
  createGuardState,
  guardSeesPlayer,
  patrolFor,
  stepGuard,
  stepSuspicion,
  type GuardPatrol,
  type GuardState,
} from "./guard";
import { ROOM_LABELS, TOTAL_LEVELS, type TargetKind, makeLevel } from "./levels";
import { canInteract, playerRegion } from "./interaction";
import { isExitPassage, isWalkable } from "./nav";
import { buildStreet, type StreetScene } from "./street";
import { createStamina, stepStamina, type Stamina } from "./stamina";
import { switchPosition } from "./targets";
import { carpetTexture, plasterTexture, tileTexture } from "./textures";

export type ControlMode = "desktop" | "mobile";

export interface GameOptions {
  /** Oyunun kurulacağı kapsayıcı. */
  mount: HTMLElement;
  /** Test ortamları için renderer üretimi. Varsayılan: THREE.WebGLRenderer. */
  rendererFactory?: () => THREE.WebGLRenderer | null;
}

export interface GameHandle {
  dispose(): void;
}

const EYE_HEIGHT = 1.65;
const WALK_SPEED = 2.4;
const RUN_SPEED = 4.6;
/** Kapıya yeterince yakın mı? (etkileşimden bağımsız) */
const DOOR_DISTANCE = 1.9;
/** Hedefi "aramak" için tuşu basılı tutma süresi (saniye). */
const SEARCH_SECONDS = 0.8;
const PROGRESS_KEY = "yetimhane:level";
const STYLE_ID = "yetimhane-styles";

interface UiRefs {
  host: HTMLDivElement;
  canvasHost: HTMLDivElement;
  menu: HTMLDivElement;
  menuNote: HTMLParagraphElement;
  startDesktop: HTMLButtonElement;
  startMobile: HTMLButtonElement;
  hud: HTMLDivElement;
  levelLabel: HTMLSpanElement;
  objectiveStatus: HTMLSpanElement;
  stamina: HTMLDivElement;
  staminaFill: HTMLDivElement;
  suspicion: HTMLDivElement;
  suspicionLabel: HTMLSpanElement;
  suspicionFill: HTMLDivElement;
  prompt: HTMLDivElement;
  progress: HTMLDivElement;
  progressFill: HTMLDivElement;
  hint: HTMLDivElement;
  pause: HTMLDivElement;
  fade: HTMLDivElement;
  credits: HTMLDivElement;
  creditsGo: HTMLButtonElement;
  menuCredits: HTMLButtonElement;
  end: HTMLDivElement;
  endText: HTMLParagraphElement;
  endCredits: HTMLDivElement;
  endRestart: HTMLButtonElement;
  streetNote: HTMLDivElement;
  restart: HTMLButtonElement;
  touch: HTMLDivElement;
  stick: HTMLDivElement;
  stickKnob: HTMLDivElement;
  lookPad: HTMLDivElement;
  interactBtn: HTMLButtonElement;
}

interface GameTarget {
  kind: TargetKind;
  /** Hedefin bulunduğu bölge ("corridor" ya da "room-3"). */
  region: string;
  object: THREE.Object3D;
  position: THREE.Vector3;
  collected: boolean;
  /** Şalter hedefi: hangi odanın ışığını söndürecek. */
  lamp?: { light: THREE.PointLight; material: THREE.MeshBasicMaterial };
}

export function createGame({ mount, rendererFactory }: GameOptions): GameHandle {
  injectStyles();
  const ui = buildUi(mount);

  // --- Sahne ---------------------------------------------------------
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04050a);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.08, 160);
  camera.position.set(0, EYE_HEIGHT, 4.8);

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
  gl.toneMapping = THREE.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.15;
  ui.canvasHost.appendChild(gl.domElement);

  const resize = () => {
    const w = ui.canvasHost.clientWidth || window.innerWidth;
    const h = ui.canvasHost.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    gl.setSize(w, h);
  };
  resize();

  scene.add(new THREE.AmbientLight(0x2a3a55, 1.5));
  scene.add(new THREE.HemisphereLight(0x44557a, 0x0d1018, 1.1));

  // --- Durum ---------------------------------------------------------
  const state = {
    level: 1,
    config: makeLevel(1),
    mode: null as ControlMode | null,
    running: false,
    won: false,
    taken: 0,
    total: 0,
    doorOpen: false,
    yaw: 0,
    pitch: 0,
    walkTime: 0,
    exitZ: 0,
    /** "stage" = aşama oynanıyor, "street" = final sokağı. */
    phase: "stage" as "stage" | "street",
    street: null as StreetScene | null,
    suspicion: 0,
    seen: false,
    /** Aşama başında kısa bir nefes payı: nöbetçi hemen şüphelenmesin. */
    graceUntil: 0,
    guard: null as GuardState | null,
    guardPatrol: null as GuardPatrol | null,
    guardMesh: null as THREE.Group | null,
    chaser: null as Chaser | null,
    chaserMesh: null as THREE.Group | null,
    /** Sokağa sığındıysa oyun bitti. */
    hidden: false,
    interactHeld: false,
    holdProgress: 0,
    holdTarget: null as GameTarget | null,
  };

  const stamina: Stamina = createStamina();

  let levelGroup: THREE.Group | null = null;
  let targets: GameTarget[] = [];
  let exitDoor: THREE.Mesh | null = null;
  let exitPivot: THREE.Group | null = null;
  let flickerLights: { light: THREE.PointLight; base: number; phase: number }[] = [];

  const timer = new THREE.Timer();
  const keys = new Set<string>();
  const moveInput = new THREE.Vector2();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const movement = new THREE.Vector3();
  let frame = 0;
  let lastPrompt: string | null = null;
  let lastHint: string | null = null;
  let hintTimer = 0;
  let lastStaminaPercent = -1;
  let lastSuspicionPercent = -1;

  // --- İlerleme -------------------------------------------------------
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
      window.localStorage.setItem(PROGRESS_KEY, String(Math.min(Math.max(level, 1), TOTAL_LEVELS)));
    } catch {
      /* depolama kapalı */
    }
  };

  // --- Arayüz ---------------------------------------------------------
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

  /** Kısa süre görünen bilgi balonu (üst üste binen zamanlayıcı yok). */
  const flashHint = (text: string, ms = 3200) => {
    setHint(text);
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => setHint(null), ms);
  };

  const updateHud = () => {
    const { mission } = state.config;
    ui.levelLabel.textContent = `AŞAMA ${state.level} / ${TOTAL_LEVELS}`;
    ui.objectiveStatus.textContent =
      mission.kind === "sneak"
        ? `${mission.label} — GEÇ`
        : `${mission.label} ${state.taken} / ${state.total}`;
    ui.objectiveStatus.classList.toggle("yh-complete", state.taken >= state.total);
  };

  const updateSuspicion = (value: number) => {
    const percent = Math.round(value * 100);
    if (percent === lastSuspicionPercent) return;
    lastSuspicionPercent = percent;
    ui.suspicionFill.style.width = `${percent}%`;
    ui.suspicion.classList.toggle("yh-suspicion-high", value >= 0.6);
    ui.suspicion.classList.toggle("yh-suspicion-seen", value > 0.02);
    ui.suspicionLabel.textContent = value > 0.02 ? `ŞÜPHE %${percent}` : "ŞÜPHE";
  };

  const updateStamina = (value: number) => {
    const percent = Math.round(value * 100);
    if (percent === lastStaminaPercent) return;
    lastStaminaPercent = percent;
    ui.staminaFill.style.width = `${percent}%`;
    ui.stamina.classList.toggle("yh-stamina-low", value <= 0.25);
  };

  // --- Seviye ---------------------------------------------------------
  const disposeObject = (object: THREE.Object3D) => {
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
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
    targets = [];
    exitDoor = null;
    exitPivot = null;
    flickerLights = [];
  };

  /** Duvar malzemesi: sıva dokusu varsa onu kullan. */
  const wallMaterial = (color: number, seed: number, repeatX: number, repeatY: number) => {
    const map = plasterTexture(color, seed, repeatX, repeatY);
    return new THREE.MeshStandardMaterial({
      color: map ? 0xffffff : color,
      map,
      roughness: 0.92,
    });
  };

  const buildLevel = (index: number) => {
    disposeLevel();

    const config = makeLevel(index);
    state.level = index;
    state.config = config;
    state.total = config.totalTargets;
    state.taken = 0;
    state.doorOpen = false;
    state.yaw = 0;
    state.pitch = 0;
    state.walkTime = 0;
    state.exitZ = config.exitZ;

    camera.position.set(config.spawn.x, EYE_HEIGHT, config.spawn.z);
    camera.rotation.set(0, 0, 0, "YXZ");

    scene.fog = new THREE.FogExp2(0x04050a, config.fogDensity);

    const group = new THREE.Group();
    scene.add(group);
    levelGroup = group;

    const { halfWidth, height, length, minZ, maxZ } = config;
    const centerZ = (maxZ + minZ) / 2;
    const width = halfWidth * 2;

    const corridorWallMaterial = wallMaterial(0x3c4150, 3, Math.max(2, length / 3), 1);
    const roomWallMaterial = wallMaterial(0x44495a, 5, 2, 1);
    const ceilingMaterial = new THREE.MeshStandardMaterial({ color: 0x1d212b, roughness: 1 });
    const trimMaterial = new THREE.MeshStandardMaterial({ color: 0x2c2318, roughness: 0.8 });
    const metalMaterial = new THREE.MeshStandardMaterial({
      color: 0x7d8798,
      metalness: 0.55,
      roughness: 0.45,
    });
    const doorLeafMaterial = new THREE.MeshStandardMaterial({ color: 0x53392a, roughness: 0.75 });

    // --- Koridor zemini: karo -----------------------------------------
    const corridorFloorMap = tileTexture(
      0x4a5163,
      0x2d3340,
      2,
      3 + index,
      Math.max(2, width / 1.4),
      Math.max(2, length / 1.4),
    );
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(width, length, 6, 24),
      new THREE.MeshStandardMaterial({
        color: corridorFloorMap ? 0xffffff : 0x3a4152,
        map: corridorFloorMap,
        roughness: 0.9,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, centerZ);
    group.add(floor);

    // Koridor halısı (yürüme yolu)
    const runnerMap = carpetTexture(0x4a2228, 9 + index, 1, Math.max(4, length / 2));
    const runner = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, length - 1.4, 2, 24),
      new THREE.MeshStandardMaterial({
        color: runnerMap ? 0xffffff : 0x4a2228,
        map: runnerMap,
        roughness: 1,
      }),
    );
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.012, centerZ);
    group.add(runner);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, length, 6, 24), ceilingMaterial);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, height, centerZ);
    group.add(ceiling);

    // Koridor duvarları — oda kapılarının olduğu yerlerde boşluk bırakılır.
    for (const side of [-1, 1] as const) {
      const doors = config.rooms
        .filter((room) => room.side === side)
        .slice()
        .sort((a, b) => b.z - a.z);

      let cursor = maxZ;
      for (const room of doors) {
        const top = room.z + room.doorWidth / 2;
        const bottom = room.z - room.doorWidth / 2;

        if (cursor > top) {
          addCorridorWallSegment(group, side, halfWidth, height, top, cursor, {
            wall: corridorWallMaterial,
            trim: trimMaterial,
          });
        }

        // Kapı üstü lento
        const headerHeight = height - 2.15;
        if (headerHeight > 0.05) {
          const header = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, headerHeight, room.doorWidth),
            corridorWallMaterial,
          );
          header.position.set(side * halfWidth, 2.15 + headerHeight / 2, room.z);
          group.add(header);
        }

        // Kapı kasası
        for (const dz of [-room.doorWidth / 2, room.doorWidth / 2]) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.15, 0.08), trimMaterial);
          frame.position.set(side * halfWidth, 1.075, room.z + dz);
          group.add(frame);
        }

        // Açık kapı kanadı (odaya doğru)
        const hinge = new THREE.Group();
        hinge.position.set(side * halfWidth, 0, room.z + room.doorWidth / 2 - 0.04);
        hinge.rotation.y = side * -0.42;
        group.add(hinge);

        const leaf = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, 2.05, room.doorWidth - 0.08),
          doorLeafMaterial,
        );
        leaf.position.set(0, 1.03, -(room.doorWidth - 0.08) / 2);
        hinge.add(leaf);

        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), metalMaterial);
        knob.position.set(-0.05 * side, 1.0, -(room.doorWidth - 0.3));
        hinge.add(knob);

        cursor = bottom;
      }

      if (cursor > minZ) {
        addCorridorWallSegment(group, side, halfWidth, height, minZ, cursor, {
          wall: corridorWallMaterial,
          trim: trimMaterial,
        });
      }
    }

    // Koridor uçları: başlangıç tarafı dolu, çıkış tarafı kapı boşluklu.
    const startCap = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, 0.2),
      corridorWallMaterial,
    );
    startCap.position.set(0, height / 2, maxZ);
    group.add(startCap);

    const EXIT_GAP = 1.5;
    const sidePieceWidth = halfWidth - EXIT_GAP / 2;

    for (const sign of [-1, 1] as const) {
      if (sidePieceWidth <= 0.05) continue;
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(sidePieceWidth, height, 0.2),
        corridorWallMaterial,
      );
      wall.position.set(sign * (EXIT_GAP / 2 + sidePieceWidth / 2), height / 2, minZ);
      group.add(wall);
    }

    const exitHeaderHeight = height - 2.35;
    if (exitHeaderHeight > 0.05) {
      const header = new THREE.Mesh(
        new THREE.BoxGeometry(EXIT_GAP, exitHeaderHeight, 0.2),
        corridorWallMaterial,
      );
      header.position.set(0, 2.35 + exitHeaderHeight / 2, minZ);
      group.add(header);
    }

    // Tavan boruları
    for (const offset of [-0.55, 0.55]) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, length - 0.4, 10),
        metalMaterial,
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(offset, height - 0.12, centerZ);
      group.add(pipe);
    }

    // Koridor lambaları
    const lampCount = Math.max(3, Math.round(length / 5));
    for (let l = 0; l < lampCount; l++) {
      const z = Math.round((maxZ - 2 - l * (length / lampCount)) * 10) / 10;

      const lamp = new THREE.Mesh(
        new THREE.PlaneGeometry(0.7, 0.7),
        new THREE.MeshBasicMaterial({ color: config.lampColor }),
      );
      lamp.rotation.x = Math.PI / 2;
      lamp.position.set(0, height - 0.06, z);
      group.add(lamp);

      // Lamba kasası
      const shade = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 0.85), metalMaterial);
      shade.position.set(0, height - 0.02, z);
      group.add(shade);

      const light = new THREE.PointLight(config.lampColor, 22, 15, 2);
      light.position.set(0, height - 0.35, z);
      group.add(light);

      if (l % 2 === 1) {
        flickerLights.push({ light, base: light.intensity, phase: l * 1.7 });
      }
    }

    // --- Odalar -------------------------------------------------------
    for (const room of config.rooms) {
      const roomCenterX = room.side * (halfWidth + room.width / 2);

      const roomFloorKind = room.type === "class" ? "tile" : "carpet";
      const roomFloorMap =
        roomFloorKind === "tile"
          ? tileTexture(0x4b5364, 0x2f3542, 2, 31 + index + room.id, 3, 3)
          : carpetTexture(room.type === "dorm" ? 0x3a2024 : 0x2a3229, 41 + room.id, 2, 2);
      const roomFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(room.width, room.depth, 5, 5),
        new THREE.MeshStandardMaterial({
          color: roomFloorMap ? 0xffffff : 0x424a5e,
          map: roomFloorMap,
          roughness: 0.95,
        }),
      );
      roomFloor.rotation.x = -Math.PI / 2;
      roomFloor.position.set(roomCenterX, 0.002, room.z);
      group.add(roomFloor);

      const roomCeiling = new THREE.Mesh(
        new THREE.PlaneGeometry(room.width, room.depth, 5, 5),
        ceilingMaterial,
      );
      roomCeiling.rotation.x = Math.PI / 2;
      roomCeiling.position.set(roomCenterX, height - 0.002, room.z);
      group.add(roomCeiling);

      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, height, room.depth),
        roomWallMaterial,
      );
      backWall.position.set(room.side * (halfWidth + room.width), height / 2, room.z);
      group.add(backWall);

      for (const dz of [-room.depth / 2, room.depth / 2]) {
        const sideWall = new THREE.Mesh(
          new THREE.BoxGeometry(room.width, height, 0.2),
          roomWallMaterial,
        );
        sideWall.position.set(roomCenterX, height / 2, room.z + dz);
        group.add(sideWall);
      }

      // Mobilya + hedef yerleri
      const {
        group: furniture,
        anchors,
        light,
        lampMaterial,
      } = buildFurniture(room, halfWidth, height);
      group.add(furniture);

      const roomRegion = `room-${room.id}`;

      for (const spec of room.targets) {
        for (let n = 0; n < spec.count; n++) {
          if (spec.kind === "switch") {
            const spot = switchPosition(config, room);
            targets.push(createSwitch(spot, roomRegion, { light, material: lampMaterial }, group));
            continue;
          }

          const anchor = anchors[(anchors.length - 1 - n + anchors.length) % anchors.length];
          if (!anchor) continue;
          if (spec.kind === "key") {
            targets.push(createKey(anchor, roomRegion, group));
          } else {
            targets.push(createFile(anchor, roomRegion, group));
          }
        }
      }
    }

    // --- Çıkış kapısı -------------------------------------------------
    const pivot = new THREE.Group();
    pivot.position.set(-0.75, 0, config.exitZ);
    group.add(pivot);
    exitPivot = pivot;

    const doorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 2.3, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x2a0d0d,
        emissive: 0x8c1c1c,
        emissiveIntensity: 0.5,
        roughness: 0.6,
      }),
    );
    doorMesh.position.set(0.75, 1.15, 0);
    pivot.add(doorMesh);
    exitDoor = doorMesh;

    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), metalMaterial);
    handle.position.set(1.4, 1.05, 0.08);
    pivot.add(handle);

    const exitLight = new THREE.PointLight(0xff3b3b, 8, 8, 2);
    exitLight.position.set(0, 1.9, config.exitZ + 0.8);
    group.add(exitLight);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x35ff9e }),
    );
    sign.position.set(0, 2.6, config.exitZ + 0.07);
    group.add(sign);

    // --- Nöbetçi hoca ------------------------------------------------
    // Rota bir kez hesaplanır: koridor + her odanın içi.
    const patrol = patrolFor(config);
    const guardState = createGuardState(config, patrol);
    const guardMesh = buildGuardMesh();
    guardMesh.position.set(guardState.x, 0, guardState.z);
    guardMesh.rotation.y = guardState.yaw;
    group.add(guardMesh);
    state.guard = guardState;
    state.guardPatrol = patrol;
    state.guardMesh = guardMesh;
    state.suspicion = 0;
    state.seen = false;
    state.graceUntil = performance.now() + 2500;
    updateSuspicion(0);

    // "Sessiz" görevinde kapı zaten açık; yapılacak tek şey görünmeden geçmek.
    if (config.mission.kind === "sneak") {
      state.doorOpen = true;
      if (exitPivot) exitPivot.rotation.y = -Math.PI / 2.1;
      if (exitDoor) (exitDoor.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.8;
    }

    updateHud();
    updateStamina(stamina.value);
    setPrompt(null);
    setHint(null);
    announceMission();
  };

  /** Hedef: masaya bırakılmış, hafifçe parlayan kâğıt. */
  const createFile = (
    anchor: THREE.Vector3,
    region: string,
    container: THREE.Group,
  ): GameTarget => {
    const object = new THREE.Group();

    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.02, 0.36),
      new THREE.MeshStandardMaterial({
        color: 0xf6f2e4,
        emissive: 0xffe9a8,
        emissiveIntensity: 0.55,
        roughness: 0.85,
      }),
    );
    object.add(paper);

    const seal = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.004, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xff5544 }),
    );
    seal.position.set(0.05, 0.012, 0.08);
    object.add(seal);

    object.position.copy(anchor);
    object.position.y += 0.02;
    container.add(object);

    return { kind: "file", region, object, position: object.position.clone(), collected: false };
  };

  /** Hedef: parlayan demir anahtar. */
  const createKey = (anchor: THREE.Vector3, region: string, container: THREE.Group): GameTarget => {
    const object = new THREE.Group();
    const gold = new THREE.MeshStandardMaterial({
      color: 0xffcf5c,
      emissive: 0xffa62b,
      emissiveIntensity: 0.75,
      metalness: 0.8,
      roughness: 0.3,
    });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), gold);
    object.add(ring);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.26), gold);
    shaft.position.set(0, 0, 0.17);
    object.add(shaft);

    for (let t = 0; t < 2; t++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.04), gold);
      tooth.position.set(0.03, 0, 0.27 - t * 0.07);
      object.add(tooth);
    }

    object.position.copy(anchor);
    object.position.y += 0.09;
    object.rotation.y = Math.PI * 0.25;
    container.add(object);

    return { kind: "key", region, object, position: object.position.clone(), collected: false };
  };

  /** Hedef: duvardaki elektrik şalteri. */
  const createSwitch = (
    spot: { x: number; y: number; z: number },
    region: string,
    lamp: { light: THREE.PointLight; material: THREE.MeshBasicMaterial },
    container: THREE.Group,
  ): GameTarget => {
    const object = new THREE.Group();
    object.position.set(spot.x, spot.y, spot.z);

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.22, 0.16),
      new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.7 }),
    );
    object.add(plate);

    const toggle = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.1, 0.05),
      new THREE.MeshStandardMaterial({
        color: 0xffd166,
        emissive: 0xffab00,
        emissiveIntensity: 0.9,
        roughness: 0.5,
      }),
    );
    toggle.position.set(Math.sign(spot.x) * 0.03, 0.03, 0);
    object.add(toggle);

    container.add(object);

    return {
      kind: "switch",
      region,
      object,
      position: object.position.clone(),
      collected: false,
      lamp,
    };
  };

  const announceMission = () => {
    const { mission } = state.config;
    const labels = [...new Set(state.config.rooms.map((room) => ROOM_LABELS[room.type]))];
    flashHint(`Görev: ${mission.title} — ${mission.hint} (${labels.join(", ")})`, 6500);
  };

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

  // --- Akış ------------------------------------------------------------
  const start = (chosen: ControlMode) => {
    state.mode = chosen;
    state.running = true;
    ui.menu.classList.add("yh-hidden");
    ui.hud.classList.remove("yh-hidden");
    ui.touch.classList.toggle("yh-hidden", chosen !== "mobile");
    ui.stamina.classList.remove("yh-hidden");
    ui.suspicion.classList.remove("yh-hidden");
    ui.pause.classList.add("yh-hidden");
    ui.stamina.classList.toggle("yh-stamina-mobile", chosen === "mobile");
    document.body.classList.add("yh-playing");

    ui.credits.classList.add("yh-hidden");
    ui.end.classList.add("yh-hidden");

    if (chosen === "desktop") gl.domElement.requestPointerLock?.();
    void enterFullscreen();
  };

  const goToLevel = (index: number) => {
    buildLevel(index);
    writeProgress(index);
    state.running = true;
    stamina.value = 1;
    stamina.exhausted = false;
    ui.hud.classList.remove("yh-hidden");
    ui.stamina.classList.remove("yh-hidden");
    if (state.mode === "desktop") gl.domElement.requestPointerLock?.();
    else ui.touch.classList.remove("yh-hidden");
  };

  /** Kapıyı açar: artık eşikten geçince aşama kendiliğinden ilerler. */
  const openExit = () => {
    if (state.doorOpen) return;
    state.doorOpen = true;

    if (exitDoor) (exitDoor.material as THREE.MeshStandardMaterial).emissiveIntensity = 2.4;
    if (exitPivot) exitPivot.rotation.y = -Math.PI / 2.1;

    writeProgress(Math.min(state.level + 1, TOTAL_LEVELS));
    flashHint("Kapı açıldı. Geç.");
    setPrompt(null);
  };

  /** Güvenlik görevlisini sokağın başına koyar. */
  const placeChaser = () => {
    const street = state.street;
    if (!street) return;

    if (state.chaserMesh) {
      street.group.remove(state.chaserMesh);
      disposeObject(state.chaserMesh);
      state.chaserMesh = null;
    }

    const chaser = createChaser(street.chaserSpawn);
    const mesh = buildChaserMesh();
    mesh.position.set(chaser.x, 0, chaser.z);
    street.group.add(mesh);

    state.chaser = chaser;
    state.chaserMesh = mesh;
  };

  /** Sokağa çık: final — artık bir güvenlik peşinde. */
  const enterStreet = () => {
    disposeLevel();
    setPrompt(null);
    setHint(null);

    const street = buildStreet(state.level);
    scene.add(street.group);
    levelGroup = street.group;
    state.street = street;
    state.phase = "street";
    state.hidden = false;
    state.chaser = null;
    state.chaserMesh = null;

    scene.fog = new THREE.FogExp2(0x0a1220, 0.012);
    scene.background = new THREE.Color(0x070b14);

    camera.position.set(street.spawn.x, EYE_HEIGHT, street.spawn.z);
    state.yaw = 0;
    state.pitch = 0;
    camera.rotation.set(0, 0, 0, "YXZ");

    placeChaser();

    writeProgress(1);
    ui.levelLabel.textContent = "SOKAK";
    ui.objectiveStatus.textContent = "BİNAYA GİR VE SAKLAN";
    ui.objectiveStatus.classList.remove("yh-complete");
    ui.streetNote.classList.remove("yh-hidden");
    ui.hud.classList.remove("yh-hidden");
    // Kaçmak için koşmak gerekiyor: dayanıklılık barı sokakta da açık.
    ui.stamina.classList.remove("yh-hidden");
    ui.suspicion.classList.add("yh-hidden");
    flashHint("Arkanda bir güvenlik var. Koş ve bir binaya gir!", 5200);

    if (document.pointerLockElement) document.exitPointerLock();
  };

  /** Güvenlik yakaladı: sokak baştan. */
  const caughtBySecurity = () => {
    const street = state.street;
    if (!state.running || !street) return;

    state.running = false;
    state.interactHeld = false;
    state.holdProgress = 0;
    setPrompt(null);
    ui.fade.classList.add("yh-fade-on");
    flashHint("Güvenlik yakaladı! Sokak baştan.", 2600);

    if (state.chaser) state.chaser.catches += 1;

    window.setTimeout(() => {
      camera.position.set(street.spawn.x, EYE_HEIGHT, street.spawn.z);
      state.yaw = 0;
      state.pitch = 0;
      camera.rotation.set(0, 0, 0, "YXZ");
      stamina.value = 1;
      stamina.exhausted = false;
      placeChaser();
      state.running = true;
      ui.fade.classList.remove("yh-fade-on");
    }, 700);
  };

  /** Bir binanın kapısından içeri gir: oyun bitti. */
  const hideInBuilding = (spot: HidingSpot) => {
    if (state.hidden) return;

    state.hidden = true;
    state.running = false;
    state.interactHeld = false;
    setPrompt(null);
    setHint(null);
    ui.fade.classList.add("yh-fade-on");

    window.setTimeout(() => {
      ui.hud.classList.add("yh-hidden");
      ui.streetNote.classList.add("yh-hidden");
      ui.touch.classList.add("yh-hidden");
      ui.endText.textContent = `${spot.id}. binaya girdin ve kapıyı kapattın. Güvenlik dışarıda kaldı.`;
      ui.end.classList.remove("yh-hidden");
      if (document.pointerLockElement) document.exitPointerLock();
      ui.fade.classList.remove("yh-fade-on");
    }, 420);
  };

  /** Eşikten geçince: sonraki aşama (ya da sokak). */
  const advanceStage = () => {
    if (state.phase === "street") return;

    if (state.level >= TOTAL_LEVELS) {
      enterStreet();
      return;
    }

    state.running = false;
    ui.fade.classList.add("yh-fade-on");

    window.setTimeout(() => {
      buildLevel(state.level + 1);
      writeProgress(state.level + 1);
      stamina.value = 1;
      stamina.exhausted = false;
      state.running = true;
      ui.fade.classList.remove("yh-fade-on");
    }, 420);
  };

  /** Nöbetçi fark etti: aşama baştan. */
  const caughtByGuard = () => {
    if (!state.running) return;

    state.running = false;
    state.interactHeld = false;
    ui.fade.classList.add("yh-fade-on");
    setPrompt(null);
    flashHint("Nöbetçi seni gördü. Aşama baştan.", 3000);
    updateSuspicion(1);

    window.setTimeout(() => {
      buildLevel(state.level);
      state.running = true;
      ui.fade.classList.remove("yh-fade-on");
    }, 750);
  };

  // --- Etkileşim -------------------------------------------------------
  const collectTarget = (target: GameTarget) => {
    target.collected = true;
    target.object.visible = false;
    state.taken += 1;

    if (target.kind === "switch" && target.lamp) {
      target.lamp.light.intensity = 0;
      target.lamp.material.color.setHex(0x2a2a2a);
      flashHint(`Şalter indi. ${state.taken}/${state.total} — ışık söndü, nöbetçi daha az görür.`);
    } else {
      // "Bir şey çalarsan şüphe artsın": her dosya/anahtar şüpheyi sıçratır.
      state.suspicion = addSuspicion(state.suspicion);
      updateSuspicion(state.suspicion);
      const percent = Math.round(state.suspicion * 100);
      const what = target.kind === "key" ? "Anahtarı aldın" : "Dosyayı aldın";

      if (state.taken >= state.total) {
        flashHint(`${what} — şüphe %${percent}. Hepsi tamam, koridorun sonundaki kapıya git.`);
      } else {
        flashHint(
          `${what} — şüphe %${percent}. ${state.config.mission.label}: ${state.taken}/${state.total}`,
        );
      }
    }

    updateHud();
    setPrompt(null);

    if (state.taken >= state.total && exitDoor) {
      (exitDoor.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.5;
    }
  };

  /** E tek başına: yalnızca kapı için. */
  const tryDoor = () => {
    if (!state.running || state.phase !== "stage" || state.doorOpen) return;
    if (state.taken < state.total) return;

    const distance = Math.hypot(camera.position.x, camera.position.z - state.exitZ);
    if (distance <= DOOR_DISTANCE) openExit();
  };

  // --- Girdi -----------------------------------------------------------
  const clampPitch = () => {
    const limit = Math.PI / 2 - 0.05;
    state.pitch = Math.max(-limit, Math.min(limit, state.pitch));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!state.running) return;
    keys.add(event.code);
    if (event.code === "KeyE") {
      state.interactHeld = true;
      tryDoor();
    }
  };

  const onKeyUp = (event: KeyboardEvent) => {
    keys.delete(event.code);
    if (event.code === "KeyE") {
      state.interactHeld = false;
      state.holdProgress = 0;
    }
  };

  const onMouseMove = (event: MouseEvent) => {
    if (state.mode !== "desktop" || !state.running) return;
    if (document.pointerLockElement !== gl.domElement) return;
    state.yaw -= event.movementX * 0.0022;
    state.pitch -= event.movementY * 0.0022;
    clampPitch();
  };

  const onPointerLockChange = () => {
    if (state.mode !== "desktop") return;
    const locked = document.pointerLockElement === gl.domElement;
    ui.pause.classList.toggle("yh-hidden", locked || !state.running);
    if (!locked) keys.clear();
  };

  const onCanvasClick = () => {
    if (state.mode === "desktop" && state.running && !document.pointerLockElement) {
      gl.domElement.requestPointerLock?.();
    }
  };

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
      const raw = Math.hypot(dx, dy);
      const dist = Math.min(raw, max);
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
  const holdOn = () => {
    state.interactHeld = true;
    tryDoor();
  };
  const holdOff = () => {
    state.interactHeld = false;
    state.holdProgress = 0;
  };

  ui.interactBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    holdOn();
  });
  ui.interactBtn.addEventListener("pointerup", holdOff);
  ui.interactBtn.addEventListener("pointercancel", holdOff);
  ui.interactBtn.addEventListener("pointerleave", holdOff);

  ui.creditsGo.addEventListener("click", () => {
    ui.credits.classList.add("yh-hidden");
    ui.menu.classList.remove("yh-hidden");
  });

  ui.menuCredits.addEventListener("click", () => {
    ui.credits.classList.remove("yh-hidden");
    ui.menu.classList.add("yh-hidden");
  });

  ui.pause.addEventListener("click", () => gl.domElement.requestPointerLock?.());
  gl.domElement.addEventListener("click", onCanvasClick);

  const restartGame = () => {
    state.phase = "stage";
    state.street = null;
    state.hidden = false;
    state.chaser = null;
    state.chaserMesh = null;
    state.suspicion = 0;
    scene.background = new THREE.Color(0x04050a);
    ui.streetNote.classList.add("yh-hidden");
    ui.end.classList.add("yh-hidden");
    ui.objectiveStatus.classList.remove("yh-complete");
    scene.fog = new THREE.FogExp2(0x04050a, 0.04);
    goToLevel(1);
  };

  ui.restart.addEventListener("click", restartGame);
  ui.endRestart.addEventListener("click", restartGame);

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

    if (state.running) {
      let inputX = moveInput.x;
      let inputY = moveInput.y;

      if (state.mode === "desktop") {
        inputX = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
        inputY = (keys.has("KeyS") ? 1 : 0) - (keys.has("KeyW") ? 1 : 0);
      }

      const moving = Math.abs(inputX) > 0.01 || Math.abs(inputY) > 0.01;

      // Koşma isteği: masaüstünde Shift, mobilde joystick sonuna kadar.
      const wantsRun =
        state.mode === "mobile"
          ? Math.hypot(moveInput.x, moveInput.y) > 0.85
          : keys.has("ShiftLeft") || keys.has("ShiftRight");

      const running = stepStamina(stamina, delta, wantsRun && moving);
      updateStamina(stamina.value);

      if (moving) {
        forward.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
        right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));

        movement.set(0, 0, 0);
        movement.addScaledVector(forward, -inputY);
        movement.addScaledVector(right, inputX);

        if (movement.lengthSq() > 0) {
          movement.normalize();
          const speed = running ? RUN_SPEED : WALK_SPEED;
          const step = speed * delta;

          // Eksen eksen ilerle: duvara çarpınca kayarak devam et.
          const walkable = (x: number, z: number) => {
            // Açık kapı: koridorun ucundan dışarı adım atılabilir.
            if (state.doorOpen && isExitPassage(state.config, x, z)) return true;
            if (state.phase === "street") {
              const bounds = state.street?.bounds;
              if (!bounds) return false;
              return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
            }
            return isWalkable(state.config, x, z);
          };

          const nextX = camera.position.x + movement.x * step;
          if (walkable(nextX, camera.position.z)) camera.position.x = nextX;

          const nextZ = camera.position.z + movement.z * step;
          if (walkable(camera.position.x, nextZ)) camera.position.z = nextZ;

          state.walkTime += delta * speed;
        }
      }

      camera.position.y = EYE_HEIGHT + (moving ? Math.sin(state.walkTime * 4.5) * 0.03 : 0);
      camera.rotation.set(state.pitch, state.yaw, 0, "YXZ");

      // --- Nöbetçi hoca: devriye (odalara da girer) + görüş + şüphe ---
      if (state.phase === "stage" && state.guard) {
        const patrol = state.guardPatrol ?? patrolFor(state.config);
        stepGuard(state.guard, patrol, delta);

        if (state.guardMesh) {
          state.guardMesh.position.set(state.guard.x, 0, state.guard.z);
          state.guardMesh.rotation.y = state.guard.yaw;
        }

        // Şalterler indikçe koridor kararır, nöbetçi daha az görür.
        const offRatio = state.total > 0 ? state.taken / state.total : 0;
        const visibility = state.config.mission.kind === "switches" ? 1 - 0.45 * offRatio : 1;

        const inGrace = performance.now() < state.graceUntil;
        state.seen =
          !inGrace && guardSeesPlayer(state.guard, camera.position, state.config, visibility);
        state.suspicion = stepSuspicion(state.suspicion, state.seen, delta);
        updateSuspicion(state.suspicion);

        if (state.suspicion >= 1) caughtByGuard();
      }

      // --- Sokak: güvenlik kovalıyor, binaya girip saklan --------------
      if (state.phase === "street" && state.street && state.chaser) {
        const street = state.street;

        stepChaser(state.chaser, camera.position, delta, street.bounds);

        if (state.chaserMesh) {
          state.chaserMesh.position.set(state.chaser.x, 0, state.chaser.z);
          const cdx = camera.position.x - state.chaser.x;
          const cdz = camera.position.z - state.chaser.z;
          if (Math.hypot(cdx, cdz) > 0.1) {
            state.chaserMesh.rotation.y = Math.atan2(-cdx, -cdz);
          }
        }

        if (chaserCaught(state.chaser, camera.position)) caughtBySecurity();
      }

      // --- Etkileşim: aynı bölgede + yakın olmalı -----------------
      const region = playerRegion(state.config, camera.position);

      let nearTarget: GameTarget | null = null;
      if (state.phase === "stage") {
        let nearestDistance = Infinity;
        for (const target of targets) {
          if (target.collected) continue;
          if (!canInteract(camera.position, region, target)) continue;
          const distance = Math.hypot(
            camera.position.x - target.position.x,
            camera.position.z - target.position.z,
          );
          if (distance < nearestDistance) {
            nearestDistance = distance;
            nearTarget = target;
          }
        }
      }

      // Basılı tutarak "ara": bırakınca sıfırlanır.
      if (nearTarget && state.interactHeld) {
        if (state.holdTarget !== nearTarget) {
          state.holdTarget = nearTarget;
          state.holdProgress = 0;
        }
        state.holdProgress = Math.min(1, state.holdProgress + delta / SEARCH_SECONDS);
        if (state.holdProgress >= 1) {
          collectTarget(nearTarget);
          state.holdTarget = null;
          state.holdProgress = 0;
          nearTarget = null;
        }
      } else {
        state.holdTarget = null;
        state.holdProgress = 0;
      }

      ui.progressFill.style.width = `${Math.round(state.holdProgress * 100)}%`;
      ui.progress.hidden = state.holdProgress <= 0;

      const doorDistance = Math.hypot(camera.position.x, camera.position.z - state.exitZ);
      const nearDoor = state.phase === "stage" && doorDistance < DOOR_DISTANCE;

      const hidingSpot =
        state.phase === "street" && state.street
          ? hidingSpotNear(state.street.hidingSpots, camera.position)
          : null;

      const actionLabel = (() => {
        if (state.phase === "street") {
          return hidingSpot ? "Binaya gir ve saklan" : null;
        }
        if (nearTarget) {
          const verb =
            nearTarget.kind === "switch"
              ? "Şalteri indir"
              : nearTarget.kind === "key"
                ? "Anahtarı al"
                : "Dosyayı ara";
          return state.holdProgress > 0 ? `${verb}…` : verb;
        }
        if (nearDoor) {
          if (state.doorOpen) return "Geç";
          if (state.taken >= state.total) return "Kapıyı aç";
          return "Kapı kilitli";
        }
        return null;
      })();

      if (actionLabel) {
        setPrompt(state.mode === "mobile" ? actionLabel : `E — ${actionLabel}`);
      } else {
        setPrompt(null);
      }

      // Sığınak kapısında E: içeri gir, oyun biter.
      if (hidingSpot && state.interactHeld) hideInBuilding(hidingSpot);

      // Açık kapıdan geçince aşama ilerler (kazanma ekranı yok).
      if (state.phase === "stage" && state.doorOpen && camera.position.z < state.exitZ - 0.3) {
        advanceStage();
      }
    }

    gl.render(scene, camera);
  };

  buildLevel(readProgress());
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

/** Koridor duvarı + süpürgelik + duvar afişi. */
function addCorridorWallSegment(
  group: THREE.Group,
  side: -1 | 1,
  halfWidth: number,
  height: number,
  zLow: number,
  zHigh: number,
  materials: { wall: THREE.Material; trim: THREE.Material },
) {
  const segmentLength = zHigh - zLow;
  if (segmentLength <= 0.05) return;

  const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, height, segmentLength), materials.wall);
  wall.position.set(side * halfWidth, height / 2, (zHigh + zLow) / 2);
  group.add(wall);

  const skirting = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, segmentLength), materials.trim);
  skirting.position.set(side * (halfWidth - 0.1), 0.08, (zHigh + zLow) / 2);
  group.add(skirting);

  // Uzun duvarlara afiş as.
  if (segmentLength > 2.4) {
    const poster = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(1.0, segmentLength * 0.35), 0.78),
      new THREE.MeshStandardMaterial({
        color: 0x53688c,
        roughness: 0.9,
        emissive: 0x0e1622,
        emissiveIntensity: 0.6,
      }),
    );
    poster.position.set(side * (halfWidth - 0.11), 1.85, (zHigh + zLow) / 2);
    poster.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(poster);

    const posterLines = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(0.7, segmentLength * 0.22), 0.5),
      new THREE.MeshStandardMaterial({ color: 0x22303f, roughness: 0.95 }),
    );
    posterLines.position.set(side * (halfWidth - 0.1), 1.8, (zHigh + zLow) / 2);
    posterLines.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    group.add(posterLines);

    const posterFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.9, Math.min(1.12, segmentLength * 0.4)),
      materials.trim,
    );
    posterFrame.position.set(side * (halfWidth - 0.08), 1.85, (zHigh + zLow) / 2);
    group.add(posterFrame);
  }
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

.yh-menu { position: absolute; inset: 0; z-index: 30; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 1.8rem; padding: 2rem;
  background: radial-gradient(circle at 50% 40%, rgba(24, 30, 48, 0.92), rgba(4, 5, 10, 0.98)); }
.yh-menu-title { margin: 0; font-size: clamp(2.4rem, 8.5vw, 4.6rem); font-weight: 800;
  letter-spacing: 0.26em; text-indent: 0.26em; text-shadow: 0 0 40px rgba(255, 59, 59, 0.35); }
.yh-menu-sub { margin: -1rem 0 0; color: #98a3ba; font-size: clamp(0.85rem, 2.6vw, 1rem);
  letter-spacing: 0.16em; text-transform: uppercase; text-align: center; }
.yh-menu-question { margin: 0; color: #dbe2f0; font-size: clamp(1rem, 3vw, 1.2rem); opacity: 0.85; }
.yh-menu-buttons { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; width: min(680px, 100%); }
@media (max-width: 560px) { .yh-menu-buttons { grid-template-columns: 1fr; } }
.yh-menu-btn { display: flex; flex-direction: column; align-items: center; gap: 0.45rem;
  padding: 1.5rem 1rem; border-radius: 16px; border: 1px solid rgba(255,255,255,0.16);
  background: linear-gradient(160deg, rgba(58,68,92,0.55), rgba(20,24,34,0.85)); color: inherit;
  font: inherit; font-size: clamp(1rem, 2.6vw, 1.12rem); font-weight: 600; letter-spacing: 0.06em;
  cursor: pointer; transition: transform 0.15s ease, border-color 0.15s ease; }
.yh-menu-btn:hover, .yh-menu-btn:focus-visible { transform: translateY(-3px);
  border-color: rgba(255, 120, 120, 0.65); }
.yh-menu-btn small { font-weight: 400; opacity: 0.65; letter-spacing: 0; }
.yh-menu-btn span.yh-emoji { font-size: 1.9rem; line-height: 1; }
.yh-menu-note { margin: 0; color: #7f8aa3; font-size: 0.8rem; text-align: center; max-width: 34rem; }
.yh-menu-error { color: #ffb3b3; font-size: 1.1rem; text-align: center; line-height: 1.8; }

.yh-credits { position: absolute; inset: 0; z-index: 32; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 0.9rem; padding: 2rem 1.5rem;
  background: radial-gradient(circle at 50% 30%, rgba(30, 20, 26, 0.96), rgba(3, 3, 7, 0.99));
  text-align: center; overflow-y: auto; }
.yh-credits-kicker { margin: 0; font-size: 0.68rem; letter-spacing: 0.42em; color: #ff8f8f;
  text-transform: uppercase; }
.yh-credits-title { margin: 0; font-size: clamp(2.2rem, 7.5vw, 4rem); font-weight: 800;
  letter-spacing: 0.24em; text-indent: 0.24em; text-shadow: 0 0 46px rgba(255, 59, 59, 0.4); }
.yh-credits-tag { margin: 0 0 0.6rem; color: #8f9ab0; font-size: 0.82rem; letter-spacing: 0.1em; }
.yh-credits-list, .yh-end-credits { display: grid; gap: 0.55rem; margin: 0; width: min(520px, 100%);
  padding: 0.9rem 1.1rem; border-top: 1px solid rgba(255,255,255,0.12);
  border-bottom: 1px solid rgba(255,255,255,0.12); }
.yh-credit { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; }
.yh-credit dt { margin: 0; font-size: 0.68rem; letter-spacing: 0.2em; color: #8e9ab2;
  text-transform: uppercase; }
.yh-credit dd { margin: 0; font-size: 0.95rem; color: #f0f3fa; font-weight: 600; text-align: right; }
.yh-credits-go, .yh-menu-credits, .yh-end-restart { padding: 0.7rem 1.6rem; border-radius: 10px;
  border: 1px solid rgba(255, 140, 140, 0.55); background: rgba(60, 20, 24, 0.75); color: #ffe6e6;
  font: inherit; font-size: 0.95rem; font-weight: 600; letter-spacing: 0.08em; cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease; }
.yh-credits-go:hover, .yh-menu-credits:hover, .yh-end-restart:hover { transform: translateY(-2px);
  background: rgba(96, 28, 34, 0.85); }
.yh-menu-credits { padding: 0.45rem 1.1rem; font-size: 0.78rem; font-weight: 500;
  letter-spacing: 0.16em; border-color: rgba(255,255,255,0.2); background: rgba(20,24,34,0.7);
  color: #b9c3d8; }

.yh-end { position: absolute; inset: 0; z-index: 34; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 0.8rem; padding: 2rem 1.5rem;
  background: radial-gradient(circle at 50% 35%, rgba(16, 34, 26, 0.97), rgba(3, 5, 9, 0.99));
  text-align: center; overflow-y: auto; }
.yh-end-kicker { margin: 0; font-size: 0.68rem; letter-spacing: 0.44em; color: #7cf0b4;
  text-transform: uppercase; }
.yh-end-title { margin: 0; font-size: clamp(2rem, 8vw, 3.6rem); font-weight: 800;
  letter-spacing: 0.2em; text-indent: 0.2em; color: #eafff3;
  text-shadow: 0 0 44px rgba(53, 255, 158, 0.35); }
.yh-end-text, .yh-end-line { margin: 0; color: #a9b6c9; font-size: 0.9rem; max-width: 30rem;
  line-height: 1.6; }
.yh-end-line { color: #7c8aa0; font-size: 0.8rem; }
.yh-end-credits { margin: 0.4rem 0 0.2rem; }

.yh-hud { position: absolute; top: 1.1rem; left: 1.25rem; z-index: 20; pointer-events: none;
  text-shadow: 0 2px 12px rgba(0,0,0,0.9); }
.yh-hud-title { margin: 0; font-size: 0.95rem; font-weight: 700; letter-spacing: 0.32em; }
.yh-level { display: block; margin-top: 0.15rem; font-size: 0.72rem; letter-spacing: 0.22em; color: #7f8aa3; }
.yh-objective { display: inline-block; margin-top: 0.4rem; padding: 0.2rem 0.6rem; border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.18); background: rgba(10,12,18,0.6); font-size: 0.78rem; color: #b9c3d8; }
.yh-objective.yh-complete { color: #9dffc4; border-color: rgba(53, 255, 158, 0.7);
  background: rgba(10, 60, 35, 0.55); }

.yh-stamina { position: absolute; left: 1.25rem; bottom: 1.4rem; z-index: 21; width: 168px;
  pointer-events: none; transition: bottom 0.2s ease; }
.yh-stamina-mobile { bottom: 10.5rem; }
.yh-stamina-label { display: block; font-size: 0.66rem; letter-spacing: 0.24em; color: #93a0b8;
  margin-bottom: 0.3rem; text-shadow: 0 2px 10px rgba(0,0,0,0.9); }
.yh-stamina-track { height: 8px; border-radius: 999px; overflow: hidden;
  background: rgba(8,10,16,0.75); border: 1px solid rgba(255,255,255,0.2); }
.yh-stamina-fill { height: 100%; width: 100%; border-radius: 999px;
  background: linear-gradient(90deg, #43e0a0, #b6ff7a); transition: width 0.08s linear; }
.yh-stamina-low .yh-stamina-fill { background: linear-gradient(90deg, #ff7a4d, #ff3b3b); }
.yh-stamina-low .yh-stamina-label { color: #ffb3a0; }

.yh-suspicion { position: absolute; top: 1.15rem; right: 1.25rem; z-index: 21; width: 172px;
  pointer-events: none; text-align: right; }
.yh-suspicion-label { display: block; font-size: 0.66rem; letter-spacing: 0.24em; color: #8e9ab2;
  margin-bottom: 0.3rem; text-shadow: 0 2px 10px rgba(0,0,0,0.9); }
.yh-suspicion-track { height: 8px; border-radius: 999px; overflow: hidden;
  background: rgba(8,10,16,0.75); border: 1px solid rgba(255,255,255,0.2); }
.yh-suspicion-fill { height: 100%; width: 0%; border-radius: 999px;
  background: linear-gradient(90deg, #ffd166, #ff8a3d); transition: width 0.1s linear; }
.yh-suspicion-high .yh-suspicion-fill { background: linear-gradient(90deg, #ff6b3d, #ff2d2d); }
.yh-suspicion-seen .yh-suspicion-label { color: #ffb3a0; }

.yh-prompt { position: absolute; left: 50%; bottom: 8.5rem; transform: translateX(-50%); z-index: 20;
  padding: 0.45rem 1rem; border-radius: 8px; background: rgba(8,10,16,0.82);
  border: 1px solid rgba(255,255,255,0.22); font-size: 0.95rem; pointer-events: none; white-space: nowrap; }
.yh-hint { position: absolute; left: 50%; bottom: 2.2rem; transform: translateX(-50%); z-index: 20;
  margin: 0; max-width: min(92vw, 34rem); text-align: center; padding: 0.55rem 1.1rem; border-radius: 8px;
  background: rgba(140, 28, 28, 0.4); border: 1px solid #ff3b3b; font-size: 0.95rem; pointer-events: none; }

.yh-pause { position: absolute; inset: 0; z-index: 25; display: flex; align-items: center; justify-content: center;
  background: rgba(4,5,10,0.7); color: #dbe2f0; font-size: 1.15rem; cursor: pointer; }

.yh-progress { position: absolute; left: 50%; bottom: 7.2rem; transform: translateX(-50%); z-index: 20;
  width: 180px; height: 6px; border-radius: 999px; overflow: hidden; pointer-events: none;
  background: rgba(8,10,16,0.8); border: 1px solid rgba(255,255,255,0.25); }
.yh-progress-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #ffd166, #ffe9a8); }

.yh-street-note { position: absolute; right: 1.25rem; bottom: 1.4rem; z-index: 22;
  display: flex; flex-direction: column; align-items: flex-end; gap: 0.6rem; text-align: right; }
.yh-street-note p { margin: 0; color: #cfd8ea; font-size: 0.92rem; letter-spacing: 0.04em;
  max-width: 15rem; text-shadow: 0 2px 12px rgba(0,0,0,0.9); }
.yh-street-note button { padding: 0.5rem 1rem; border-radius: 8px; cursor: pointer;
  border: 1px solid rgba(255,255,255,0.28); background: rgba(18,24,36,0.85); color: inherit;
  font: inherit; font-size: 0.82rem; }
.yh-street-note button:hover { background: rgba(38,48,68,0.9); }

.yh-fade { position: absolute; inset: 0; z-index: 45; background: #04050a; opacity: 0;
  pointer-events: none; transition: opacity 0.38s ease; }
.yh-fade.yh-fade-on { opacity: 1; }

.yh-touch { position: absolute; inset: 0; z-index: 15; touch-action: none; }
.yh-touch::after { content: "Bakmak için sağ tarafı sürükle · koşmak için joystick'i sonuna kadar it";
  position: absolute; right: 1rem; top: 1rem; max-width: 15rem; text-align: right;
  color: rgba(255,255,255,0.45); font-size: 0.72rem; pointer-events: none; }
.yh-look { position: absolute; inset: 0; touch-action: none; }
.yh-stick { position: absolute; left: 1.5rem; bottom: 1.75rem; width: 120px; height: 120px; border-radius: 50%;
  border: 2px solid rgba(255,255,255,0.22); background: rgba(12,16,24,0.45); touch-action: none; }
.yh-stick-knob { position: absolute; left: 50%; top: 50%; width: 54px; height: 54px; border-radius: 50%;
  background: rgba(255,255,255,0.28); border: 1px solid rgba(255,255,255,0.5);
  transform: translate(-50%, -50%); transition: transform 0.05s linear; }
.yh-interact { position: absolute; right: 1.75rem; bottom: 2rem; width: 96px; height: 96px; border-radius: 50%;
  border: 2px solid rgba(255, 197, 56, 0.75); background: rgba(90, 66, 12, 0.6); color: #ffe08a;
  font: inherit; font-size: 0.85rem; font-weight: 600; touch-action: none; }
body.yh-playing { overflow: hidden; }
`;
  document.head.appendChild(style);
}

function buildUi(mount: HTMLElement): UiRefs {
  const host = document.createElement("div");
  host.className = "yh-root";
  host.innerHTML = `
    <div class="yh-canvas"></div>

    <div class="yh-credits">
      <p class="yh-credits-kicker">BİR KAÇIŞ HİKÂYESİ</p>
      <h1 class="yh-credits-title">YETİMHANE</h1>
      <p class="yh-credits-tag">${CREDITS_TAGLINE}</p>
      <dl class="yh-credits-list">${creditsRowsHtml()}</dl>
      <button class="yh-credits-go" type="button">Başla →</button>
    </div>

    <div class="yh-menu yh-hidden">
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
        Seçim yaptığında oyun tam ekran açılır. 20 aşama, 4 farklı görev, odalara giren nöbetçiler
        ve finalde seni kovalayan bir güvenlik.
      </p>
      <button class="yh-menu-credits" type="button">Yapımcılar</button>
    </div>

    <div class="yh-hud yh-hidden">
      <p class="yh-hud-title">YETİMHANE</p>
      <span class="yh-level">AŞAMA 1 / 20</span>
      <span class="yh-objective"></span>
    </div>

    <div class="yh-stamina yh-hidden">
      <span class="yh-stamina-label">KOŞMA</span>
      <div class="yh-stamina-track"><div class="yh-stamina-fill"></div></div>
    </div>

    <div class="yh-suspicion yh-hidden">
      <span class="yh-suspicion-label">ŞÜPHE</span>
      <div class="yh-suspicion-track"><div class="yh-suspicion-fill" style="width: 0%"></div></div>
    </div>

    <div class="yh-prompt" hidden></div>
    <div class="yh-progress" hidden><div class="yh-progress-fill" style="width: 0%"></div></div>
    <p class="yh-hint" hidden></p>

    <div class="yh-pause yh-hidden">Devam etmek için tıkla</div>

    <div class="yh-street-note yh-hidden">
      <p>Güvenlik peşinde! Koş, bir binaya gir ve E ile saklan.</p>
      <button type="button" class="yh-restart">Baştan oyna</button>
    </div>

    <div class="yh-end yh-hidden">
      <p class="yh-end-kicker">KAÇTIN</p>
      <h2 class="yh-end-title">SAKLANDIN</h2>
      <p class="yh-end-text"></p>
      <p class="yh-end-line">20 aşama, 20 nöbetçi, bir sokak. Arkanda yetimhane, önünde şehir.</p>
      <div class="yh-end-credits">${creditsRowsHtml()}</div>
      <button class="yh-end-restart" type="button">Baştan oyna</button>
    </div>

    <div class="yh-fade"></div>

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
    menuNote: need(".yh-menu-note"),
    menuCredits: need(".yh-menu-credits"),
    credits: need(".yh-credits"),
    creditsGo: need(".yh-credits-go"),
    end: need(".yh-end"),
    endText: need(".yh-end-text"),
    endCredits: need(".yh-end-credits"),
    endRestart: need(".yh-end-restart"),
    startDesktop: need('[data-mode="desktop"]'),
    startMobile: need('[data-mode="mobile"]'),
    hud: need(".yh-hud"),
    levelLabel: need(".yh-level"),
    objectiveStatus: need(".yh-objective"),
    stamina: need(".yh-stamina"),
    staminaFill: need(".yh-stamina-fill"),
    suspicion: need(".yh-suspicion"),
    suspicionLabel: need(".yh-suspicion-label"),
    suspicionFill: need(".yh-suspicion-fill"),
    prompt: need(".yh-prompt"),
    progress: need(".yh-progress"),
    progressFill: need(".yh-progress-fill"),
    hint: need(".yh-hint"),
    pause: need(".yh-pause"),
    fade: need(".yh-fade"),
    streetNote: need(".yh-street-note"),
    restart: need(".yh-restart"),
    touch: need(".yh-touch"),
    stick: need(".yh-stick"),
    stickKnob: need(".yh-stick-knob"),
    lookPad: need(".yh-look"),
    interactBtn: need(".yh-interact"),
  };
}
