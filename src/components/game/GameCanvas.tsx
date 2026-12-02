"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

/** Göz hizası — oyuncunun kamerası bu yükseklikte durur. */
const EYE_HEIGHT = 1.65;
/** Koridorun ölçüleri (metre). */
const ROOM = {
  halfWidth: 2.5,
  minZ: -15.5,
  maxZ: 6,
  height: 3.2,
};
/** Oyuncunun duvara yaklaşabileceği en yakın mesafe. */
const PLAYER_MARGIN = 0.4;
/** Çıkış kapısının konumu — yaklaşınca ipucu gösterilir. */
const EXIT_POSITION = new THREE.Vector3(0, 0, ROOM.minZ + 0.2);
const HINT_DISTANCE = 2.4;
const HINT_TEXT = "Kapı kilitli. Anahtarı bulman gerek.";

type PointerState = "idle" | "locked" | "unsupported";

/**
 * WebGL bağlamı kurulamazsa (eski tarayıcı, donanım hızlandırma kapalı)
 * çökmek yerine `null` döner.
 */
function createRenderer(): THREE.WebGLRenderer | null {
  try {
    return new THREE.WebGLRenderer({ antialias: true });
  } catch {
    return null;
  }
}

export default function GameCanvas() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [pointerState, setPointerState] = useState<PointerState>("idle");
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // --- Sahne ---------------------------------------------------------
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04050a);
    scene.fog = new THREE.FogExp2(0x04050a, 0.055);

    const camera = new THREE.PerspectiveCamera(
      72,
      mount.clientWidth / Math.max(mount.clientHeight, 1),
      0.1,
      120,
    );
    camera.position.set(0, EYE_HEIGHT, ROOM.maxZ - 1.2);

    const renderer = createRenderer();
    if (!renderer) {
      // WebGL yok: kullanıcıya bilgi ver, sahneyi hiç kurma.
      queueMicrotask(() => setPointerState("unsupported"));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.cursor = "crosshair";
    mount.appendChild(renderer.domElement);

    // --- Işıklar -------------------------------------------------------
    scene.add(new THREE.AmbientLight(0x223046, 0.55));
    scene.add(new THREE.HemisphereLight(0x3b4a68, 0x0a0c12, 0.5));

    const lampPositions = [4, -1, -6, -11, -15];
    const flickerLights: { light: THREE.PointLight; base: number; phase: number }[] = [];

    for (const [index, z] of lampPositions.entries()) {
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
    }

    // --- Koridor -------------------------------------------------------
    const floorMaterial = new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.96 });
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x3c4150, roughness: 0.92 });
    const ceilingMaterial = new THREE.MeshStandardMaterial({ color: 0x15181f, roughness: 1 });
    const metalMaterial = new THREE.MeshStandardMaterial({ color: 0x191d24, roughness: 0.7 });
    const woodMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.85 });
    const clothMaterial = new THREE.MeshStandardMaterial({ color: 0x5b6478, roughness: 1 });

    const length = ROOM.maxZ - ROOM.minZ;
    const centerZ = (ROOM.maxZ + ROOM.minZ) / 2;
    const width = ROOM.halfWidth * 2;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, length), floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, centerZ);
    scene.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(width, length), ceilingMaterial);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, ROOM.height, centerZ);
    scene.add(ceiling);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, ROOM.height, length), wallMaterial);
      wall.position.set(side * ROOM.halfWidth, ROOM.height / 2, centerZ);
      scene.add(wall);
    }

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, ROOM.height, 0.2), wallMaterial);
    backWall.position.set(0, ROOM.height / 2, ROOM.maxZ);
    scene.add(backWall);

    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(width, ROOM.height, 0.2), wallMaterial);
    frontWall.position.set(0, ROOM.height / 2, ROOM.minZ);
    scene.add(frontWall);

    // Yan kapılar — koridor boyunca sıralı odaların kapıları.
    for (const z of [2.5, -2, -6.5, -11]) {
      for (const side of [-1, 1]) {
        const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 1), metalMaterial);
        door.position.set(side * (ROOM.halfWidth - 0.11), 1.075, z);
        scene.add(door);
      }
    }

    // Ranzalar: yetimhanenin çocuk odalarını hatırlatan basit yataklar.
    for (const z of [1, -3, -7.5, -12]) {
      for (const side of [-1, 1]) {
        const bed = new THREE.Group();

        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.28, 1.95), woodMaterial);
        frame.position.y = 0.32;
        bed.add(frame);

        const mattress = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 1.85), clothMaterial);
        mattress.position.y = 0.54;
        bed.add(mattress);

        const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.12, 0.35), clothMaterial);
        pillow.position.set(0, 0.68, -0.7);
        bed.add(pillow);

        bed.position.set(side * (ROOM.halfWidth - 0.75), 0, z);
        scene.add(bed);
      }
    }

    // --- Çıkış kapısı --------------------------------------------------
    const exitDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 2.25, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0x2a0d0d,
        emissive: 0x8c1c1c,
        emissiveIntensity: 0.45,
        roughness: 0.6,
      }),
    );
    exitDoor.position.set(0, 1.125, ROOM.minZ + 0.12);
    scene.add(exitDoor);

    const exitLight = new THREE.PointLight(0xff3b3b, 4, 7, 2);
    exitLight.position.set(0, 1.9, ROOM.minZ + 0.9);
    scene.add(exitLight);

    const exitSign = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x35ff9e }),
    );
    exitSign.position.set(0, 2.6, ROOM.minZ + 0.19);
    scene.add(exitSign);

    // --- Kontrol: fare + klavye ---------------------------------------
    let yaw = 0;
    let pitch = 0;
    let walkTime = 0;
    const keys = new Set<string>();

    const isLocked = () => document.pointerLockElement === renderer.domElement;

    const onPointerLockChange = () => {
      setPointerState(isLocked() ? "locked" : "idle");
    };

    const onMouseMove = (event: MouseEvent) => {
      if (!isLocked()) return;
      yaw -= event.movementX * 0.0022;
      pitch -= event.movementY * 0.0022;
      const limit = Math.PI / 2 - 0.05;
      pitch = Math.max(-limit, Math.min(limit, pitch));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      keys.add(event.code);
    };

    const onKeyUp = (event: KeyboardEvent) => {
      keys.delete(event.code);
    };

    const onBlur = () => {
      keys.clear();
    };

    const onClick = () => {
      if (!isLocked()) void renderer.domElement.requestPointerLock();
    };

    const onResize = () => {
      const w = mount.clientWidth;
      const h = Math.max(mount.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    renderer.domElement.addEventListener("click", onClick);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("resize", onResize);

    // --- Döngü ---------------------------------------------------------
    const timer = new THREE.Timer();
    const forward = new THREE.Vector3();
    const right = new THREE.Vector3();
    const movement = new THREE.Vector3();
    let frame = 0;
    let lastHint: string | null = null;

    const animate = () => {
      frame = requestAnimationFrame(animate);

      timer.update();
      const delta = Math.min(timer.getDelta(), 0.1);
      const elapsed = timer.getElapsed();

      // Titreyen lambalar: terk edilmiş hissi.
      for (const { light, base, phase } of flickerLights) {
        const noise =
          Math.sin(elapsed * 17 + phase) * 0.12 + Math.sin(elapsed * 3.1 + phase) * 0.08;
        light.intensity = Math.max(0, base * (0.78 + noise));
      }

      // Yürüyüş.
      const moving = keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD");
      if (moving) {
        forward.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        right.set(Math.cos(yaw), 0, -Math.sin(yaw));

        const moveZ = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
        const moveX = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);

        movement.set(0, 0, 0);
        movement.addScaledVector(forward, moveZ);
        movement.addScaledVector(right, moveX);

        if (movement.lengthSq() > 0) {
          movement.normalize();
          const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 4.2 : 2.3;
          camera.position.addScaledVector(movement, speed * delta);
          walkTime += delta * speed;
        }
      }

      // Koridor sınırları.
      camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        -(ROOM.halfWidth - PLAYER_MARGIN),
        ROOM.halfWidth - PLAYER_MARGIN,
      );
      camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        ROOM.minZ + PLAYER_MARGIN + 0.15,
        ROOM.maxZ - PLAYER_MARGIN,
      );
      camera.position.y = EYE_HEIGHT + (moving ? Math.sin(walkTime * 4.5) * 0.035 : 0);

      camera.rotation.set(pitch, yaw, 0, "YXZ");

      // Çıkış kapısına yaklaşınca ipucu (sadece değiştiğinde state güncelle).
      const distanceToExit = Math.hypot(
        camera.position.x - EXIT_POSITION.x,
        camera.position.z - EXIT_POSITION.z,
      );
      const nextHint = distanceToExit < HINT_DISTANCE ? HINT_TEXT : null;
      if (nextHint !== lastHint) {
        lastHint = nextHint;
        setHint(nextHint);
      }

      renderer.render(scene, camera);
    };

    animate();

    // --- Temizlik ------------------------------------------------------
    return () => {
      cancelAnimationFrame(frame);

      renderer.domElement.removeEventListener("click", onClick);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("resize", onResize);

      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }

      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) material.dispose();
        }
      });

      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div className="game">
      <div ref={mountRef} className="game-canvas" />

      <div className="game-hud">
        <p className="game-title">YETİMHANE</p>
        <p className="game-subtitle">Buradan çıkmalısın.</p>
      </div>

      {pointerState !== "locked" && (
        <div className="game-overlay">
          {pointerState === "unsupported" ? (
            <p>Tarayıcın WebGL desteklemiyor. Güncel bir tarayıcı dene.</p>
          ) : (
            <>
              <p className="game-overlay-title">Başlamak için tıkla</p>
              <ul className="game-controls">
                <li>
                  <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> — yürü
                </li>
                <li>
                  <kbd>Shift</kbd> — koş
                </li>
                <li>Fare — etrafına bak</li>
                <li>
                  <kbd>Esc</kbd> — fareyi serbest bırak
                </li>
              </ul>
            </>
          )}
        </div>
      )}

      {hint && <p className="game-hint">{hint}</p>}
    </div>
  );
}
