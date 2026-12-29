import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TacticalAudio } from './audio';
import {
  BOT_NAMES,
  CHARACTERS,
  getCharacter,
  getGameModeDef,
  getMapDef,
  WEAPONS,
  WORLD_HALF,
} from './catalog';
import { buildCargoPlane, buildCharacterRig, buildSupplyDropMesh, buildVehicleMesh, type CharacterRig, type VehicleRig } from './models';
import { getTerrainHeight, getWalkableHeight, getZoneName, isWaterAt } from './terrain';
import { createProceduralTextures, type MaterialTextures } from './textures';
import type {
  AppScreen,
  BackpackState,
  GameModeId,
  HudSnapshot,
  KillFeedEntry,
  MapId,
  MatchStage,
  MinimapBlip,
  PlayerProgress,
  SettingsState,
  WeaponId,
  WeaponSkinId,
  WeaponSlotState,
} from './types';
import { buildIslandWorld, type BuiltWorld } from './world';

interface Combatant {
  id: number;
  name: string;
  teamId: number;
  isPlayer: boolean;
  isAlly: boolean;
  rig: CharacterRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  hp: number;
  maxHp: number;
  armorLevel: number;
  armorDurability: number;
  alive: boolean;
  weaponId: WeaponId;
  stage: MatchStage;
  muzzleTimer: number;
  fireCooldown: number;
  // AI fields
  aiTargetX: number;
  aiTargetZ: number;
  aiThinkTimer: number;
  aiTargetId: number | null;
  aiStrafeDir: number;
  aiSpeed: number;
  skill: number;
  eliminatedAt: number;
}

interface LootEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  kind: 'weapon' | 'medkit' | 'bandage' | 'energy' | 'armor' | 'helmet' | 'ammo' | 'grenade';
  weaponId?: WeaponId;
  level?: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface VehicleEntity {
  id: number;
  kind: 'jeep' | 'buggy';
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  fuel: number;
}

interface SupplyDropEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  landed: boolean;
  opened: boolean;
  mesh: THREE.Group;
  chute: THREE.Group;
  smoke: THREE.Mesh;
}

interface TracerVfx {
  line: THREE.Line;
  ttl: number;
}

interface SparkVfx {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  ttl: number;
}

interface GrenadeEntity {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
}

interface ZonePhase {
  wait: number;
  shrink: number;
  radius: number;
  dps: number;
}

const ZONE_PHASES: ZonePhase[] = [
  { wait: 22, shrink: 28, radius: 175, dps: 2.2 },
  { wait: 18, shrink: 24, radius: 112, dps: 4.5 },
  { wait: 15, shrink: 20, radius: 64, dps: 8.0 },
  { wait: 12, shrink: 18, radius: 28, dps: 13.0 },
  { wait: 10, shrink: 16, radius: 4, dps: 22.0 },
];

export interface InputState {
  moveX: number;
  moveZ: number;
  fireHeld: boolean;
  aimHeld: boolean;
  sprintHeld: boolean;
}

const _tmpV1 = new THREE.Vector3();
const _tmpV2 = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class BattleRoyaleEngine {
  private container: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private onMatchEnd: (res: {
    won: boolean;
    rank: number;
    totalPlayers: number;
    kills: number;
    damage: number;
    isTraining: boolean;
  }) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmrem: THREE.PMREMGenerator;
  private textures: MaterialTextures;
  private audio = new TacticalAudio();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private fog: THREE.FogExp2;

  private world: BuiltWorld | null = null;
  private actorsGroup = new THREE.Group();
  private lootGroup = new THREE.Group();
  private vehicleGroup = new THREE.Group();
  private vfxGroup = new THREE.Group();
  private planeMesh: THREE.Group;
  private zoneWallMesh: THREE.Mesh;
  private rainPoints: THREE.Points;

  private combatants: Combatant[] = [];
  private lootItems: LootEntity[] = [];
  private vehicles: VehicleEntity[] = [];
  private supplyDrops: SupplyDropEntity[] = [];
  private tracers: TracerVfx[] = [];
  private sparks: SparkVfx[] = [];
  private grenades: GrenadeEntity[] = [];
  private killFeed: KillFeedEntry[] = [];
  private nextFeedId = 1;
  private nextEntityId = 1;

  private screen: AppScreen = 'menu';
  private stage: MatchStage = 'plane';
  private mode: GameModeId = 'solo';
  private mapId: MapId = 'solaris';
  private settings: SettingsState;
  private playerCharId = 'kael';
  private playerSkinId = 'kael_default';
  private playerWeaponSkin: WeaponSkinId = 'standard';

  private input: InputState = { moveX: 0, moveZ: 0, fireHeld: false, aimHeld: false, sprintHeld: false };
  private keys = new Set<string>();
  private cameraYaw = 0;
  private cameraPitch = 0.22;
  private currentCamPos = new THREE.Vector3(0, 12, 24);
  private currentLookAt = new THREE.Vector3(0, 2, 0);

  // Player match state
  private playerHealth = 100;
  private playerMaxHealth = 100;
  private playerEnergy = 35;
  private playerMaxEnergy = 100;
  private playerKills = 0;
  private playerDamage = 0;
  private playerRank = 50;
  private playerWeapons: [WeaponSlotState | null, WeaponSlotState | null, WeaponSlotState | null] = [null, null, null];
  private activeSlot = 0;
  private backpack: BackpackState = {
    medkits: 1,
    bandages: 2,
    energyDrinks: 1,
    grenades: 2,
    armorLevel: 0,
    armorDurability: 0,
    helmetLevel: 0,
    ammoPack: 90,
  };
  private isCrouching = false;
  private isReloading = false;
  private reloadTimer = 0;
  private healingTimer = 0;
  private healingTotal = 0;
  private healingKind: 'medkit' | 'bandage' | 'energy' | null = null;
  private activeVehicle: VehicleEntity | null = null;
  private stepTimer = 0;
  private trainingHits = 0;
  private lastRewards = { coinsEarned: 0, xpEarned: 0 };

  // Match timing & zone
  private matchSeconds = 0;
  private clockTime = 0;
  private timeOfDay = 12;
  private planeProgress = 0;
  private supplyTimer = 28;
  private zonePhaseIdx = 0;
  private zoneTimer = 22;
  private zoneShrinking = false;
  private zoneCenterX = 0;
  private zoneCenterZ = 0;
  private zoneRadius = 260;
  private startZoneCenterX = 0;
  private startZoneCenterZ = 0;
  private startZoneRadius = 260;
  private nextZoneCenterX = 0;
  private nextZoneCenterZ = 0;
  private nextZoneRadius = 175;
  private totalPlayers = 50;

  // VFX timers
  private hitMarker = 0;
  private damageFlash = 0;
  private zoneFlash = 0;
  private killBanner: string | null = null;
  private killBannerTimer = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private menuOrbitAngle = 0;
  private hudEmitAccum = 0;
  private lastFrameTime = 0;
  private frameId = 0;
  private disposed = false;

  // Showcase character in main menu
  private showcaseRig: CharacterRig | null = null;
  private showcasePodium = new THREE.Group();

  // Shared tracer & spark geometries
  private sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  private sparkMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
  private bloodMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  // Pre-bound listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    initialProgress: PlayerProgress,
    onHud: (snap: HudSnapshot) => void,
    onMatchEnd: BattleRoyaleEngine['onMatchEnd'],
  ) {
    this.container = container;
    this.onHud = onHud;
    this.onMatchEnd = onMatchEnd;
    this.settings = { ...initialProgress.settings };
    this.mode = initialProgress.selectedMode;
    this.mapId = initialProgress.selectedMap;
    this.playerCharId = initialProgress.selectedCharacterId;
    this.playerSkinId = initialProgress.selectedSkinByChar[this.playerCharId];
    this.playerWeaponSkin = initialProgress.selectedWeaponSkin;

    this.audio.setMuted(this.settings.muted);
    this.audio.setMusicEnabled(this.settings.musicEnabled);

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.settings.graphics !== 'eco',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.applyQualitySettings();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#78b4d8');
    this.fog = new THREE.FogExp2('#78b4d8', 0.0024);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      1400,
    );

    // Mandatory studio environment map for crisp metallic reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());

    // Balanced 3-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight('#a5d8ff', '#4b5b3b', 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d6', 2.0);
    this.sunLight.position.set(110, 150, 75);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.graphics !== 'eco';
    this.sunLight.shadow.mapSize.set(
      this.settings.graphics === 'high' ? 1024 : 512,
      this.settings.graphics === 'high' ? 1024 : 512,
    );
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 360;
    const d = 120;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight('#8ecae6', 0.52);
    this.rimLight.position.set(-90, 60, -100);
    this.scene.add(this.rimLight);

    this.scene.add(this.actorsGroup, this.lootGroup, this.vehicleGroup, this.vfxGroup);

    // Cargo plane
    this.planeMesh = buildCargoPlane();
    this.planeMesh.visible = false;
    this.scene.add(this.planeMesh);

    // Translucent shrinking storm cylinder wall
    this.zoneWallMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1, 1, 90, 48, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.zoneWallMesh.visible = false;
    this.scene.add(this.zoneWallMesh);

    // Rain particle system
    const rainCount = this.isSoftwareGl ? 320 : 900;
    const rainPos = new Float32Array(rainCount * 3);
    for (let i = 0; i < rainCount; i++) {
      rainPos[i * 3] = (Math.random() - 0.5) * 90;
      rainPos[i * 3 + 1] = Math.random() * 48;
      rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
    this.rainPoints = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({ color: '#dbeafe', size: 0.28, transparent: true, opacity: 0.65 }),
    );
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Build podium for main menu live character showcase
    const podMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.1, 2.4, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.65 }),
    );
    const podRing = new THREE.Mesh(
      new THREE.RingGeometry(1.85, 2.02, 32),
      new THREE.MeshBasicMaterial({ color: '#f5a623', side: THREE.DoubleSide }),
    );
    podRing.rotation.x = -Math.PI / 2;
    podRing.position.y = 0.24;
    this.showcasePodium.add(podMesh, podRing);
    this.scene.add(this.showcasePodium);

    // Build initial world & showcase
    this.rebuildWorld(false);
    this.updateShowcaseCharacter();
    this.applyEnvironment();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.handleResizeBound = () => this.onResize();
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handleContextLostBound = (e) => {
      e.preventDefault();
    };
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);

    this.lastFrameTime = performance.now();
    this.emitHud();
    this.startLoop();
  }

  private applyQualitySettings(): void {
    const q = this.settings.graphics;
    const maxDpr = this.isSoftwareGl ? 1 : q === 'high' ? 2 : q === 'balanced' ? 1.5 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && q !== 'eco';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    if (this.sunLight) {
      this.sunLight.castShadow = !this.isSoftwareGl && q !== 'eco';
    }
  }

  private onResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private onKeyDown(e: KeyboardEvent): void {
    this.keys.add(e.code);
    if (this.screen !== 'playing') return;

    if (e.code === 'Space') {
      if (this.stage === 'plane') this.ejectFromPlane();
      else if (this.stage === 'freefall') this.deployParachute();
      else this.tryJump();
    } else if (e.code === 'KeyC') {
      this.toggleCrouch();
    } else if (e.code === 'KeyR') {
      this.startReload();
    } else if (e.code === 'Digit1') {
      this.switchWeaponSlot(0);
    } else if (e.code === 'Digit2') {
      this.switchWeaponSlot(1);
    } else if (e.code === 'Digit3') {
      this.switchWeaponSlot(2);
    } else if (e.code === 'KeyQ') {
      this.cycleWeapon();
    } else if (e.code === 'KeyF' || e.code === 'KeyE') {
      this.interact();
    } else if (e.code === 'KeyG') {
      this.throwGrenade();
    } else if (e.code === 'KeyH') {
      this.useBestHeal();
    } else if (e.code === 'Escape') {
      this.setScreen('paused');
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private rebuildWorld(isTraining: boolean): void {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
      this.world = null;
    }
    this.world = buildIslandWorld(
      this.mapId,
      this.textures,
      isTraining,
      this.settings.graphics === 'eco' || this.isSoftwareGl,
    );
    this.scene.add(this.world.group);
    this.positionShowcasePodium();
  }

  private positionShowcasePodium(): void {
    const px = -24;
    const pz = -18;
    const py = getWalkableHeight(px, pz, this.mapId);
    this.showcasePodium.position.set(px, py + 0.15, pz);
  }

  public updateShowcaseCharacter(): void {
    if (this.showcaseRig) {
      this.showcasePodium.remove(this.showcaseRig.root);
      this.showcaseRig = null;
    }
    this.showcaseRig = buildCharacterRig(
      this.playerCharId,
      this.playerSkinId,
      true,
      true,
      this.textures.contactShadow,
    );
    this.showcaseRig.setWeapon('raptor_ar', this.playerWeaponSkin);
    this.showcaseRig.root.position.set(0, 0.24, 0);
    this.showcasePodium.add(this.showcaseRig.root);
  }

  public syncFromProgress(progress: PlayerProgress): void {
    const mapChanged = progress.selectedMap !== this.mapId;
    const charChanged =
      progress.selectedCharacterId !== this.playerCharId ||
      progress.selectedSkinByChar[progress.selectedCharacterId] !== this.playerSkinId ||
      progress.selectedWeaponSkin !== this.playerWeaponSkin;

    this.settings = { ...progress.settings };
    this.mode = progress.selectedMode;
    this.mapId = progress.selectedMap;
    this.playerCharId = progress.selectedCharacterId;
    this.playerSkinId = progress.selectedSkinByChar[this.playerCharId];
    this.playerWeaponSkin = progress.selectedWeaponSkin;

    this.audio.setMuted(this.settings.muted);
    this.audio.setMusicEnabled(this.settings.musicEnabled);
    this.applyQualitySettings();
    this.applyEnvironment();

    if (mapChanged && this.screen === 'menu') {
      this.rebuildWorld(false);
    }
    if (charChanged) {
      this.updateShowcaseCharacter();
    }
    this.emitHud();
  }

  public setInput(partial: Partial<InputState>): void {
    Object.assign(this.input, partial);
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.screen !== 'playing') return;
    const sens = 0.0042 * this.settings.sensitivity;
    this.cameraYaw -= dx * sens;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + dy * sens, -0.35, 0.85);
  }

  public setScreen(screen: AppScreen): void {
    this.screen = screen;
    if (screen === 'menu') {
      this.audio.stopMusic();
      this.showcasePodium.visible = true;
      this.planeMesh.visible = false;
      this.zoneWallMesh.visible = false;
      this.updateShowcaseCharacter();
    } else if (screen === 'playing') {
      this.audio.unlock();
      if (this.settings.musicEnabled) this.audio.startMusic();
    } else if (screen === 'paused') {
      this.input.fireHeld = false;
    }
    this.emitHud();
  }

  public startMatch(modeOverride?: GameModeId, mapOverride?: MapId): void {
    this.audio.unlock();
    if (modeOverride) this.mode = modeOverride;
    if (mapOverride) this.mapId = mapOverride;

    const modeDef = getGameModeDef(this.mode);
    const isTraining = this.mode === 'training';
    this.totalPlayers = modeDef.players;

    // Clear old entities
    this.clearMatchEntities();
    this.rebuildWorld(isTraining);
    this.showcasePodium.visible = false;

    // Spawn loot crates across island
    if (this.world) {
      for (const ls of this.world.lootSpawns) {
        this.spawnLoot(ls.x, ls.y, ls.z, ls.kind, ls.weaponId, ls.level);
      }
      // Spawn vehicles
      for (const vs of this.world.vehicleSpawns) {
        const rig = buildVehicleMesh(vs.kind, vs.color);
        const gy = getWalkableHeight(vs.x, vs.z, this.mapId);
        rig.root.position.set(vs.x, gy, vs.z);
        rig.root.rotation.y = vs.yaw;
        this.vehicleGroup.add(rig.root);
        this.vehicles.push({
          id: this.nextEntityId++,
          kind: vs.kind,
          rig,
          x: vs.x,
          y: gy,
          z: vs.z,
          yaw: vs.yaw,
          speed: 0,
          fuel: 100,
        });
      }
    }

    // Reset player state
    this.playerHealth = 100;
    this.playerMaxHealth = 100;
    this.playerEnergy = isTraining ? 100 : 35;
    this.playerKills = 0;
    this.playerDamage = 0;
    this.playerRank = this.totalPlayers;
    this.trainingHits = 0;
    this.matchSeconds = 0;
    this.lastRewards = { coinsEarned: 0, xpEarned: 0 };
    this.isCrouching = false;
    this.isReloading = false;
    this.reloadTimer = 0;
    this.healingTimer = 0;
    this.healingKind = null;
    this.activeVehicle = null;
    this.killFeed = [];
    this.killBanner = null;
    this.hitMarker = 0;
    this.damageFlash = 0;
    this.zoneFlash = 0;

    this.playerWeapons = [
      { id: isTraining ? 'raptor_ar' : 'viper9', ammoInMag: isTraining ? 30 : 15, reserveAmmo: isTraining ? 999 : 45 },
      isTraining ? { id: 'falcon_dmr', ammoInMag: 10, reserveAmmo: 999 } : null,
      null,
    ];
    this.activeSlot = 0;
    this.backpack = {
      medkits: isTraining ? 5 : 1,
      bandages: isTraining ? 5 : 2,
      energyDrinks: isTraining ? 5 : 1,
      grenades: isTraining ? 10 : 2,
      armorLevel: isTraining ? 2 : 0,
      armorDurability: isTraining ? 100 : 0,
      helmetLevel: isTraining ? 2 : 0,
      ammoPack: isTraining ? 999 : 90,
    };

    // Spawn player combatant
    const playerRig = buildCharacterRig(
      this.playerCharId,
      this.playerSkinId,
      true,
      true,
      this.textures.contactShadow,
    );
    playerRig.setWeapon(this.playerWeapons[0]!.id, this.playerWeaponSkin);
    playerRig.setArmorLevel(this.backpack.armorLevel);
    this.actorsGroup.add(playerRig.root);

    const startX = isTraining ? 0 : -140;
    const startZ = isTraining ? 18 : -110;
    const startY = isTraining ? getWalkableHeight(startX, startZ, this.mapId) : 108;
    const player: Combatant = {
      id: 0,
      name: getCharacter(this.playerCharId).name,
      teamId: 0,
      isPlayer: true,
      isAlly: true,
      rig: playerRig,
      x: startX,
      y: startY,
      z: startZ,
      vy: 0,
      yaw: isTraining ? Math.PI : 0.78,
      hp: 100,
      maxHp: 100,
      armorLevel: this.backpack.armorLevel,
      armorDurability: this.backpack.armorDurability,
      alive: true,
      weaponId: this.playerWeapons[0]!.id,
      stage: isTraining ? 'combat' : 'plane',
      muzzleTimer: 0,
      fireCooldown: 0,
      aiTargetX: 0,
      aiTargetZ: 0,
      aiThinkTimer: 0,
      aiTargetId: null,
      aiStrafeDir: 1,
      aiSpeed: 7,
      skill: 1,
      eliminatedAt: 0,
    };
    this.combatants.push(player);
    this.stage = player.stage;
    this.cameraYaw = player.yaw;
    this.cameraPitch = 0.2;

    // Spawn AI bots & allies
    if (!isTraining) {
      const botPool: WeaponId[] = ['viper9', 'raptor_ar', 'jackal_smg', 'titan12', 'falcon_dmr'];
      for (let i = 1; i < this.totalPlayers; i++) {
        const isAlly = i < modeDef.teamSize;
        const teamId = isAlly ? 0 : Math.floor(i / Math.max(1, modeDef.teamSize));
        const charDef = CHARACTERS[i % CHARACTERS.length];
        const skinDef = charDef.skins[i % charDef.skins.length];
        const rig = buildCharacterRig(charDef.id, skinDef.id, isAlly, false, this.textures.contactShadow);
        const wid = botPool[i % botPool.length];
        rig.setWeapon(wid, 'standard');
        this.actorsGroup.add(rig.root);

        // Scatter bots around POIs & open fields (some parachute in!)
        const angle = (i / this.totalPlayers) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
        const rad = 28 + Math.random() * (WORLD_HALF - 65);
        const bx = isAlly ? -10 + (Math.random() - 0.5) * 18 : Math.cos(angle) * rad;
        const bz = isAlly ? -8 + (Math.random() - 0.5) * 18 : Math.sin(angle) * rad;
        const gy = getWalkableHeight(bx, bz, this.mapId);
        const isAirDropBot = i <= 14;
        const by = isAirDropBot ? 55 + Math.random() * 45 : Math.max(1.2, gy);

        this.combatants.push({
          id: i,
          name: isAlly ? `${charDef.name} (Ally)` : BOT_NAMES[(i - 1) % BOT_NAMES.length],
          teamId,
          isPlayer: false,
          isAlly,
          rig,
          x: bx,
          y: by,
          z: bz,
          vy: 0,
          yaw: Math.random() * Math.PI * 2,
          hp: 100,
          maxHp: 100,
          armorLevel: Math.random() > 0.65 ? 1 : 0,
          armorDurability: Math.random() > 0.65 ? 60 : 0,
          alive: true,
          weaponId: wid,
          stage: isAirDropBot ? 'parachute' : 'combat',
          muzzleTimer: 0,
          fireCooldown: 0.4 + Math.random() * 0.9,
          aiTargetX: (Math.random() - 0.5) * 160,
          aiTargetZ: (Math.random() - 0.5) * 160,
          aiThinkTimer: Math.random() * 1.5,
          aiTargetId: null,
          aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
          aiSpeed: 4.8 + Math.random() * 2.2,
          skill: (0.45 + Math.random() * 0.45) * modeDef.botDifficulty,
          eliminatedAt: 0,
        });
      }
    }

    // Initialize shrinking zone
    this.zonePhaseIdx = 0;
    this.zoneTimer = ZONE_PHASES[0].wait;
    this.zoneShrinking = false;
    this.zoneCenterX = 0;
    this.zoneCenterZ = 0;
    this.zoneRadius = 250;
    this.startZoneCenterX = 0;
    this.startZoneCenterZ = 0;
    this.startZoneRadius = 250;
    this.nextZoneCenterX = (Math.random() - 0.5) * 95;
    this.nextZoneCenterZ = (Math.random() - 0.5) * 95;
    this.nextZoneRadius = ZONE_PHASES[0].radius;
    this.zoneWallMesh.visible = modeDef.hasZone;
    this.planeMesh.visible = !isTraining;
    this.planeProgress = 0;
    this.supplyTimer = 26;

    this.applyEnvironment();
    this.screen = 'playing';
    if (this.settings.musicEnabled) this.audio.startMusic();
    this.showToast(isTraining ? 'Training Ground ready — test any weapon!' : 'Tap EJECT to drop onto the island');
    this.emitHud();
  }

  private clearMatchEntities(): void {
    this.combatants = [];
    this.lootItems = [];
    this.vehicles = [];
    this.supplyDrops = [];
    this.tracers = [];
    this.sparks = [];
    this.grenades = [];
    this.actorsGroup.clear();
    this.lootGroup.clear();
    this.vehicleGroup.clear();
    this.vfxGroup.clear();
  }

  private spawnLoot(
    x: number,
    y: number,
    z: number,
    kind: LootEntity['kind'],
    weaponId?: WeaponId,
    level?: number,
  ): void {
    const g = new THREE.Group();
    const colorMap: Record<LootEntity['kind'], string> = {
      weapon: weaponId ? WEAPONS[weaponId].color : '#f5a623',
      medkit: '#22c55e',
      bandage: '#86efac',
      energy: '#38bdf8',
      armor: '#64748b',
      helmet: '#94a3b8',
      ammo: '#facc15',
      grenade: '#ef4444',
    };
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.52, 0.72),
      new THREE.MeshStandardMaterial({
        color: colorMap[kind],
        roughness: 0.42,
        metalness: 0.35,
      }),
    );
    crate.position.y = 0.28;
    crate.castShadow = false;
    g.add(crate);

    // Subtle beacon ring so loot reads clearly on mobile
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 16),
      new THREE.MeshBasicMaterial({ color: colorMap[kind], side: THREE.DoubleSide, transparent: true, opacity: 0.72 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    g.add(ring);

    g.position.set(x, y, z);
    this.lootGroup.add(g);
    this.lootItems.push({
      id: this.nextEntityId++,
      x,
      y,
      z,
      kind,
      weaponId,
      level,
      mesh: g,
      collected: false,
    });
  }

  private applyEnvironment(): void {
    const mapDef = getMapDef(this.mapId);
    let hour = 12;
    if (this.settings.timePreset === 'day') hour = 12.5;
    else if (this.settings.timePreset === 'sunset') hour = 17.6;
    else if (this.settings.timePreset === 'night') hour = 1.0;
    else hour = this.timeOfDay;

    const isNight = hour < 5.5 || hour > 19.8;
    const isSunset = (hour >= 16.5 && hour <= 19.8) || (hour >= 5.5 && hour <= 7.2);

    const skyColor = isNight
      ? '#0d192b'
      : isSunset
        ? mapDef.id === 'ironhold'
          ? '#a85a3a'
          : '#d97a48'
        : this.settings.weather === 'rain'
          ? '#4b5b6b'
          : this.settings.weather === 'mist'
            ? '#8ca0ae'
            : '#72b1db';

    this.scene.background = new THREE.Color(skyColor);
    this.fog.color.set(skyColor);
    this.fog.density =
      this.settings.weather === 'mist'
        ? 0.0085
        : this.settings.weather === 'rain'
          ? 0.0058
          : isNight
            ? 0.0052
            : 0.0022;

    if (isNight) {
      this.sunLight.color.set('#a5b4fc');
      this.sunLight.intensity = 0.72;
      this.hemiLight.color.set('#3b4e70');
      this.hemiLight.groundColor.set('#141c24');
      this.hemiLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 0.96;
    } else if (isSunset) {
      this.sunLight.color.set('#ffb470');
      this.sunLight.intensity = 1.75;
      this.hemiLight.color.set('#e8a384');
      this.hemiLight.groundColor.set('#3b3228');
      this.hemiLight.intensity = 0.65;
      this.renderer.toneMappingExposure = 1.04;
    } else {
      this.sunLight.color.set('#fff5dc');
      this.sunLight.intensity = this.settings.weather === 'rain' ? 1.1 : 2.05;
      this.hemiLight.color.set('#b8e2ff');
      this.hemiLight.groundColor.set('#4c5c3e');
      this.hemiLight.intensity = 0.78;
      this.renderer.toneMappingExposure = 1.08;
    }

    this.rainPoints.visible = this.settings.weather === 'rain';

    if (this.world) {
      this.world.cityWindowMat.emissiveIntensity = isNight ? 1.35 : isSunset ? 0.35 : 0.04;
      this.world.lampBulbMat.color.set(isNight ? '#ffdf85' : '#cbd5e1');
    }
    for (const v of this.vehicles) {
      for (const hl of v.rig.headlights) {
        (hl.material as THREE.MeshBasicMaterial).color.set(isNight || isSunset ? '#fef08a' : '#cbd5e1');
      }
    }
  }

  public ejectFromPlane(): void {
    const p = this.combatants[0];
    if (!p || p.stage !== 'plane') return;
    p.stage = 'freefall';
    this.stage = 'freefall';
    p.vy = -12;
    this.showToast('Steer to your drop zone! Open parachute near ground.');
    this.emitHud();
  }

  public deployParachute(): void {
    const p = this.combatants[0];
    if (!p || p.stage !== 'freefall') return;
    p.stage = 'parachute';
    this.stage = 'parachute';
    p.vy = -8.5;
    this.emitHud();
  }

  public tryJump(): void {
    const p = this.combatants[0];
    if (!p || !p.alive || this.activeVehicle || p.stage !== 'combat') return;
    const gy = getWalkableHeight(p.x, p.z, this.mapId);
    if (p.y <= gy + 0.25) {
      p.vy = 8.4;
      this.isCrouching = false;
    }
  }

  public toggleCrouch(): void {
    if (this.activeVehicle || this.stage !== 'combat') return;
    this.isCrouching = !this.isCrouching;
    this.emitHud();
  }

  public switchWeaponSlot(slot: number): void {
    if (slot < 0 || slot > 2) return;
    const ws = this.playerWeapons[slot];
    if (!ws) return;
    this.activeSlot = slot;
    this.isReloading = false;
    this.reloadTimer = 0;
    const p = this.combatants[0];
    if (p) {
      p.weaponId = ws.id;
      p.rig.setWeapon(ws.id, this.playerWeaponSkin);
    }
    this.emitHud();
  }

  public cycleWeapon(): void {
    for (let offset = 1; offset <= 3; offset++) {
      const next = (this.activeSlot + offset) % 3;
      if (this.playerWeapons[next]) {
        this.switchWeaponSlot(next);
        return;
      }
    }
  }

  public startReload(): void {
    const ws = this.playerWeapons[this.activeSlot];
    if (!ws || this.isReloading || this.activeVehicle || this.stage !== 'combat') return;
    const def = WEAPONS[ws.id];
    if (ws.ammoInMag >= def.magSize || ws.reserveAmmo <= 0) return;
    this.isReloading = true;
    this.reloadTimer = def.reloadTime;
    this.audio.playReload();
    this.emitHud();
  }

  public useHeal(kind: 'medkit' | 'bandage' | 'energy'): void {
    if (this.screen !== 'playing' || this.stage !== 'combat' || this.healingKind) return;
    if (kind === 'medkit' && (this.backpack.medkits <= 0 || this.playerHealth >= 100)) return;
    if (kind === 'bandage' && (this.backpack.bandages <= 0 || this.playerHealth >= 100)) return;
    if (kind === 'energy' && (this.backpack.energyDrinks <= 0 || this.playerEnergy >= 100)) return;

    this.healingKind = kind;
    this.healingTotal = kind === 'medkit' ? 2.4 : kind === 'bandage' ? 1.5 : 1.6;
    this.healingTimer = this.healingTotal;
    this.emitHud();
  }

  public useBestHeal(): void {
    if (this.playerHealth < 65 && this.backpack.medkits > 0) this.useHeal('medkit');
    else if (this.playerHealth < 98 && this.backpack.bandages > 0) this.useHeal('bandage');
    else if (this.playerEnergy < 95 && this.backpack.energyDrinks > 0) this.useHeal('energy');
  }

  public throwGrenade(): void {
    const p = this.combatants[0];
    if (!p || !p.alive || this.stage !== 'combat' || this.activeVehicle || this.backpack.grenades <= 0) return;
    this.backpack.grenades -= 1;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#3f523d', roughness: 0.5, metalness: 0.5 }),
    );
    const fx = -Math.sin(this.cameraYaw);
    const fz = -Math.cos(this.cameraYaw);
    const gx = p.x + fx * 0.9;
    const gy = p.y + 1.5;
    const gz = p.z + fz * 0.9;
    mesh.position.set(gx, gy, gz);
    this.vfxGroup.add(mesh);
    this.grenades.push({
      mesh,
      x: gx,
      y: gy,
      z: gz,
      vx: fx * 22,
      vy: 10.5 - this.cameraPitch * 7,
      vz: fz * 22,
      fuse: 2.0,
    });
    this.showToast('Grenade out!');
    this.emitHud();
  }

  public interact(): void {
    const p = this.combatants[0];
    if (!p || !p.alive) return;

    if (this.stage === 'plane') {
      this.ejectFromPlane();
      return;
    }
    if (this.stage === 'freefall') {
      this.deployParachute();
      return;
    }

    // Exit vehicle if driving
    if (this.activeVehicle) {
      p.x = this.activeVehicle.x + Math.cos(this.activeVehicle.yaw) * 2.8;
      p.z = this.activeVehicle.z - Math.sin(this.activeVehicle.yaw) * 2.8;
      p.y = getWalkableHeight(p.x, p.z, this.mapId);
      this.activeVehicle = null;
      this.showToast('Exited vehicle');
      this.emitHud();
      return;
    }

    // Check supply drops
    for (const drop of this.supplyDrops) {
      if (drop.landed && !drop.opened && Math.hypot(drop.x - p.x, drop.z - p.z) < 4.5) {
        drop.opened = true;
        drop.smoke.visible = false;
        this.equipWeapon('phantom_lmg');
        this.backpack.armorLevel = 3;
        this.backpack.armorDurability = 100;
        this.backpack.helmetLevel = 3;
        this.backpack.medkits += 2;
        this.backpack.energyDrinks += 2;
        p.rig.setArmorLevel(3);
        this.audio.playPickup();
        this.showToast('Supply Drop: Phantom LMG + Lv3 Armor!');
        this.emitHud();
        return;
      }
    }

    // Check nearby loot
    for (const item of this.lootItems) {
      if (!item.collected && Math.hypot(item.x - p.x, item.z - p.z) < 3.4) {
        this.pickupLoot(item);
        return;
      }
    }

    // Check nearby vehicle
    for (const v of this.vehicles) {
      if (Math.hypot(v.x - p.x, v.z - p.z) < 4.8) {
        this.activeVehicle = v;
        this.isCrouching = false;
        this.healingKind = null;
        this.showToast(`Driving ${v.kind === 'jeep' ? 'Tactical 4x4' : 'Rapid Buggy'}`);
        this.emitHud();
        return;
      }
    }
  }

  private equipWeapon(wid: WeaponId): void {
    const def = WEAPONS[wid];
    // Fill empty slot first, otherwise replace active slot
    const existing = this.playerWeapons.findIndex((s) => s?.id === wid);
    if (existing !== -1) {
      this.playerWeapons[existing]!.reserveAmmo += def.magSize * 2;
      this.switchWeaponSlot(existing);
      return;
    }
    const empty = this.playerWeapons.findIndex((s) => s === null);
    const targetSlot = empty !== -1 ? empty : this.activeSlot;
    this.playerWeapons[targetSlot] = {
      id: wid,
      ammoInMag: def.magSize,
      reserveAmmo: def.magSize * 3,
    };
    this.switchWeaponSlot(targetSlot);
  }

  private pickupLoot(item: LootEntity): void {
    item.collected = true;
    item.mesh.visible = false;
    this.audio.playPickup();
    const p = this.combatants[0];

    if (item.kind === 'weapon' && item.weaponId) {
      this.equipWeapon(item.weaponId);
      this.showToast(`Picked up ${WEAPONS[item.weaponId].name}`);
    } else if (item.kind === 'medkit') {
      this.backpack.medkits += 1;
      this.showToast('Picked up Medkit');
    } else if (item.kind === 'bandage') {
      this.backpack.bandages += 2;
      this.showToast('Picked up 2x Bandages');
    } else if (item.kind === 'energy') {
      this.backpack.energyDrinks += 1;
      this.showToast('Picked up Energy Drink');
    } else if (item.kind === 'grenade') {
      this.backpack.grenades += 2;
      this.showToast('Picked up 2x Frag Grenades');
    } else if (item.kind === 'ammo') {
      this.backpack.ammoPack += 45;
      for (const s of this.playerWeapons) {
        if (s) s.reserveAmmo += WEAPONS[s.id].magSize;
      }
      this.showToast('Picked up Ammo Pack');
    } else if (item.kind === 'armor') {
      const lv = item.level ?? 1;
      if (lv >= this.backpack.armorLevel) {
        this.backpack.armorLevel = lv;
        this.backpack.armorDurability = 100;
        p?.rig.setArmorLevel(lv);
      }
      this.showToast(`Equipped Lv${this.backpack.armorLevel} Armor Vest`);
    } else if (item.kind === 'helmet') {
      const lv = item.level ?? 1;
      if (lv >= this.backpack.helmetLevel) {
        this.backpack.helmetLevel = lv;
      }
      this.showToast(`Equipped Lv${this.backpack.helmetLevel} Helmet`);
    }
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastText = msg;
    this.toastTimer = 2.6;
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));

      this.update(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    if (!sync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        gl.deleteSync(sync);
        return;
      }
      const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.clockTime += dt;

    // Gentle animated world props
    if (this.world?.radarDish) {
      this.world.radarDish.rotation.y += dt * 0.7;
    }
    if (this.world?.waterMesh) {
      this.world.waterMesh.position.y = Math.sin(this.clockTime * 1.4) * 0.08;
    }

    // Dynamic auto day-night cycle
    if (this.settings.timePreset === 'auto') {
      this.timeOfDay = (this.timeOfDay + dt * 0.14) % 24;
      this.applyEnvironment();
    }

    // Rain particle fall following camera
    if (this.rainPoints.visible) {
      this.rainPoints.position.set(this.camera.position.x, 0, this.camera.position.z);
      const attr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let ry = attr.getY(i) - dt * 36;
        if (ry < 0) ry = 46;
        attr.setY(i, ry);
      }
      attr.needsUpdate = true;
    }

    // Main menu live showcase camera orbiting selected character & island
    if (this.screen === 'menu') {
      this.menuOrbitAngle += dt * 0.28;
      const pPos = this.showcasePodium.position;
      const camX = pPos.x + Math.sin(this.menuOrbitAngle) * 6.8;
      const camZ = pPos.z + Math.cos(this.menuOrbitAngle) * 6.8;
      this.camera.position.set(camX, pPos.y + 3.0, camZ);
      this.camera.lookAt(pPos.x, pPos.y + 1.45, pPos.z);
      this.showcaseRig?.animate({
        dt,
        time: this.clockTime,
        speed: 0,
        isSprinting: false,
        isCrouching: false,
        isAirborne: false,
        isParachuting: false,
        isAiming: false,
        isSeated: false,
        isEliminated: false,
        muzzleFlashTimer: 0,
      });
      return;
    }

    if (this.screen !== 'playing') {
      // Slow orbit on victory/eliminated screen
      if (this.screen === 'victory' || this.screen === 'eliminated') {
        const p = this.combatants[0];
        if (p) {
          this.menuOrbitAngle += dt * 0.38;
          this.camera.position.set(
            p.x + Math.sin(this.menuOrbitAngle) * 8.5,
            p.y + 4.4,
            p.z + Math.cos(this.menuOrbitAngle) * 8.5,
          );
          this.camera.lookAt(p.x, p.y + 1.2, p.z);
        }
      }
      return;
    }

    this.matchSeconds += dt;
    this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
    this.damageFlash = Math.max(0, this.damageFlash - dt * 2.6);
    this.zoneFlash = Math.max(0, this.zoneFlash - dt * 2.0);
    if (this.killBannerTimer > 0) {
      this.killBannerTimer -= dt;
      if (this.killBannerTimer <= 0) this.killBanner = null;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    this.updateZone(dt);
    this.updateSupplyDrops(dt);
    this.updatePlayer(dt);
    this.updateBots(dt);
    this.updateTrainingTargets(dt);
    this.updateGrenades(dt);
    this.updateVfx(dt);
    this.updateCamera(dt);
    this.checkMatchEnd();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.08) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private updateZone(dt: number): void {
    const modeDef = getGameModeDef(this.mode);
    if (!modeDef.hasZone) return;

    const phase = ZONE_PHASES[Math.min(this.zonePhaseIdx, ZONE_PHASES.length - 1)];
    this.zoneTimer -= dt;
    if (!this.zoneShrinking) {
      if (this.zoneTimer <= 0) {
        this.zoneShrinking = true;
        this.zoneTimer = phase.shrink;
        this.startZoneCenterX = this.zoneCenterX;
        this.startZoneCenterZ = this.zoneCenterZ;
        this.startZoneRadius = this.zoneRadius;
        this.showToast('Safe Zone is shrinking! Move inside.');
      }
    } else {
      const t = THREE.MathUtils.clamp(1 - this.zoneTimer / Math.max(0.1, phase.shrink), 0, 1);
      this.zoneCenterX = THREE.MathUtils.lerp(this.startZoneCenterX, this.nextZoneCenterX, t);
      this.zoneCenterZ = THREE.MathUtils.lerp(this.startZoneCenterZ, this.nextZoneCenterZ, t);
      this.zoneRadius = THREE.MathUtils.lerp(this.startZoneRadius, this.nextZoneRadius, t);

      if (this.zoneTimer <= 0) {
        this.zoneShrinking = false;
        this.zonePhaseIdx = Math.min(ZONE_PHASES.length - 1, this.zonePhaseIdx + 1);
        const nextP = ZONE_PHASES[this.zonePhaseIdx];
        this.zoneTimer = nextP.wait;
        const shiftMax = Math.max(4, this.zoneRadius * 0.38);
        this.nextZoneCenterX = THREE.MathUtils.clamp(
          this.zoneCenterX + (Math.random() - 0.5) * shiftMax,
          -140,
          140,
        );
        this.nextZoneCenterZ = THREE.MathUtils.clamp(
          this.zoneCenterZ + (Math.random() - 0.5) * shiftMax,
          -140,
          140,
        );
        this.nextZoneRadius = nextP.radius;
      }
    }

    // Update 3D storm cylinder visual
    this.zoneWallMesh.position.set(this.zoneCenterX, 34, this.zoneCenterZ);
    this.zoneWallMesh.scale.set(Math.max(1, this.zoneRadius), 1, Math.max(1, this.zoneRadius));

    // Apply storm damage outside zone
    const dps = phase.dps;
    for (const c of this.combatants) {
      if (!c.alive || c.stage !== 'combat') continue;
      const dist = Math.hypot(c.x - this.zoneCenterX, c.z - this.zoneCenterZ);
      if (dist > this.zoneRadius) {
        this.applyDamage(c, dps * dt, null, 'Safe Zone', true);
        if (c.isPlayer) this.zoneFlash = Math.min(1, this.zoneFlash + dt * 2.5);
      }
    }
  }

  private updateSupplyDrops(dt: number): void {
    if (this.mode === 'training') return;

    // Periodic supply drop plane flyover
    this.supplyTimer -= dt;
    if (this.supplyTimer <= 0 && this.supplyDrops.length < 4) {
      this.supplyTimer = 42;
      const dx = this.nextZoneCenterX + (Math.random() - 0.5) * Math.min(70, this.nextZoneRadius);
      const dz = this.nextZoneCenterZ + (Math.random() - 0.5) * Math.min(70, this.nextZoneRadius);
      const { root, chute, smoke } = buildSupplyDropMesh();
      root.position.set(dx, 95, dz);
      this.vfxGroup.add(root);
      this.supplyDrops.push({
        id: this.nextEntityId++,
        x: dx,
        y: 95,
        z: dz,
        landed: false,
        opened: false,
        mesh: root,
        chute,
        smoke,
      });
      this.showToast('Supply Drop inbound! Check the red smoke beacon.');
    }

    for (const d of this.supplyDrops) {
      if (!d.landed) {
        d.y -= dt * 11.5;
        const gy = getWalkableHeight(d.x, d.z, this.mapId);
        if (d.y <= gy) {
          d.y = gy;
          d.landed = true;
          d.chute.visible = false;
        }
        d.mesh.position.set(d.x, d.y, d.z);
      }
    }
  }

  private resolveCollisions(x: number, z: number, radius: number): [number, number] {
    let nx = THREE.MathUtils.clamp(x, -WORLD_HALF + 8, WORLD_HALF - 8);
    let nz = THREE.MathUtils.clamp(z, -WORLD_HALF + 8, WORLD_HALF - 8);
    if (!this.world) return [nx, nz];
    for (const box of this.world.colliders) {
      const closestX = THREE.MathUtils.clamp(nx, box.minX, box.maxX);
      const closestZ = THREE.MathUtils.clamp(nz, box.minZ, box.maxZ);
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          nx = box.maxX + radius;
        }
      }
    }
    return [nx, nz];
  }

  private getMoveVector(): { mx: number; mz: number; sprint: boolean } {
    let mx = this.input.moveX;
    let mz = this.input.moveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
    const mag = Math.hypot(mx, mz);
    if (mag > 1) {
      mx /= mag;
      mz /= mag;
    }
    const sprint = this.input.sprintHeld || this.keys.has('ShiftLeft') || (mag > 0.92 && mz < -0.55);
    return { mx, mz, sprint };
  }

  private updatePlayer(dt: number): void {
    const p = this.combatants[0];
    if (!p || !p.alive) return;

    p.muzzleTimer = Math.max(0, p.muzzleTimer - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    // Passive energy drink HP regeneration
    if (this.playerEnergy > 0 && this.playerHealth < 100) {
      this.playerHealth = Math.min(100, this.playerHealth + dt * 2.4);
      this.playerEnergy = Math.max(0, this.playerEnergy - dt * 1.4);
    }

    // Active healing item timer
    if (this.healingKind) {
      this.healingTimer -= dt;
      if (this.healingTimer <= 0) {
        if (this.healingKind === 'medkit') {
          this.backpack.medkits = Math.max(0, this.backpack.medkits - 1);
          this.playerHealth = Math.min(100, this.playerHealth + 55);
          this.showToast('Medkit applied (+55 HP)');
        } else if (this.healingKind === 'bandage') {
          this.backpack.bandages = Math.max(0, this.backpack.bandages - 1);
          this.playerHealth = Math.min(100, this.playerHealth + 22);
          this.showToast('Bandage applied (+22 HP)');
        } else {
          this.backpack.energyDrinks = Math.max(0, this.backpack.energyDrinks - 1);
          this.playerEnergy = Math.min(100, this.playerEnergy + 45);
          this.showToast('Energy Drink (+45 Energy)');
        }
        this.audio.playHeal();
        this.healingKind = null;
      }
    }

    // Reload timer
    if (this.isReloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.isReloading = false;
        const ws = this.playerWeapons[this.activeSlot];
        if (ws) {
          const def = WEAPONS[ws.id];
          const needed = def.magSize - ws.ammoInMag;
          const take = Math.min(needed, ws.reserveAmmo);
          ws.ammoInMag += take;
          ws.reserveAmmo -= take;
        }
      }
    }

    // Plane flyover phase
    if (p.stage === 'plane') {
      this.planeProgress += dt * 0.042;
      const px = THREE.MathUtils.lerp(-180, 175, this.planeProgress);
      const pz = THREE.MathUtils.lerp(-140, 150, this.planeProgress);
      this.planeMesh.position.set(px, 108, pz);
      this.planeMesh.rotation.y = Math.atan2(355, 290) + Math.PI;
      p.x = px;
      p.y = 108;
      p.z = pz;
      p.rig.root.visible = false;
      if (this.planeProgress >= 0.88) this.ejectFromPlane();
      return;
    }

    // Keep plane drifting off into sky after player drops
    if (this.planeMesh.visible) {
      this.planeProgress += dt * 0.042;
      this.planeMesh.position.set(
        THREE.MathUtils.lerp(-180, 175, this.planeProgress),
        108,
        THREE.MathUtils.lerp(-140, 150, this.planeProgress),
      );
      if (this.planeProgress > 1.25) this.planeMesh.visible = false;
    }

    p.rig.root.visible = true;
    const { mx, mz, sprint } = this.getMoveVector();
    const sinY = Math.sin(this.cameraYaw);
    const cosY = Math.cos(this.cameraYaw);
    const worldDx = mx * cosY + mz * sinY;
    const worldDz = -mx * sinY + mz * cosY;

    // Freefall & Parachute gliding
    if (p.stage === 'freefall' || p.stage === 'parachute') {
      const glideSpeed = p.stage === 'parachute' ? 20 : 14;
      p.x = THREE.MathUtils.clamp(p.x + worldDx * glideSpeed * dt, -WORLD_HALF + 20, WORLD_HALF - 20);
      p.z = THREE.MathUtils.clamp(p.z + worldDz * glideSpeed * dt, -WORLD_HALF + 20, WORLD_HALF - 20);
      const sinkRate = p.stage === 'parachute' ? 9.5 : 22;
      p.y -= sinkRate * dt;
      const gy = Math.max(0.5, getWalkableHeight(p.x, p.z, this.mapId));
      if (p.stage === 'freefall' && p.y - gy < 28) {
        p.stage = 'parachute';
        this.stage = 'parachute';
        this.showToast('Parachute deployed!');
      }
      if (p.y <= gy) {
        p.y = gy;
        p.vy = 0;
        p.stage = 'combat';
        this.stage = 'combat';
        this.showToast('Landed! Loot buildings for weapons and armor.');
      }
      p.yaw = this.cameraYaw;
      p.rig.root.position.set(p.x, p.y, p.z);
      p.rig.root.rotation.y = p.yaw;
      p.rig.animate({
        dt,
        time: this.clockTime,
        speed: 4,
        isSprinting: false,
        isCrouching: false,
        isAirborne: p.stage === 'freefall',
        isParachuting: p.stage === 'parachute',
        isAiming: false,
        isSeated: false,
        isEliminated: false,
        muzzleFlashTimer: 0,
      });
      return;
    }

    // Vehicle driving physics
    if (this.activeVehicle) {
      const v = this.activeVehicle;
      const throttle = -mz;
      const steer = -mx;
      const maxSpeed = v.kind === 'buggy' ? 28 : 23;
      if (Math.abs(throttle) > 0.05 && v.fuel > 0) {
        v.speed = THREE.MathUtils.damp(v.speed, throttle * maxSpeed, 3.2, dt);
        v.fuel = Math.max(0, v.fuel - dt * 1.1);
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 2.5, dt);
      }
      if (Math.abs(v.speed) > 0.4) {
        const dirSign = v.speed >= 0 ? 1 : -1;
        v.yaw += steer * dt * 2.1 * dirSign;
      }
      const nextX = v.x - Math.sin(v.yaw) * v.speed * dt;
      const nextZ = v.z - Math.cos(v.yaw) * v.speed * dt;
      if (!isWaterAt(nextX, nextZ, this.mapId)) {
        const [rx, rz] = this.resolveCollisions(nextX, nextZ, 2.0);
        v.x = rx;
        v.z = rz;
      } else {
        v.speed *= 0.4;
      }
      v.y = getWalkableHeight(v.x, v.z, this.mapId);
      v.rig.root.position.set(v.x, v.y, v.z);
      v.rig.root.rotation.y = v.yaw;
      for (const w of v.rig.wheels) {
        w.rotation.x -= v.speed * dt * 1.8;
      }
      p.x = v.x;
      p.y = v.y + 0.55;
      p.z = v.z;
      p.yaw = v.yaw;
      p.rig.root.position.set(p.x, p.y, p.z);
      p.rig.root.rotation.y = p.yaw;
      p.rig.animate({
        dt,
        time: this.clockTime,
        speed: 0,
        isSprinting: false,
        isCrouching: false,
        isAirborne: false,
        isParachuting: false,
        isAiming: false,
        isSeated: true,
        isEliminated: false,
        muzzleFlashTimer: 0,
      });
      return;
    }

    // Normal on-foot movement
    const energyBoost = this.playerEnergy > 30 ? 1.12 : 1.0;
    const baseSpeed = this.isCrouching ? 4.4 : this.input.aimHeld ? 5.6 : sprint ? 10.6 : 7.6;
    const moveSpeed = baseSpeed * energyBoost;
    const rawX = p.x + worldDx * moveSpeed * dt;
    const rawZ = p.z + worldDz * moveSpeed * dt;
    const [rx, rz] = this.resolveCollisions(rawX, rawZ, 0.55);
    p.x = rx;
    p.z = rz;

    // Gravity & ground clamping
    const gy = getWalkableHeight(p.x, p.z, this.mapId);
    const waterSlow = isWaterAt(p.x, p.z, this.mapId);
    const floorY = waterSlow ? Math.max(-0.55, gy) : gy;
    p.vy -= 21 * dt;
    p.y += p.vy * dt;
    let isAirborne = true;
    if (p.y <= floorY) {
      p.y = floorY;
      p.vy = 0;
      isAirborne = false;
    }

    // Face camera direction while aiming/firing, otherwise face movement direction smoothly
    const movingMag = Math.hypot(worldDx, worldDz);
    if (this.input.aimHeld || this.input.fireHeld || p.muzzleTimer > 0) {
      p.yaw = this.cameraYaw;
    } else if (movingMag > 0.1) {
      const targetYaw = Math.atan2(-worldDx, -worldDz);
      let diff = targetYaw - p.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      p.yaw += diff * Math.min(1, dt * 12);
    }

    // Footstep sound
    if (movingMag > 0.25 && !isAirborne) {
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = sprint ? 0.28 : 0.42;
        this.audio.playFootstep();
      }
    }

    // Auto-pickup consumables & ammo when walking close
    for (const item of this.lootItems) {
      if (item.collected) continue;
      const d = Math.hypot(item.x - p.x, item.z - p.z);
      if (d < 2.1 && item.kind !== 'weapon') {
        this.pickupLoot(item);
      } else if (d < 2.0 && item.kind === 'weapon' && this.playerWeapons.some((s) => s === null)) {
        this.pickupLoot(item);
      }
    }

    // Fire active weapon
    if (this.input.fireHeld && !this.isReloading && p.fireCooldown <= 0) {
      this.firePlayerWeapon();
    }

    p.rig.root.position.set(p.x, p.y, p.z);
    p.rig.root.rotation.y = p.yaw;
    p.rig.animate({
      dt,
      time: this.clockTime,
      speed: movingMag * moveSpeed,
      isSprinting: sprint && movingMag > 0.2,
      isCrouching: this.isCrouching,
      isAirborne,
      isParachuting: false,
      isAiming: this.input.aimHeld || this.input.fireHeld,
      isSeated: false,
      isEliminated: false,
      muzzleFlashTimer: p.muzzleTimer,
    });
  }

  private firePlayerWeapon(): void {
    const p = this.combatants[0];
    const ws = this.playerWeapons[this.activeSlot];
    if (!p || !ws) return;
    const def = WEAPONS[ws.id];
    if (ws.ammoInMag <= 0) {
      this.startReload();
      return;
    }

    ws.ammoInMag -= 1;
    p.fireCooldown = 1 / def.fireRate;
    p.muzzleTimer = 0.065;
    this.healingKind = null; // shooting cancels heal
    this.audio.playGunshot(ws.id, 1.0);

    // Slight recoil kick
    this.cameraPitch = Math.min(0.85, this.cameraPitch + def.recoil * (this.input.aimHeld ? 0.55 : 1));

    // Aim ray from camera forward center with subtle mobile aim assist
    _tmpV1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    if (this.settings.aimAssist) {
      let bestDot = 0.985;
      let assistDir: THREE.Vector3 | null = null;
      for (const c of this.combatants) {
        if (!c.alive || c.teamId === p.teamId) continue;
        _tmpV2.set(c.x - this.camera.position.x, c.y + 1.25 - this.camera.position.y, c.z - this.camera.position.z);
        const dist = _tmpV2.length();
        if (dist > def.range) continue;
        _tmpV2.divideScalar(dist);
        const dot = _tmpV1.dot(_tmpV2);
        if (dot > bestDot) {
          bestDot = dot;
          assistDir = _tmpV2.clone();
        }
      }
      if (assistDir) _tmpV1.lerp(assistDir, 0.55).normalize();
    }

    const origin = this.camera.position.clone().addScaledVector(_tmpV1, 2.2);
    const muzzleWorld = new THREE.Vector3();
    p.rig.muzzlePoint.getWorldPosition(muzzleWorld);
    const spread = this.input.aimHeld ? def.adsSpread : def.spread;

    for (let pel = 0; pel < def.pellets; pel++) {
      const dir = _tmpV1.clone();
      dir.x += (Math.random() - 0.5) * spread * 2;
      dir.y += (Math.random() - 0.5) * spread * 2;
      dir.z += (Math.random() - 0.5) * spread * 2;
      dir.normalize();
      this.castShot(p, origin, dir, muzzleWorld, def.range, def.damage, def.name);
    }

    if (ws.ammoInMag === 0 && ws.reserveAmmo > 0) {
      this.startReload();
    }
  }

  private castShot(
    shooter: Combatant,
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    muzzlePos: THREE.Vector3,
    range: number,
    damage: number,
    weaponName: string,
  ): void {
    let hitDist = range;
    let hitActor: Combatant | null = null;
    let hitTargetIdx = -1;

    // Check enemy combatants using capsule approximation
    for (const target of this.combatants) {
      if (!target.alive || target.id === shooter.id || target.teamId === shooter.teamId) continue;
      const center = _tmpV2.set(target.x, target.y + 1.05, target.z);
      const toTarget = center.clone().sub(origin);
      const proj = toTarget.dot(dir);
      if (proj < 0 || proj > hitDist) continue;
      const closestSq = toTarget.lengthSq() - proj * proj;
      const radius = shooter.isPlayer ? 0.92 : 0.78;
      if (closestSq <= radius * radius) {
        hitDist = proj;
        hitActor = target;
      }
    }

    // Check training range targets
    if (shooter.isPlayer && this.world?.trainingTargets.length) {
      this.world.trainingTargets.forEach((tt, idx) => {
        if (!tt.alive) return;
        const center = _tmpV2.set(tt.mesh.position.x, tt.mesh.position.y + 1.5, tt.mesh.position.z);
        const toTarget = center.clone().sub(origin);
        const proj = toTarget.dot(dir);
        if (proj < 0 || proj > hitDist) return;
        const closestSq = toTarget.lengthSq() - proj * proj;
        if (closestSq <= 0.9 * 0.9) {
          hitDist = proj;
          hitActor = null;
          hitTargetIdx = idx;
        }
      });
    }

    const endPoint = origin.clone().addScaledVector(dir, hitDist);
    this.spawnTracer(muzzlePos, endPoint, shooter.isPlayer ? '#fde047' : '#f97316');

    if (hitActor) {
      this.spawnSparks(endPoint, true);
      const killed = this.applyDamage(hitActor, damage, shooter, weaponName, false);
      if (shooter.isPlayer) {
        this.playerDamage += damage;
        this.hitMarker = 1;
        this.audio.playHitMarker(killed);
        if (killed) {
          this.playerKills += 1;
          this.killBanner = `ELIMINATED ${hitActor.name.toUpperCase()}`;
          this.killBannerTimer = 2.6;
        }
      }
    } else if (hitTargetIdx !== -1 && this.world) {
      const tt = this.world.trainingTargets[hitTargetIdx];
      tt.hp -= damage;
      this.trainingHits += 1;
      this.hitMarker = 1;
      this.audio.playHitMarker(tt.hp <= 0);
      this.spawnSparks(endPoint, false);
      if (tt.hp <= 0) {
        tt.alive = false;
        tt.respawnTimer = 2.5;
        tt.mesh.visible = false;
      }
    } else {
      this.spawnSparks(endPoint, false);
    }
  }

  private applyDamage(
    target: Combatant,
    rawDmg: number,
    attacker: Combatant | null,
    weaponName: string,
    ignoreArmor: boolean,
  ): boolean {
    if (!target.alive) return false;
    let dmg = rawDmg;
    if (!ignoreArmor && target.armorLevel > 0 && target.armorDurability > 0) {
      const reduction = target.armorLevel === 3 ? 0.45 : target.armorLevel === 2 ? 0.32 : 0.2;
      const absorbed = dmg * reduction;
      dmg -= absorbed;
      target.armorDurability = Math.max(0, target.armorDurability - absorbed * 0.8);
      if (target.isPlayer) {
        this.backpack.armorDurability = target.armorDurability;
      }
    }

    if (target.isPlayer) {
      this.playerHealth = Math.max(0, this.playerHealth - dmg);
      target.hp = this.playerHealth;
      this.damageFlash = Math.min(1, this.damageFlash + 0.55);
    } else {
      target.hp = Math.max(0, target.hp - dmg);
    }

    if (target.hp <= 0) {
      target.alive = false;
      target.eliminatedAt = this.clockTime;
      const aliveRemaining = this.combatants.filter((c) => c.alive).length;
      if (target.isPlayer) {
        this.playerRank = aliveRemaining + 1;
      }
      this.killFeed.unshift({
        id: this.nextFeedId++,
        killer: attacker ? attacker.name : 'Storm Zone',
        victim: target.name,
        weapon: weaponName,
        isPlayerInvolved: target.isPlayer || Boolean(attacker?.isPlayer),
        time: this.matchSeconds,
      });
      if (this.killFeed.length > 5) this.killFeed.pop();

      // Drop loot crate from eliminated bot
      if (!target.isPlayer && Math.random() > 0.35) {
        this.spawnLoot(
          target.x,
          getWalkableHeight(target.x, target.z, this.mapId),
          target.z,
          Math.random() > 0.45 ? 'medkit' : 'ammo',
        );
      }
      return true;
    }
    return false;
  }

  private updateBots(dt: number): void {
    const player = this.combatants[0];
    for (const bot of this.combatants) {
      if (bot.isPlayer) continue;
      if (!bot.alive) {
        bot.rig.animate({
          dt,
          time: this.clockTime,
          speed: 0,
          isSprinting: false,
          isCrouching: false,
          isAirborne: false,
          isParachuting: false,
          isAiming: false,
          isSeated: false,
          isEliminated: true,
          muzzleFlashTimer: 0,
        });
        continue;
      }

      bot.muzzleTimer = Math.max(0, bot.muzzleTimer - dt);
      bot.fireCooldown = Math.max(0, bot.fireCooldown - dt);

      if (bot.stage === 'parachute') {
        bot.y -= dt * 8.5;
        const gy = getWalkableHeight(bot.x, bot.z, this.mapId);
        if (bot.y <= gy) {
          bot.y = gy;
          bot.stage = 'combat';
        }
        bot.rig.root.position.set(bot.x, bot.y, bot.z);
        bot.rig.animate({
          dt,
          time: this.clockTime,
          speed: 2,
          isSprinting: false,
          isCrouching: false,
          isAirborne: false,
          isParachuting: true,
          isAiming: false,
          isSeated: false,
          isEliminated: false,
          muzzleFlashTimer: 0,
        });
        continue;
      }

      bot.aiThinkTimer -= dt;
      if (bot.aiThinkTimer <= 0) {
        bot.aiThinkTimer = 0.7 + Math.random() * 1.1;
        bot.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;

        // Find nearest visible enemy
        let bestId: number | null = null;
        let bestDist = 72;
        for (const other of this.combatants) {
          if (!other.alive || other.teamId === bot.teamId || other.stage !== 'combat') continue;
          const d = Math.hypot(other.x - bot.x, other.z - bot.z);
          if (d < bestDist) {
            bestDist = d;
            bestId = other.id;
          }
        }
        bot.aiTargetId = bestId;

        const distFromZone = Math.hypot(bot.x - this.zoneCenterX, bot.z - this.zoneCenterZ);
        if (distFromZone > this.zoneRadius * 0.85) {
          bot.aiTargetX = this.zoneCenterX + (Math.random() - 0.5) * Math.max(10, this.zoneRadius * 0.5);
          bot.aiTargetZ = this.zoneCenterZ + (Math.random() - 0.5) * Math.max(10, this.zoneRadius * 0.5);
        } else if (bot.isAlly && player && player.alive && player.stage === 'combat') {
          bot.aiTargetX = player.x + (Math.random() - 0.5) * 14;
          bot.aiTargetZ = player.z + (Math.random() - 0.5) * 14;
        } else {
          bot.aiTargetX = THREE.MathUtils.clamp(bot.x + (Math.random() - 0.5) * 56, -WORLD_HALF + 20, WORLD_HALF - 20);
          bot.aiTargetZ = THREE.MathUtils.clamp(bot.z + (Math.random() - 0.5) * 56, -WORLD_HALF + 20, WORLD_HALF - 20);
        }
      }

      const enemy = bot.aiTargetId !== null ? this.combatants[bot.aiTargetId] : null;
      let moveDx = 0;
      let moveDz = 0;
      let aiming = false;

      if (enemy && enemy.alive && enemy.stage === 'combat') {
        const dx = enemy.x - bot.x;
        const dz = enemy.z - bot.z;
        const dist = Math.hypot(dx, dz);
        bot.yaw = Math.atan2(-dx, -dz);
        aiming = true;

        // Strafe around target
        if (dist < 48) {
          moveDx = (-dz / Math.max(0.1, dist)) * bot.aiStrafeDir;
          moveDz = (dx / Math.max(0.1, dist)) * bot.aiStrafeDir;
        } else {
          moveDx = dx / Math.max(0.1, dist);
          moveDz = dz / Math.max(0.1, dist);
        }

        // Fire at target
        if (dist < 62 && bot.fireCooldown <= 0) {
          const wDef = WEAPONS[bot.weaponId];
          bot.fireCooldown = Math.max(0.28, (1 / wDef.fireRate) * (2.8 - bot.skill));
          bot.muzzleTimer = 0.06;

          const origin = new THREE.Vector3(bot.x, bot.y + 1.38, bot.z);
          const dir = new THREE.Vector3(enemy.x - bot.x, enemy.y + 1.15 - (bot.y + 1.38), enemy.z - bot.z).normalize();
          const spread = (1.35 - bot.skill * 0.7) * 0.14;
          dir.x += (Math.random() - 0.5) * spread;
          dir.y += (Math.random() - 0.5) * spread * 0.5;
          dir.z += (Math.random() - 0.5) * spread;
          dir.normalize();

          const dToPlayer = player ? Math.hypot(bot.x - player.x, bot.z - player.z) : 999;
          if (dToPlayer < 65) {
            this.audio.playGunshot(bot.weaponId, Math.max(0.1, 0.5 * (1 - dToPlayer / 70)));
          }
          const dmg = wDef.damage * (enemy.isPlayer ? 0.42 : 0.68);
          this.castShot(bot, origin, dir, origin, Math.min(85, wDef.range), dmg, wDef.name);
        }
      } else {
        const dx = bot.aiTargetX - bot.x;
        const dz = bot.aiTargetZ - bot.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 2) {
          moveDx = dx / dist;
          moveDz = dz / dist;
          bot.yaw = Math.atan2(-moveDx, -moveDz);
        }
      }

      const [rx, rz] = this.resolveCollisions(bot.x + moveDx * bot.aiSpeed * dt, bot.z + moveDz * bot.aiSpeed * dt, 0.55);
      bot.x = rx;
      bot.z = rz;
      bot.y = Math.max(-0.4, getWalkableHeight(bot.x, bot.z, this.mapId));

      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
      bot.rig.animate({
        dt,
        time: this.clockTime,
        speed: Math.hypot(moveDx, moveDz) * bot.aiSpeed,
        isSprinting: false,
        isCrouching: false,
        isAirborne: false,
        isParachuting: false,
        isAiming: aiming,
        isSeated: false,
        isEliminated: false,
        muzzleFlashTimer: bot.muzzleTimer,
      });
    }
  }

  private updateTrainingTargets(dt: number): void {
    if (!this.world?.trainingTargets.length) return;
    for (const tt of this.world.trainingTargets) {
      if (!tt.alive) {
        tt.respawnTimer -= dt;
        if (tt.respawnTimer <= 0) {
          tt.alive = true;
          tt.hp = 60;
          tt.mesh.visible = true;
        }
        continue;
      }
      if (tt.speed > 0) {
        tt.phase += dt * tt.speed;
        tt.mesh.position.x = tt.baseX + Math.sin(tt.phase) * 3.8;
      }
    }
  }

  private updateGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.vy -= 18 * dt;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.z += g.vz * dt;
      const gy = getTerrainHeight(g.x, g.z, this.mapId);
      if (g.y < gy + 0.2) {
        g.y = gy + 0.2;
        g.vy = -g.vy * 0.42;
        g.vx *= 0.6;
        g.vz *= 0.6;
      }
      g.mesh.position.set(g.x, g.y, g.z);

      if (g.fuse <= 0) {
        this.audio.playExplosion();
        const pos = new THREE.Vector3(g.x, g.y + 0.5, g.z);
        for (let s = 0; s < 14; s++) {
          this.spawnSparks(pos, s % 2 === 0);
        }
        const player = this.combatants[0];
        for (const c of this.combatants) {
          if (!c.alive || c.stage !== 'combat') continue;
          const dist = Math.hypot(c.x - g.x, c.z - g.z);
          if (dist < 13) {
            const dmg = Math.round((1 - dist / 13) * 95);
            const killed = this.applyDamage(c, dmg, player, 'Frag Grenade', false);
            if (killed && !c.isPlayer) {
              this.playerKills += 1;
              this.killBanner = `BOOM! ELIMINATED ${c.name.toUpperCase()}`;
              this.killBannerTimer = 2.6;
            }
          }
        }
        this.vfxGroup.remove(g.mesh);
        this.grenades.splice(i, 1);
      }
    }
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: string): void {
    const geo = new THREE.BufferGeometry().setFromPoints([start.clone(), end.clone()]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    this.vfxGroup.add(line);
    this.tracers.push({ line, ttl: 0.08 });
  }

  private spawnSparks(pos: THREE.Vector3, isHit: boolean): void {
    const count = isHit ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, isHit ? this.bloodMat : this.sparkMat);
      m.position.copy(pos);
      this.vfxGroup.add(m);
      this.sparks.push({
        mesh: m,
        vx: (Math.random() - 0.5) * 9,
        vy: 2 + Math.random() * 6,
        vz: (Math.random() - 0.5) * 9,
        ttl: 0.24,
      });
    }
  }

  private updateVfx(dt: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.ttl -= dt;
      if (t.ttl <= 0) {
        this.vfxGroup.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.ttl -= dt;
      s.vy -= 18 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      if (s.ttl <= 0) {
        this.vfxGroup.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number): void {
    const p = this.combatants[0];
    if (!p) return;

    const activeWid = this.playerWeapons[this.activeSlot]?.id ?? 'viper9';
    const targetFov = this.stage === 'plane'
      ? 68
      : this.input.aimHeld && !this.activeVehicle
        ? WEAPONS[activeWid].adsFov
        : this.activeVehicle
          ? 68
          : 62;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
    this.camera.updateProjectionMatrix();

    if (this.stage === 'plane') {
      _tmpV1.set(p.x - 36, p.y + 18, p.z - 28);
      _tmpV2.set(p.x, p.y - 6, p.z);
    } else if (this.stage === 'freefall' || this.stage === 'parachute') {
      const d = this.stage === 'parachute' ? 11.5 : 8.5;
      _tmpV1.set(
        p.x + Math.sin(this.cameraYaw) * d,
        p.y + 4.8 + Math.sin(this.cameraPitch) * 3.5,
        p.z + Math.cos(this.cameraYaw) * d,
      );
      _tmpV2.set(p.x, p.y + 1.2, p.z);
    } else if (this.activeVehicle) {
      const d = 10.5;
      _tmpV1.set(
        p.x + Math.sin(this.cameraYaw) * d,
        p.y + 4.4 + this.cameraPitch * 3.2,
        p.z + Math.cos(this.cameraYaw) * d,
      );
      _tmpV2.set(p.x, p.y + 1.4, p.z);
    } else {
      const dist = this.input.aimHeld ? 2.55 : 5.2;
      const shoulder = this.input.aimHeld ? 0.65 : 0.55;
      const eyeH = this.isCrouching ? 1.28 : 1.72;
      const rightX = Math.cos(this.cameraYaw) * shoulder;
      const rightZ = -Math.sin(this.cameraYaw) * shoulder;
      _tmpV1.set(
        p.x + rightX + Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch) * dist,
        p.y + eyeH + Math.sin(this.cameraPitch) * dist * 0.72,
        p.z + rightZ + Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch) * dist,
      );
      const minCamY = getWalkableHeight(_tmpV1.x, _tmpV1.z, this.mapId) + 0.65;
      if (_tmpV1.y < minCamY) _tmpV1.y = minCamY;
      _tmpV2.set(
        p.x + rightX - Math.sin(this.cameraYaw) * 14,
        p.y + eyeH - Math.sin(this.cameraPitch) * 8,
        p.z + rightZ - Math.cos(this.cameraYaw) * 14,
      );
    }

    this.currentCamPos.lerp(_tmpV1, 1 - Math.exp(-16 * dt));
    this.currentLookAt.lerp(_tmpV2, 1 - Math.exp(-18 * dt));
    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);

    // Keep shadow map centered around player
    this.sunLight.position.set(p.x + 85, p.y + 130, p.z + 65);
    this.sunLight.target.position.set(p.x, p.y, p.z);
  }

  private checkMatchEnd(): void {
    if (this.mode === 'training') return;
    const p = this.combatants[0];
    if (!p) return;

    if (!p.alive) {
      this.screen = 'eliminated';
      this.audio.stopMusic();
      this.onMatchEnd({
        won: false,
        rank: this.playerRank,
        totalPlayers: this.totalPlayers,
        kills: this.playerKills,
        damage: Math.round(this.playerDamage),
        isTraining: false,
      });
      this.emitHud();
      return;
    }

    const livingEnemies = this.combatants.filter((c) => c.alive && c.teamId !== 0).length;
    if (livingEnemies === 0) {
      this.playerRank = 1;
      this.screen = 'victory';
      this.audio.playVictory();
      this.onMatchEnd({
        won: true,
        rank: 1,
        totalPlayers: this.totalPlayers,
        kills: this.playerKills,
        damage: Math.round(this.playerDamage),
        isTraining: false,
      });
      this.emitHud();
    }
  }

  public setLastRewards(coinsEarned: number, xpEarned: number): void {
    this.lastRewards = { coinsEarned, xpEarned };
    this.emitHud();
  }

  private emitHud(): void {
    const p = this.combatants[0];
    const px = p?.x ?? 0;
    const pz = p?.z ?? 0;
    const py = p?.y ?? 0;
    const gy = getWalkableHeight(px, pz, this.mapId);
    const inSafeZone = Math.hypot(px - this.zoneCenterX, pz - this.zoneCenterZ) <= this.zoneRadius;

    let interactPrompt: string | null = null;
    let interactKind: HudSnapshot['interactKind'] = null;
    if (this.stage === 'plane') {
      interactPrompt = 'Eject from Plane';
      interactKind = 'eject';
    } else if (this.stage === 'freefall') {
      interactPrompt = 'Open Parachute';
      interactKind = 'parachute';
    } else if (this.activeVehicle) {
      interactPrompt = 'Exit Vehicle';
      interactKind = 'vehicle';
    } else {
      for (const drop of this.supplyDrops) {
        if (drop.landed && !drop.opened && Math.hypot(drop.x - px, drop.z - pz) < 4.5) {
          interactPrompt = 'Open Supply Drop';
          interactKind = 'drop';
          break;
        }
      }
      if (!interactPrompt) {
        for (const item of this.lootItems) {
          if (!item.collected && Math.hypot(item.x - px, item.z - pz) < 3.4) {
            interactPrompt = item.kind === 'weapon' && item.weaponId ? `Pick up ${WEAPONS[item.weaponId].name}` : `Pick up ${item.kind}`;
            interactKind = 'loot';
            break;
          }
        }
      }
      if (!interactPrompt) {
        for (const v of this.vehicles) {
          if (Math.hypot(v.x - px, v.z - pz) < 4.8) {
            interactPrompt = `Drive ${v.kind === 'jeep' ? '4x4 Jeep' : 'Buggy'}`;
            interactKind = 'vehicle';
            break;
          }
        }
      }
    }

    const blips: MinimapBlip[] = [];
    for (const c of this.combatants) {
      if (!c.alive || c.isPlayer) continue;
      if (c.isAlly) {
        blips.push({ x: c.x, z: c.z, kind: 'ally' });
      } else if (c.muzzleTimer > 0 || Math.hypot(c.x - px, c.z - pz) < 36) {
        blips.push({ x: c.x, z: c.z, kind: 'enemy' });
      }
    }
    for (const v of this.vehicles) {
      blips.push({ x: v.x, z: v.z, kind: 'vehicle' });
    }
    for (const d of this.supplyDrops) {
      if (!d.opened) blips.push({ x: d.x, z: d.z, kind: 'drop' });
    }

    const ws = this.playerWeapons[this.activeSlot];
    const reloadDur = ws ? WEAPONS[ws.id].reloadTime : 1;

    this.onHud({
      screen: this.screen,
      stage: this.stage,
      mode: this.mode,
      mapId: this.mapId,
      health: Math.round(this.playerHealth),
      maxHealth: this.playerMaxHealth,
      energy: Math.round(this.playerEnergy),
      maxEnergy: this.playerMaxEnergy,
      aliveCount: this.combatants.filter((c) => c.alive).length,
      totalPlayers: this.totalPlayers,
      kills: this.playerKills,
      damageDealt: Math.round(this.playerDamage),
      rank: this.playerRank,
      matchSeconds: Math.floor(this.matchSeconds),
      zonePhase: this.zonePhaseIdx + 1,
      zoneTimer: Math.max(0, Math.ceil(this.zoneTimer)),
      zoneShrinking: this.zoneShrinking,
      inSafeZone,
      zoneCenterX: this.zoneCenterX,
      zoneCenterZ: this.zoneCenterZ,
      zoneRadius: this.zoneRadius,
      nextZoneCenterX: this.nextZoneCenterX,
      nextZoneCenterZ: this.nextZoneCenterZ,
      nextZoneRadius: this.nextZoneRadius,
      activeSlot: this.activeSlot,
      weapons: [
        this.playerWeapons[0] ? { ...this.playerWeapons[0] } : null,
        this.playerWeapons[1] ? { ...this.playerWeapons[1] } : null,
        this.playerWeapons[2] ? { ...this.playerWeapons[2] } : null,
      ],
      isReloading: this.isReloading,
      reloadProgress: this.isReloading ? 1 - this.reloadTimer / reloadDur : 0,
      isAiming: this.input.aimHeld,
      isCrouching: this.isCrouching,
      isSprinting: this.input.sprintHeld || this.keys.has('ShiftLeft'),
      inVehicle: Boolean(this.activeVehicle),
      vehicleSpeed: this.activeVehicle ? Math.abs(Math.round(this.activeVehicle.speed * 3.6)) : 0,
      vehicleFuel: this.activeVehicle ? Math.round(this.activeVehicle.fuel) : 100,
      altitude: Math.max(0, Math.round(py - gy)),
      backpack: { ...this.backpack },
      playerX: px,
      playerZ: pz,
      playerYaw: this.cameraYaw,
      zoneName: getZoneName(px, pz, this.mapId),
      interactPrompt,
      interactKind,
      healingProgress: this.healingKind ? 1 - this.healingTimer / Math.max(0.1, this.healingTotal) : 0,
      healingLabel: this.healingKind
        ? this.healingKind === 'medkit'
          ? 'Using Medkit'
          : this.healingKind === 'bandage'
            ? 'Applying Bandage'
            : 'Drinking Energy'
        : null,
      hitMarker: this.hitMarker,
      damageFlash: this.damageFlash,
      zoneFlash: this.zoneFlash,
      killBanner: this.killBanner,
      killFeed: [...this.killFeed],
      toastText: this.toastText,
      minimapBlips: blips,
      mapPoiList: getMapDef(this.mapId).pois.map((poi) => ({ name: poi.name, x: poi.x, z: poi.z })),
      timeOfDay: this.timeOfDay,
      coinsEarned: this.lastRewards.coinsEarned,
      xpEarned: this.lastRewards.xpEarned,
      alliesAlive: this.combatants.filter((c) => c.alive && c.teamId === 0).length,
      trainingHits: this.trainingHits,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.audio.dispose();
    this.world?.dispose();
    this.textures.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
