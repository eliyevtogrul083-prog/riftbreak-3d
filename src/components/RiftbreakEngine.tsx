"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { getHero, HeroId, HeroSpec } from "@/lib/riftbreak-data";

export interface RiftHudState {
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  ammo: number;
  magSize: number;
  reloading: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  score: number;
  streak: number;
  qCd: number;
  qMax: number;
  eCd: number;
  eMax: number;
  xCd: number;
  xMax: number;
  pointerLocked: boolean;
  riftActive: boolean;
  riftTimer: number;
  activeBuff: string;
  hitFlash: number; // 0=none, 1=body, 2=headshot
  damageFlash: number; // 0..1
  killFeed: { id: number; text: string; headshot: boolean }[];
  radarBlips: { x: number; z: number; scanned: boolean }[];
}

interface RiftbreakEngineProps {
  heroId: HeroId;
  soundOn: boolean;
  onHudUpdate: (state: RiftHudState) => void;
  onPauseChange?: (locked: boolean) => void;
  restartNonce: number;
}

interface BotEntity {
  id: number;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  headMesh: THREE.Mesh;
  visorMesh: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  freezeShell: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  shootCd: number;
  strafeDir: number;
  strafeTimer: number;
  hitFlashTimer: number;
  frozenTimer: number;
  slowTimer: number;
  name: string;
}

interface Tracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface EnemyBolt {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

const ARENA_HALF = 28;
const EYE_HEIGHT = 1.72;
const PLAYER_RADIUS = 0.72;
const BOT_NAMES = ["NX-09", "ZERO", "KAI", "VALK", "SPECTRE", "OMEGA"];

function createFloorTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#101522";
  ctx.fillRect(0, 0, size, size);

  // Subtle brushed metal noise
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = 0.02 + Math.random() * 0.04;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Sci-fi tile grid
  ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, size - 8, size - 8);

  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  // Diagonal tech corners
  ctx.strokeStyle = "rgba(34, 211, 238, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 48);
  ctx.lineTo(48, 0);
  ctx.moveTo(size - 48, size);
  ctx.lineTo(size, size - 48);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWallTexture(accentHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, "#1c2438");
  grad.addColorStop(1, "#0d121f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Horizontal brutalist ribs
  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let y = 16; y < size; y += 32) {
    ctx.fillRect(0, y, size, 6);
  }

  // Accent light strip
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, size - 22, size, 5);
  ctx.globalAlpha = 0.2;
  ctx.fillRect(0, size - 36, size, 30);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildWeaponModel(hero: HeroSpec): { group: THREE.Group; muzzleOffset: THREE.Vector3; coreMesh: THREE.Mesh } {
  const group = new THREE.Group();
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x181c28,
    metalness: 0.78,
    roughness: 0.28,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.65,
    roughness: 0.35,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hero.weapon.color),
    emissive: new THREE.Color(hero.weapon.color),
    emissiveIntensity: 2.2,
    metalness: 0.2,
    roughness: 0.2,
  });

  let muzzleOffset = new THREE.Vector3(0.28, -0.18, -0.95);
  let coreMesh: THREE.Mesh;

  if (hero.weapon.style === "pistol") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.12, 0.42), darkMat);
    const suppressor = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 12), trimMat);
    suppressor.rotation.x = Math.PI / 2;
    suppressor.position.set(0, 0.025, -0.32);
    coreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.34), glowMat);
    coreMesh.position.set(0, 0.04, -0.02);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 0.1), trimMat);
    grip.position.set(0, -0.11, 0.11);
    grip.rotation.x = 0.22;
    group.add(body, suppressor, coreMesh, grip);
    muzzleOffset = new THREE.Vector3(0.28, -0.17, -0.82);
  } else if (hero.weapon.style === "shotgun") {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.17, 0.56), darkMat);
    const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.48, 12), trimMat);
    barrelL.rotation.x = Math.PI / 2;
    barrelL.position.set(-0.045, 0.03, -0.44);
    const barrelR = barrelL.clone();
    barrelR.position.x = 0.045;
    coreMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.44), glowMat);
    coreMesh.position.set(0, 0.06, -0.08);
    group.add(receiver, barrelL, barrelR, coreMesh);
    muzzleOffset = new THREE.Vector3(0.3, -0.2, -1.05);
  } else if (hero.weapon.style === "railgun") {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.72), darkMat);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.68), trimMat);
    railTop.position.set(0, 0.06, -0.46);
    const railBot = railTop.clone();
    railBot.position.set(0, -0.035, -0.46);
    coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 10), glowMat);
    coreMesh.rotation.x = Math.PI / 2;
    coreMesh.position.set(0, 0.015, -0.36);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.24, 14), trimMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.11, -0.04);
    group.add(frame, railTop, railBot, coreMesh, scope);
    muzzleOffset = new THREE.Vector3(0.3, -0.18, -1.22);
  } else if (hero.weapon.style === "smg") {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.48), darkMat);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 10, 18), glowMat);
    coil.position.set(0, 0.02, -0.25);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.028, 0.22, 10), trimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.31);
    coreMesh = coil;
    group.add(frame, coil, barrel);
    muzzleOffset = new THREE.Vector3(0.28, -0.18, -0.88);
  } else {
    // Kronos pulse rifle
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.15, 0.62), darkMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.34, 12), trimMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.44);
    coreMesh = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.013, 10, 20), glowMat);
    coreMesh.position.set(0, 0.04, -0.16);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.14), trimMat);
    sight.position.set(0, 0.1, 0.02);
    group.add(body, barrel, coreMesh, sight);
    muzzleOffset = new THREE.Vector3(0.29, -0.18, -1.04);
  }

  group.position.set(0.32, -0.24, -0.52);
  return { group, muzzleOffset, coreMesh };
}

export function RiftbreakEngine({
  heroId,
  soundOn,
  onHudUpdate,
  onPauseChange,
  restartNonce,
}: RiftbreakEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const soundOnRef = useRef(soundOn);
  const onHudUpdateRef = useRef(onHudUpdate);
  const onPauseChangeRef = useRef(onPauseChange);

  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);
  useEffect(() => {
    onHudUpdateRef.current = onHudUpdate;
  }, [onHudUpdate]);
  useEffect(() => {
    onPauseChangeRef.current = onPauseChange;
  }, [onPauseChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const hero = getHero(heroId);

    // Web Audio synth helper
    let audioCtx: AudioContext | null = null;
    const ensureAudio = () => {
      if (!audioCtx && typeof window !== "undefined") {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    };

    const playSfx = (kind: "shot" | "hit" | "headshot" | "ability" | "reload" | "hurt" | "rift") => {
      if (!soundOnRef.current) return;
      const ctx = ensureAudio();
      if (!ctx) return;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (kind === "shot") {
        if (hero.weapon.style === "shotgun") {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(160, now);
          osc.frequency.exponentialRampToValueAtTime(38, now + 0.22);
          gain.gain.setValueAtTime(0.24, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
          osc.start(now);
          osc.stop(now + 0.25);
        } else if (hero.weapon.style === "railgun") {
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(980, now);
          osc.frequency.exponentialRampToValueAtTime(90, now + 0.28);
          gain.gain.setValueAtTime(0.22, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
          osc.start(now);
          osc.stop(now + 0.31);
        } else if (hero.weapon.style === "pistol") {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(540, now);
          osc.frequency.exponentialRampToValueAtTime(120, now + 0.09);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
          osc.start(now);
          osc.stop(now + 0.11);
        } else if (hero.weapon.style === "smg") {
          osc.type = "square";
          osc.frequency.setValueAtTime(420, now);
          osc.frequency.exponentialRampToValueAtTime(130, now + 0.06);
          gain.gain.setValueAtTime(0.09, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
          osc.start(now);
          osc.stop(now + 0.075);
        } else {
          osc.type = "triangle";
          osc.frequency.setValueAtTime(640, now);
          osc.frequency.exponentialRampToValueAtTime(180, now + 0.1);
          gain.gain.setValueAtTime(0.15, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
          osc.start(now);
          osc.stop(now + 0.12);
        }
      } else if (kind === "hit") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (kind === "headshot") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(1320, now);
        osc.frequency.setValueAtTime(1760, now + 0.05);
        gain.gain.setValueAtTime(0.16, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
      } else if (kind === "ability") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(860, now + 0.28);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (kind === "rift") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(90, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.8);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
        osc.start(now);
        osc.stop(now + 0.92);
      } else if (kind === "hurt") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      } else {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.setValueAtTime(460, now + 0.08);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.start(now);
        osc.stop(now + 0.17);
      }
    };

    // Scene setup
    const scene = new THREE.Scene();
    const normalSky = new THREE.Color("#070d1e");
    const riftSky = new THREE.Color("#1f0a2b");
    scene.background = normalSky.clone();
    const fog = new THREE.FogExp2(0x070d1e, 0.0155);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      76,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      260
    );
    scene.add(camera);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Lighting — crisp high-contrast sci-fi studio lighting
    const hemi = new THREE.HemisphereLight(0x8be9fd, 0x1e1b4b, 1.05);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xe0f2fe, 1.75);
    sun.position.set(26, 44, 22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 110;
    const sc = 36;
    sun.shadow.camera.left = -sc;
    sun.shadow.camera.right = sc;
    sun.shadow.camera.top = sc;
    sun.shadow.camera.bottom = -sc;
    scene.add(sun);

    const rimCyan = new THREE.PointLight(0x22d3ee, 42, 48);
    rimCyan.position.set(-18, 9, -18);
    scene.add(rimCyan);

    const rimPink = new THREE.PointLight(0xf43f5e, 42, 48);
    rimPink.position.set(18, 9, 18);
    scene.add(rimPink);

    const heroGlowLight = new THREE.PointLight(new THREE.Color(hero.accent), 22, 18);
    scene.add(heroGlowLight);

    // Arena Floor & Walls
    const floorTex = createFloorTexture();
    const wallCyanTex = createWallTexture("#22d3ee");
    const wallPinkTex = createWallTexture("#f43f5e");

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(ARENA_HALF * 2, ARENA_HALF * 2),
      new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: 0.28,
        metalness: 0.62,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const colliders: ColliderBox[] = [];
    const wallMeshes: THREE.Object3D[] = [];

    const addObstacle = (
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tex: THREE.CanvasTexture,
      isGlass = false
    ) => {
      const mat = isGlass
        ? new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.28,
            roughness: 0.08,
            metalness: 0.2,
          })
        : new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.42,
            metalness: 0.45,
          });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      mesh.position.set(x, h / 2, z);
      mesh.castShadow = !isGlass;
      mesh.receiveShadow = true;
      scene.add(mesh);
      wallMeshes.push(mesh);
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minZ: z - d / 2,
        maxZ: z + d / 2,
        topY: h,
      });
      return mesh;
    };

    // Perimeter glowing walls
    const wallMatCyan = new THREE.MeshStandardMaterial({ map: wallCyanTex, roughness: 0.4, metalness: 0.5 });
    const wallMatPink = new THREE.MeshStandardMaterial({ map: wallPinkTex, roughness: 0.4, metalness: 0.5 });
    const perimeterWalls: [number, number, number, number, THREE.Material][] = [
      [0, -ARENA_HALF, ARENA_HALF * 2, 1, wallMatCyan],
      [0, ARENA_HALF, ARENA_HALF * 2, 1, wallMatPink],
      [-ARENA_HALF, 0, 1, ARENA_HALF * 2, wallMatCyan],
      [ARENA_HALF, 0, 1, ARENA_HALF * 2, wallMatPink],
    ];
    for (const [x, z, w, d, mat] of perimeterWalls) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 6.2, d), mat);
      m.position.set(x, 3.1, z);
      m.receiveShadow = true;
      scene.add(m);
      wallMeshes.push(m);
    }

    // Tactical cover blocks & glass barriers
    addObstacle(-9, -9, 5.5, 3.2, 1.4, wallCyanTex);
    addObstacle(9, -9, 5.5, 3.2, 1.4, wallPinkTex);
    addObstacle(-9, 9, 5.5, 3.2, 1.4, wallPinkTex);
    addObstacle(9, 9, 5.5, 3.2, 1.4, wallCyanTex);
    addObstacle(-16, 0, 1.8, 4.2, 7.5, wallCyanTex);
    addObstacle(16, 0, 1.8, 4.2, 7.5, wallPinkTex);
    addObstacle(0, -16, 7.5, 2.4, 1.4, wallCyanTex, true);
    addObstacle(0, 16, 7.5, 2.4, 1.4, wallPinkTex, true);

    // Shifting RIFT monoliths in center
    const riftPillars: { mesh: THREE.Mesh; baseH: number; collider: ColliderBox }[] = [];
    const pillarPositions: [number, number][] = [
      [0, 0],
      [-5.5, 0],
      [5.5, 0],
    ];
    pillarPositions.forEach(([px, pz], idx) => {
      const h = idx === 0 ? 5.2 : 3.2;
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: idx === 0 ? 0xa855f7 : 0x22d3ee,
        emissiveIntensity: 0.45,
        metalness: 0.7,
        roughness: 0.25,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2.6, h, 2.6), mat);
      mesh.position.set(px, h / 2 - (idx === 0 ? 0 : 1.4), pz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);
      wallMeshes.push(mesh);
      const col: ColliderBox = {
        minX: px - 1.3,
        maxX: px + 1.3,
        minZ: pz - 1.3,
        maxZ: pz + 1.3,
        topY: h,
      };
      colliders.push(col);
      riftPillars.push({ mesh, baseH: h, collider: col });
    });

    // Distant floating skyline towers for high-craft sci-fi vista
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.6,
      metalness: 0.55,
    });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.35 });
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const dist = 48 + (i % 3) * 14;
      const th = 22 + (i * 11) % 36;
      const tw = 6 + (i % 4) * 3;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tw), towerMat);
      tower.position.set(Math.cos(angle) * dist, th / 2 - 4, Math.sin(angle) * dist);
      scene.add(tower);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(tw + 0.3, 0.5, tw + 0.3),
        i % 2 === 0 ? ringMat : new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.35 })
      );
      trim.position.set(tower.position.x, th - 6, tower.position.z);
      scene.add(trim);
    }

    // Floating energy ring above arena center
    const skyRing = new THREE.Mesh(
      new THREE.TorusGeometry(19, 0.28, 12, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.45 })
    );
    skyRing.rotation.x = Math.PI / 2;
    skyRing.position.set(0, 17, 0);
    scene.add(skyRing);

    // First-person weapon attached to camera
    const { group: weaponGroup, muzzleOffset, coreMesh } = buildWeaponModel(hero);
    camera.add(weaponGroup);

    const muzzleFlashMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(hero.weapon.color), transparent: true, opacity: 0 })
    );
    muzzleFlashMesh.position.copy(muzzleOffset);
    camera.add(muzzleFlashMesh);

    const muzzleLight = new THREE.PointLight(new THREE.Color(hero.weapon.color), 0, 10);
    muzzleLight.position.copy(muzzleOffset);
    camera.add(muzzleLight);

    // Titan front hologram shield / orbital dome
    const holoShield = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 2.2),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      })
    );
    holoShield.visible = false;
    scene.add(holoShield);

    // Volt auto-turret drone
    const droneMesh = new THREE.Group();
    const droneCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 1),
      new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x34d399, emissiveIntensity: 2.0 })
    );
    const droneHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.04, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x6ee7b7 })
    );
    droneHalo.rotation.x = Math.PI / 2;
    droneMesh.add(droneCore, droneHalo);
    droneMesh.visible = false;
    scene.add(droneMesh);

    // Lyra gravity vortex sphere
    const vortexMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xc084fc, wireframe: true, transparent: true, opacity: 0.8 })
    );
    vortexMesh.visible = false;
    scene.add(vortexMesh);

    // Vex decoy clones
    const decoyGroup = new THREE.Group();
    const decoyMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 2; i++) {
      const dm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.4, 1.0, 6, 12),
        new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.48, wireframe: true })
      );
      dm.visible = false;
      decoyGroup.add(dm);
      decoyMeshes.push(dm);
    }
    scene.add(decoyGroup);

    // Bots creation
    const bots: BotEntity[] = [];
    const botHitMeshes: THREE.Mesh[] = [];
    const spawnPoints: [number, number][] = [
      [-18, -18],
      [18, -18],
      [-18, 18],
      [18, 18],
      [0, -22],
      [0, 22],
    ];

    const createBot = (idx: number): BotEntity => {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x3b0764,
        emissiveIntensity: 0.4,
        metalness: 0.65,
        roughness: 0.35,
      });
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.18, 0.56), bodyMat);
      bodyMesh.position.y = 0.85;
      bodyMesh.castShadow = true;

      // Shoulder pauldrons
      const shoulderL = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.32, 0.46),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0x9f1239, emissiveIntensity: 0.5 })
      );
      shoulderL.position.set(-0.52, 1.24, 0);
      const shoulderR = shoulderL.clone();
      shoulderR.position.x = 0.52;

      const headMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.46, 0.46),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.25 })
      );
      headMesh.position.y = 1.72;
      headMesh.castShadow = true;

      const visorMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.38, 0.14, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xff2e63, emissive: 0xff2e63, emissiveIntensity: 2.8 })
      );
      visorMesh.position.set(0, 1.74, 0.22);

      // Legs
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.34), bodyMat);
      legL.position.set(-0.22, 0.28, 0);
      const legR = legL.clone();
      legR.position.x = 0.22;

      // Floating HP bar
      const hpBarBg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 0.13),
        new THREE.MeshBasicMaterial({ color: 0x090d16, side: THREE.DoubleSide })
      );
      hpBarBg.position.y = 2.28;
      const hpBarFill = new THREE.Mesh(
        new THREE.PlaneGeometry(1.04, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
      );
      hpBarFill.position.set(0, 2.28, 0.01);

      // Freeze crystal shell
      const freezeShell = new THREE.Mesh(
        new THREE.BoxGeometry(1.25, 2.2, 1.0),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.32, wireframe: true })
      );
      freezeShell.position.y = 1.1;
      freezeShell.visible = false;

      group.add(bodyMesh, shoulderL, shoulderR, headMesh, visorMesh, legL, legR, hpBarBg, hpBarFill, freezeShell);

      const [sx, sz] = spawnPoints[idx % spawnPoints.length];
      group.position.set(sx, 0, sz);
      scene.add(group);

      bodyMesh.userData = { botIndex: idx, isHead: false };
      headMesh.userData = { botIndex: idx, isHead: true };
      visorMesh.userData = { botIndex: idx, isHead: true };
      botHitMeshes.push(bodyMesh, headMesh, visorMesh);

      return {
        id: idx,
        group,
        bodyMesh,
        headMesh,
        visorMesh,
        hpBarFill,
        hpBarBg,
        freezeShell,
        pos: new THREE.Vector3(sx, 0, sz),
        vel: new THREE.Vector3(),
        hp: 100,
        maxHp: 100,
        alive: true,
        respawnTimer: 0,
        shootCd: 1.5 + Math.random() * 1.8,
        strafeDir: idx % 2 === 0 ? 1 : -1,
        strafeTimer: 1.2 + Math.random(),
        hitFlashTimer: 0,
        frozenTimer: 0,
        slowTimer: 0,
        name: BOT_NAMES[idx % BOT_NAMES.length],
      };
    };

    for (let i = 0; i < 5; i++) {
      bots.push(createBot(i));
    }

    // FX arrays
    const tracers: Tracer[] = [];
    const particles: Particle[] = [];
    const enemyBolts: EnemyBolt[] = [];

    const spawnParticles = (pos: THREE.Vector3, colorHex: number, count = 10, speed = 7) => {
      const geo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(pos);
        scene.add(mesh);
        particles.push({
          mesh,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * speed * 2,
            Math.random() * speed + 1.5,
            (Math.random() - 0.5) * speed * 2
          ),
          life: 0,
          maxLife: 0.35 + Math.random() * 0.25,
        });
      }
    };

    const spawnTracer = (from: THREE.Vector3, to: THREE.Vector3, colorHex: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
      const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(colorHex), transparent: true, opacity: 0.95 });
      const line = new THREE.Line(geo, mat);
      scene.add(line);
      tracers.push({ line, life: 0, maxLife: 0.12 });
    };

    // Player state
    const playerPos = new THREE.Vector3(0, EYE_HEIGHT, 21);
    const playerVel = new THREE.Vector3();
    let yaw = 0;
    let pitch = 0;
    let grounded = true;
    let hp = hero.maxHp;
    let shield = hero.maxShield;
    let ammo = hero.weapon.magSize;
    let reloading = false;
    let reloadTimer = 0;
    let fireCd = 0;
    let burstRemaining = 0;
    let burstTimer = 0;
    let recoil = 0;
    let walkTime = 0;
    let muzzleFlashTimer = 0;

    // Score & ability state
    let kills = 0;
    let deaths = 0;
    let headshots = 0;
    let score = 0;
    let streak = 0;
    let qCd = 0;
    let eCd = 0;
    let xCd = 0;
    let thermalTimer = 0;
    let cloakTimer = 0;
    let shieldWallTimer = 0;
    let orbitalTimer = 0;
    let droneTimer = 0;
    let droneShotCd = 0;
    let vortexTimer = 0;
    let vortexPos = new THREE.Vector3();
    let activeBuff = "";
    let hitFlash = 0;
    let hitFlashTimer = 0;
    let damageFlash = 0;
    let feedId = 1;
    let killFeed: { id: number; text: string; headshot: boolean }[] = [];

    // Rewind history for Kronos
    const rewindHistory: { pos: THREE.Vector3; hp: number; shield: number }[] = [];
    let historySampleTimer = 0;

    // Rift dynamic wave state
    let riftTimer = 30;
    let riftActive = false;

    // Input state
    const keys = new Set<string>();
    let mouseDown = false;
    let pointerLocked = false;
    const raycaster = new THREE.Raycaster();

    const addKillFeed = (text: string, headshot: boolean) => {
      killFeed = [{ id: feedId++, text, headshot }, ...killFeed].slice(0, 4);
    };

    const damageBot = (bot: BotEntity, dmg: number, isHead: boolean, hitPoint: THREE.Vector3) => {
      if (!bot.alive) return;
      const finalDmg = isHead ? dmg * 2 : dmg;
      bot.hp -= finalDmg;
      bot.hitFlashTimer = 0.09;
      hitFlash = isHead ? 2 : 1;
      hitFlashTimer = 0.16;
      playSfx(isHead ? "headshot" : "hit");
      spawnParticles(hitPoint, isHead ? 0xfbbf24 : 0x38bdf8, isHead ? 14 : 7, isHead ? 8 : 5);

      if (bot.hp <= 0) {
        bot.alive = false;
        bot.group.visible = false;
        bot.respawnTimer = 3.2;
        kills++;
        streak++;
        if (isHead) headshots++;
        score += (isHead ? 250 : 120) + streak * 30;
        xCd = Math.max(0, xCd - 3.5); // Kills speed up ultimate!
        addKillFeed(`${hero.name} → ${bot.name}${isHead ? " (HS)" : ""}`, isHead);
        spawnParticles(bot.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 0xf43f5e, 22, 9);
      }
    };

    const fireOnce = () => {
      if (reloading || ammo <= 0) {
        if (!reloading && ammo <= 0) {
          reloading = true;
          reloadTimer = hero.weapon.reloadMs / 1000;
          playSfx("reload");
        }
        return;
      }

      ammo--;
      recoil = Math.min(0.22, recoil + 0.09);
      muzzleFlashTimer = 0.055;
      playSfx("shot");

      const worldMuzzle = muzzleOffset.clone().applyMatrix4(camera.matrixWorld);

      for (let p = 0; p < hero.weapon.pellets; p++) {
        const sx = (Math.random() - 0.5) * hero.weapon.spread;
        const sy = (Math.random() - 0.5) * hero.weapon.spread;
        raycaster.setFromCamera(new THREE.Vector2(sx, sy), camera);
        raycaster.far = hero.weapon.range;

        const targetHits = raycaster.intersectObjects([...botHitMeshes, ...wallMeshes], false);
        let hitPoint = raycaster.ray.origin
          .clone()
          .add(raycaster.ray.direction.clone().multiplyScalar(hero.weapon.range));

        if (targetHits.length > 0) {
          const hit = targetHits[0];
          hitPoint = hit.point.clone();
          const ud = hit.object.userData as { botIndex?: number; isHead?: boolean };
          if (typeof ud.botIndex === "number") {
            const bot = bots[ud.botIndex];
            if (bot && bot.alive) {
              damageBot(bot, hero.weapon.damage, Boolean(ud.isHead), hitPoint);
            }
          } else {
            spawnParticles(hitPoint, 0x94a3b8, 4, 4);
          }
        }
        spawnTracer(worldMuzzle, hitPoint, hero.weapon.color);
      }

      if (ammo <= 0) {
        reloading = true;
        reloadTimer = hero.weapon.reloadMs / 1000;
        playSfx("reload");
      }
    };

    const forwardVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();

    const triggerAbility = (slot: "Q" | "E" | "X") => {
      if (slot === "Q" && qCd > 0) return;
      if (slot === "E" && eCd > 0) return;
      if (slot === "X" && xCd > 0) return;

      playSfx("ability");
      camera.getWorldDirection(forwardVec);
      const flatForward = forwardVec.clone().setY(0).normalize();

      if (slot === "Q") {
        qCd = hero.abilities.q.cooldownSec;
        if (hero.id === "vex") {
          playerPos.addScaledVector(flatForward, 8.5);
          playerPos.x = Math.max(-ARENA_HALF + 1.5, Math.min(ARENA_HALF - 1.5, playerPos.x));
          playerPos.z = Math.max(-ARENA_HALF + 1.5, Math.min(ARENA_HALF - 1.5, playerPos.z));
          spawnParticles(playerPos.clone(), 0xa855f7, 16, 7);
          activeBuff = "PHASE DASH";
        } else if (hero.id === "kronos") {
          if (rewindHistory.length > 0) {
            const snap = rewindHistory[0];
            playerPos.copy(snap.pos);
            hp = Math.max(hp, snap.hp);
            shield = Math.max(shield, snap.shield);
            spawnParticles(playerPos.clone(), 0x22d3ee, 20, 7);
            activeBuff = "REWIND!";
          }
        } else if (hero.id === "titan") {
          shieldWallTimer = 6;
          holoShield.visible = true;
          holoShield.position.copy(playerPos).addScaledVector(flatForward, 3.2);
          holoShield.position.y = 1.1;
          holoShield.lookAt(playerPos.x, 1.1, playerPos.z);
          activeBuff = "HOLO SHIELD";
        } else if (hero.id === "volt") {
          droneTimer = 10;
          droneMesh.visible = true;
          activeBuff = "AUTO DRONE";
        } else if (hero.id === "lyra") {
          playerVel.y = 15.5;
          playerPos.addScaledVector(flatForward, 2.2);
          grounded = false;
          spawnParticles(playerPos.clone(), 0xf43f5e, 14, 6);
          activeBuff = "JET BOOST";
        }
      } else if (slot === "E") {
        eCd = hero.abilities.e.cooldownSec;
        if (hero.id === "vex") {
          thermalTimer = 6;
          activeBuff = "THERMAL SCAN";
        } else if (hero.id === "kronos") {
          bots.forEach((b) => {
            if (b.alive) b.slowTimer = 4.2;
          });
          activeBuff = "TIME SLOW";
        } else if (hero.id === "titan") {
          spawnParticles(playerPos.clone().setY(0.4), 0xf59e0b, 26, 12);
          bots.forEach((b) => {
            if (!b.alive) return;
            const d = b.pos.distanceTo(playerPos);
            if (d < 12) {
              const push = b.pos.clone().sub(playerPos).setY(0).normalize().multiplyScalar(14);
              b.vel.add(push);
              damageBot(b, 55, false, b.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
            }
          });
          activeBuff = "GROUND SLAM";
        } else if (hero.id === "volt") {
          bots.forEach((b) => {
            if (!b.alive) return;
            b.frozenTimer = Math.max(b.frozenTimer, 2.1);
            damageBot(b, 35, false, b.pos.clone().add(new THREE.Vector3(0, 1.3, 0)));
          });
          activeBuff = "SHOCK ZAP";
        } else if (hero.id === "lyra") {
          bots.forEach((b) => {
            if (b.alive) b.frozenTimer = Math.max(b.frozenTimer, 2.5);
          });
          activeBuff = "FLASH FLARE";
        }
      } else if (slot === "X") {
        xCd = hero.abilities.x.cooldownSec;
        if (hero.id === "vex") {
          cloakTimer = 5.5;
          decoyMeshes.forEach((dm, i) => {
            dm.visible = true;
            dm.position.set(
              playerPos.x + (i === 0 ? -2.2 : 2.2),
              1.0,
              playerPos.z - 1.5
            );
          });
          activeBuff = "SHADOW CLONES";
        } else if (hero.id === "kronos") {
          bots.forEach((b) => {
            if (b.alive) b.frozenTimer = 4.6;
          });
          activeBuff = "FREEZE DOME";
        } else if (hero.id === "titan") {
          orbitalTimer = 5.5;
          hp = hero.maxHp;
          shield = hero.maxShield;
          activeBuff = "ORBITAL DOME";
        } else if (hero.id === "volt") {
          bots.forEach((b) => {
            if (!b.alive) return;
            b.frozenTimer = 4.0;
            damageBot(b, 65, false, b.pos.clone().add(new THREE.Vector3(0, 1.4, 0)));
          });
          activeBuff = "EMP BLACKOUT";
        } else if (hero.id === "lyra") {
          vortexTimer = 4.5;
          vortexPos = playerPos.clone().addScaledVector(flatForward, 12);
          vortexPos.y = 2.6;
          vortexMesh.position.copy(vortexPos);
          vortexMesh.visible = true;
          activeBuff = "GRAVITY VORTEX";
        }
      }
    };

    // Event Listeners
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      keys.add(code);
      if (code === "KeyR" && !reloading && ammo < hero.weapon.magSize) {
        reloading = true;
        reloadTimer = hero.weapon.reloadMs / 1000;
        playSfx("reload");
      } else if (code === "KeyQ") {
        triggerAbility("Q");
      } else if (code === "KeyE") {
        triggerAbility("E");
      } else if (code === "KeyX") {
        triggerAbility("X");
      }
    };
    const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);

    const onMouseMove = (e: MouseEvent) => {
      if (!pointerLocked) return;
      yaw -= e.movementX * 0.0022;
      pitch = Math.max(-1.28, Math.min(1.28, pitch - e.movementY * 0.0022));
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      ensureAudio();
      if (!pointerLocked) {
        renderer.domElement.requestPointerLock?.();
        return;
      }
      mouseDown = true;
    };
    const onMouseUp = () => {
      mouseDown = false;
    };

    const onPointerLockChange = () => {
      pointerLocked = document.pointerLockElement === renderer.domElement;
      if (!pointerLocked) mouseDown = false;
      onPauseChangeRef.current?.(pointerLocked);
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("resize", onResize);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    renderer.domElement.addEventListener("mousedown", onMouseDown);

    // Main loop
    let rafId = 0;
    let lastTime = performance.now();
    let hudEmitTimer = 0;
    let totalTime = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      totalTime += dt;

      // Cooldown ticks
      qCd = Math.max(0, qCd - dt);
      eCd = Math.max(0, eCd - dt);
      xCd = Math.max(0, xCd - dt);
      thermalTimer = Math.max(0, thermalTimer - dt);
      cloakTimer = Math.max(0, cloakTimer - dt);
      if (cloakTimer <= 0) decoyMeshes.forEach((d) => (d.visible = false));
      shieldWallTimer = Math.max(0, shieldWallTimer - dt);
      if (shieldWallTimer <= 0) holoShield.visible = false;
      orbitalTimer = Math.max(0, orbitalTimer - dt);
      if (orbitalTimer > 0) {
        hp = Math.min(hero.maxHp, hp + 20 * dt);
        shield = Math.min(hero.maxShield, shield + 30 * dt);
      }
      droneTimer = Math.max(0, droneTimer - dt);
      if (droneTimer <= 0) droneMesh.visible = false;
      vortexTimer = Math.max(0, vortexTimer - dt);
      if (vortexTimer <= 0) vortexMesh.visible = false;

      if (hitFlashTimer > 0) {
        hitFlashTimer -= dt;
        if (hitFlashTimer <= 0) hitFlash = 0;
      }
      damageFlash = Math.max(0, damageFlash - dt * 2.2);

      // Rift dynamic arena cycle
      riftTimer -= dt;
      if (riftTimer <= 0) {
        riftActive = !riftActive;
        riftTimer = riftActive ? 16 : 30;
        playSfx("rift");
        activeBuff = riftActive ? "RIFT WAVE: LOW GRAVITY!" : "";
      }

      // Sky & shifting pillars animation
      const targetBg = riftActive ? riftSky : normalSky;
      (scene.background as THREE.Color).lerp(targetBg, dt * 1.6);
      fog.color.copy(scene.background as THREE.Color);
      skyRing.rotation.z += dt * (riftActive ? 1.1 : 0.25);

      riftPillars.forEach((rp, idx) => {
        const waveY = riftActive
          ? rp.baseH / 2 + Math.sin(totalTime * 1.8 + idx * 1.6) * 1.4
          : rp.baseH / 2 - (idx === 0 ? 0 : 1.1);
        rp.mesh.position.y += (waveY - rp.mesh.position.y) * dt * 2.5;
      });

      // Player Movement (active even slightly before lock for smooth feel)
      const moveSpeed = hero.moveSpeed * (keys.has("ShiftLeft") ? 1.32 : 1.0);
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;

      camera.getWorldDirection(forwardVec);
      forwardVec.y = 0;
      if (forwardVec.lengthSq() > 0.001) forwardVec.normalize();
      rightVec.crossVectors(forwardVec, THREE.Object3D.DEFAULT_UP).normalize();

      const wish = new THREE.Vector3();
      if (pointerLocked) {
        if (keys.has("KeyW") || keys.has("ArrowUp")) wish.add(forwardVec);
        if (keys.has("KeyS") || keys.has("ArrowDown")) wish.sub(forwardVec);
        if (keys.has("KeyD") || keys.has("ArrowRight")) wish.add(rightVec);
        if (keys.has("KeyA") || keys.has("ArrowLeft")) wish.sub(rightVec);
      }
      if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(moveSpeed);

      const nextX = playerPos.x + wish.x * dt;
      const nextZ = playerPos.z + wish.z * dt;

      let canX = Math.abs(nextX) < ARENA_HALF - PLAYER_RADIUS;
      let canZ = Math.abs(nextZ) < ARENA_HALF - PLAYER_RADIUS;
      for (const c of colliders) {
        if (
          nextX > c.minX - PLAYER_RADIUS &&
          nextX < c.maxX + PLAYER_RADIUS &&
          playerPos.z > c.minZ - PLAYER_RADIUS &&
          playerPos.z < c.maxZ + PLAYER_RADIUS &&
          playerPos.y - EYE_HEIGHT < c.topY - 0.3
        ) {
          canX = false;
        }
        if (
          playerPos.x > c.minX - PLAYER_RADIUS &&
          playerPos.x < c.maxX + PLAYER_RADIUS &&
          nextZ > c.minZ - PLAYER_RADIUS &&
          nextZ < c.maxZ + PLAYER_RADIUS &&
          playerPos.y - EYE_HEIGHT < c.topY - 0.3
        ) {
          canZ = false;
        }
      }
      if (canX) playerPos.x = nextX;
      if (canZ) playerPos.z = nextZ;

      // Gravity & Jump (Low Gravity during Rift!)
      const gravity = riftActive ? 11.5 : 27;
      if (pointerLocked && keys.has("Space") && grounded) {
        playerVel.y = riftActive ? 11.8 : 9.8;
        grounded = false;
      }
      playerVel.y -= gravity * dt;
      playerPos.y += playerVel.y * dt;
      if (playerPos.y <= EYE_HEIGHT) {
        playerPos.y = EYE_HEIGHT;
        playerVel.y = 0;
        grounded = true;
      }

      camera.position.copy(playerPos);
      heroGlowLight.position.copy(playerPos).add(new THREE.Vector3(0, 0.5, 0));

      // Save Kronos rewind snapshot
      historySampleTimer += dt;
      if (historySampleTimer >= 0.25) {
        historySampleTimer = 0;
        rewindHistory.push({ pos: playerPos.clone(), hp, shield });
        if (rewindHistory.length > 12) rewindHistory.shift();
      }

      // Passive shield regen
      if (shield < hero.maxShield && damageFlash <= 0.01) {
        shield = Math.min(hero.maxShield, shield + 3.5 * dt);
      }

      // Weapon bob, recoil & reload
      if (wish.lengthSq() > 0.1 && grounded) {
        walkTime += dt * 10;
      }
      recoil *= 0.82;
      if (reloading) {
        reloadTimer -= dt;
        if (reloadTimer <= 0) {
          reloading = false;
          ammo = hero.weapon.magSize;
        }
      }
      weaponGroup.position.set(
        0.32 + Math.sin(walkTime) * 0.012,
        -0.24 + Math.abs(Math.cos(walkTime)) * 0.012 - (reloading ? 0.1 : 0),
        -0.52 + recoil
      );
      weaponGroup.rotation.x = recoil * 1.4 - (reloading ? 0.45 : 0);
      coreMesh.rotation.z += dt * 1.8;

      if (muzzleFlashTimer > 0) {
        muzzleFlashTimer -= dt;
        (muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 0.92;
        muzzleFlashMesh.rotation.z += 1.2;
        muzzleLight.intensity = 6;
      } else {
        (muzzleFlashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
        muzzleLight.intensity = 0;
      }

      // Shooting & burst handling
      fireCd = Math.max(0, fireCd - dt);
      if (burstRemaining > 0) {
        burstTimer -= dt;
        if (burstTimer <= 0) {
          fireOnce();
          burstRemaining--;
          burstTimer = 0.075;
        }
      } else if (pointerLocked && mouseDown && fireCd <= 0 && !reloading) {
        fireOnce();
        fireCd = hero.weapon.fireRateMs / 1000;
        if (hero.weapon.burstCount > 1) {
          burstRemaining = hero.weapon.burstCount - 1;
          burstTimer = 0.075;
        }
      }

      // Volt Auto-Turret Drone AI
      if (droneTimer > 0) {
        droneMesh.position.set(
          playerPos.x + Math.cos(totalTime * 2.2) * 2.2,
          playerPos.y + 0.7 + Math.sin(totalTime * 4) * 0.2,
          playerPos.z + Math.sin(totalTime * 2.2) * 2.2
        );
        droneHalo.rotation.z += dt * 5;
        droneShotCd -= dt;
        if (droneShotCd <= 0) {
          const target = bots.find((b) => b.alive && b.pos.distanceTo(droneMesh.position) < 26);
          if (target) {
            droneShotCd = 0.42;
            const aim = target.pos.clone().add(new THREE.Vector3(0, 1.3, 0));
            spawnTracer(droneMesh.position.clone(), aim, "#34d399");
            damageBot(target, 16, false, aim);
          }
        }
      }

      // Lyra Gravity Vortex pull
      if (vortexTimer > 0) {
        vortexMesh.rotation.y += dt * 4;
        vortexMesh.rotation.x += dt * 2.5;
        bots.forEach((b) => {
          if (!b.alive) return;
          const pull = vortexPos.clone().sub(b.pos);
          pull.y = 0;
          const d = pull.length();
          if (d < 18 && d > 0.8) {
            b.pos.addScaledVector(pull.normalize(), dt * 7.5);
            b.hp -= 16 * dt;
            if (b.hp <= 0) {
              damageBot(b, 5, false, b.pos.clone().add(new THREE.Vector3(0, 1.2, 0)));
            }
          }
        });
      }

      // Bots AI & Rendering
      bots.forEach((b) => {
        if (!b.alive) {
          b.respawnTimer -= dt;
          if (b.respawnTimer <= 0) {
            b.alive = true;
            b.hp = b.maxHp;
            const sp = spawnPoints[Math.floor(Math.random() * spawnPoints.length)];
            b.pos.set(sp[0], 0, sp[1]);
            b.vel.set(0, 0, 0);
            b.group.visible = true;
          }
          return;
        }

        b.frozenTimer = Math.max(0, b.frozenTimer - dt);
        b.slowTimer = Math.max(0, b.slowTimer - dt);
        b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
        b.freezeShell.visible = b.frozenTimer > 0;

        const bodyMat = b.bodyMesh.material as THREE.MeshStandardMaterial;
        if (b.hitFlashTimer > 0) {
          bodyMat.emissive.setHex(0xffffff);
          bodyMat.emissiveIntensity = 1.6;
        } else if (thermalTimer > 0) {
          bodyMat.emissive.setHex(0xfbbf24);
          bodyMat.emissiveIntensity = 1.4;
        } else if (b.slowTimer > 0) {
          bodyMat.emissive.setHex(0x06b6d4);
          bodyMat.emissiveIntensity = 1.0;
        } else {
          bodyMat.emissive.setHex(0x3b0764);
          bodyMat.emissiveIntensity = 0.4;
        }

        // Apply knockback velocity
        b.pos.addScaledVector(b.vel, dt);
        b.vel.multiplyScalar(0.86);

        if (b.frozenTimer <= 0 && pointerLocked) {
          const toPlayer = playerPos.clone().sub(b.pos);
          toPlayer.y = 0;
          const dist = toPlayer.length();
          const dir = dist > 0.1 ? toPlayer.clone().normalize() : new THREE.Vector3(0, 0, 1);
          const strafe = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(b.strafeDir);

          b.strafeTimer -= dt;
          if (b.strafeTimer <= 0) {
            b.strafeDir *= -1;
            b.strafeTimer = 1.1 + Math.random() * 1.4;
          }

          const spd = (b.slowTimer > 0 ? 1.8 : 4.2);
          const advance = dist > 13 ? 0.85 : dist < 7 ? -0.6 : 0;
          b.pos.addScaledVector(dir, advance * spd * dt);
          b.pos.addScaledVector(strafe, spd * 0.72 * dt);

          // Bot shooting
          b.shootCd -= dt;
          if (b.shootCd <= 0 && cloakTimer <= 0 && dist < 34) {
            b.shootCd = (b.slowTimer > 0 ? 2.8 : 1.5) + Math.random() * 1.0;
            const origin = b.pos.clone().add(new THREE.Vector3(0, 1.45, 0));
            const aimTarget = playerPos.clone().add(
              new THREE.Vector3((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.1)
            );
            const boltVel = aimTarget.sub(origin).normalize().multiplyScalar(28);
            const boltMesh = new THREE.Mesh(
              new THREE.SphereGeometry(0.14, 8, 8),
              new THREE.MeshBasicMaterial({ color: 0xf43f5e })
            );
            boltMesh.position.copy(origin);
            scene.add(boltMesh);
            enemyBolts.push({ mesh: boltMesh, pos: origin, vel: boltVel, life: 2.2 });
          }
        }

        b.pos.x = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, b.pos.x));
        b.pos.z = Math.max(-ARENA_HALF + 2, Math.min(ARENA_HALF - 2, b.pos.z));
        b.group.position.set(b.pos.x, b.pos.y, b.pos.z);
        b.group.lookAt(playerPos.x, 0, playerPos.z);

        // Update HP bar
        const ratio = Math.max(0.01, b.hp / b.maxHp);
        b.hpBarFill.scale.x = ratio;
        b.hpBarFill.position.x = -(1.04 * (1 - ratio)) / 2;
      });

      // Enemy bolts update
      for (let i = enemyBolts.length - 1; i >= 0; i--) {
        const bolt = enemyBolts[i];
        bolt.life -= dt;
        bolt.pos.addScaledVector(bolt.vel, dt);
        bolt.mesh.position.copy(bolt.pos);

        // Check Titan shield block
        if (holoShield.visible && bolt.pos.distanceTo(holoShield.position) < 2.2) {
          spawnParticles(bolt.pos, 0xf59e0b, 6, 4);
          scene.remove(bolt.mesh);
          enemyBolts.splice(i, 1);
          continue;
        }

        // Check player hit
        if (bolt.pos.distanceTo(playerPos) < 1.05) {
          if (orbitalTimer <= 0 && cloakTimer <= 0) {
            const dmg = 11;
            if (shield > 0) {
              const absorbed = Math.min(shield, dmg);
              shield -= absorbed;
              hp -= dmg - absorbed;
            } else {
              hp -= dmg;
            }
            damageFlash = 0.75;
            playSfx("hurt");
            if (hp <= 0) {
              deaths++;
              streak = 0;
              hp = hero.maxHp;
              shield = hero.maxShield;
              ammo = hero.weapon.magSize;
              playerPos.set(0, EYE_HEIGHT, 21);
              addKillFeed(`RESPAWN • ${hero.name}`, false);
            }
          }
          scene.remove(bolt.mesh);
          enemyBolts.splice(i, 1);
          continue;
        }

        if (bolt.life <= 0 || Math.abs(bolt.pos.x) > ARENA_HALF || Math.abs(bolt.pos.z) > ARENA_HALF) {
          scene.remove(bolt.mesh);
          enemyBolts.splice(i, 1);
        }
      }

      // Update tracers
      for (let i = tracers.length - 1; i >= 0; i--) {
        const tr = tracers[i];
        tr.life += dt;
        (tr.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, 1 - tr.life / tr.maxLife);
        if (tr.life >= tr.maxLife) {
          scene.remove(tr.line);
          tr.line.geometry.dispose();
          (tr.line.material as THREE.Material).dispose();
          tracers.splice(i, 1);
        }
      }

      // Update particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        pt.vel.y -= 18 * dt;
        pt.mesh.position.addScaledVector(pt.vel, dt);
        if (pt.life >= pt.maxLife) {
          scene.remove(pt.mesh);
          particles.splice(i, 1);
        }
      }

      renderer.render(scene, camera);

      // Emit throttled HUD snapshot (~15 Hz)
      hudEmitTimer += dt;
      if (hudEmitTimer >= 0.065) {
        hudEmitTimer = 0;
        const blips = bots
          .filter((b) => b.alive)
          .map((b) => ({
            x: (b.pos.x - playerPos.x) / (ARENA_HALF * 1.4),
            z: (b.pos.z - playerPos.z) / (ARENA_HALF * 1.4),
            scanned: thermalTimer > 0,
          }));
        onHudUpdateRef.current({
          hp: Math.max(0, Math.round(hp)),
          maxHp: hero.maxHp,
          shield: Math.max(0, Math.round(shield)),
          maxShield: hero.maxShield,
          ammo,
          magSize: hero.weapon.magSize,
          reloading,
          kills,
          deaths,
          headshots,
          score,
          streak,
          qCd: Math.max(0, qCd),
          qMax: hero.abilities.q.cooldownSec,
          eCd: Math.max(0, eCd),
          eMax: hero.abilities.e.cooldownSec,
          xCd: Math.max(0, xCd),
          xMax: hero.abilities.x.cooldownSec,
          pointerLocked,
          riftActive,
          riftTimer: Math.max(0, Math.ceil(riftTimer)),
          activeBuff:
            cloakTimer > 0
              ? "CLOAK ACTIVE"
              : orbitalTimer > 0
              ? "ORBITAL SHIELD"
              : thermalTimer > 0
              ? "THERMAL SCAN"
              : droneTimer > 0
              ? "DRONE ACTIVE"
              : vortexTimer > 0
              ? "GRAVITY VORTEX"
              : riftActive
              ? "LOW GRAVITY RIFT"
              : activeBuff && hitFlashTimer > 0
              ? activeBuff
              : "",
          hitFlash,
          damageFlash,
          killFeed,
          radarBlips: blips,
        });
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      renderer.domElement.removeEventListener("mousedown", onMouseDown);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock?.();
      }
      renderer.dispose();
    };
  }, [heroId, restartNonce]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-crosshair select-none bg-[#070d1e]"
    />
  );
}
