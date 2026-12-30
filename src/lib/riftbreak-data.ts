export type HeroId = "vex" | "kronos" | "titan" | "volt" | "lyra";

export interface BilingualText {
  az: string;
  en: string;
}

export interface AbilitySpec {
  key: "Q" | "E" | "X";
  name: BilingualText;
  description: BilingualText;
  cooldownSec: number; // for X ultimate, base recharge seconds (kills speed it up)
}

export interface WeaponSpec {
  name: BilingualText;
  style: "pistol" | "rifle" | "shotgun" | "smg" | "railgun";
  damage: number;
  pellets: number;
  fireRateMs: number;
  magSize: number;
  reloadMs: number;
  spread: number;
  burstCount: number;
  range: number;
  color: string;
}

export interface HeroSpec {
  id: HeroId;
  name: string;
  role: BilingualText;
  tagline: BilingualText;
  accent: string; // hex
  accentClass: string;
  bgGradient: string;
  borderClass: string;
  maxHp: number;
  maxShield: number;
  moveSpeed: number;
  stats: {
    attack: number;
    defense: number;
    mobility: number;
  };
  weapon: WeaponSpec;
  abilities: {
    q: AbilitySpec;
    e: AbilitySpec;
    x: AbilitySpec;
  };
}

export const HEROES: HeroSpec[] = [
  {
    id: "vex",
    name: "VEX",
    role: { az: "Kəşfiyyatçı / Assassin", en: "Recon Assassin" },
    tagline: {
      az: "Görünməz hücum, sürətli teleport və kölgə klonları.",
      en: "Stealth strikes, instant blinks, and holographic decoys.",
    },
    accent: "#a855f7",
    accentClass: "text-purple-300",
    bgGradient: "from-purple-600/30 via-fuchsia-500/15 to-transparent",
    borderClass: "border-purple-400/50",
    maxHp: 110,
    maxShield: 40,
    moveSpeed: 11.4,
    stats: { attack: 86, defense: 48, mobility: 96 },
    weapon: {
      name: { az: "Səssiz Rail-Pistol", en: "Silenced Rail-Pistol" },
      style: "pistol",
      damage: 34,
      pellets: 1,
      fireRateMs: 210,
      magSize: 14,
      reloadMs: 1100,
      spread: 0.008,
      burstCount: 1,
      range: 90,
      color: "#c084fc",
    },
    abilities: {
      q: {
        key: "Q",
        name: { az: "Phase Dash", en: "Phase Dash" },
        description: {
          az: "İrəliyə sürətli enerji sıçrayışı edir.",
          en: "Blink forward in a flash of void energy.",
        },
        cooldownSec: 6,
      },
      e: {
        key: "E",
        name: { az: "Thermal Scan", en: "Thermal Scan" },
        description: {
          az: "Bütün düşmənləri parlaq vurğulayıb nişanlayır.",
          en: "Highlights every enemy with a bright thermal lock.",
        },
        cooldownSec: 11,
      },
      x: {
        key: "X",
        name: { az: "Shadow Clones", en: "Shadow Clones" },
        description: {
          az: "2 saxta klon yaradıb 5 saniyə görünməz olur.",
          en: "Spawns 2 decoy clones and turns invisible for 5s.",
        },
        cooldownSec: 26,
      },
    },
  },
  {
    id: "kronos",
    name: "KRONOS",
    role: { az: "Zaman Duelisti", en: "Time Duelist" },
    tagline: {
      az: "Zamanı geri çək, düşməni dondur və döyüşü idarə et.",
      en: "Rewind damage, slow time, and freeze enemies mid-air.",
    },
    accent: "#22d3ee",
    accentClass: "text-cyan-300",
    bgGradient: "from-cyan-500/30 via-sky-500/15 to-transparent",
    borderClass: "border-cyan-400/50",
    maxHp: 120,
    maxShield: 50,
    moveSpeed: 10.6,
    stats: { attack: 82, defense: 62, mobility: 82 },
    weapon: {
      name: { az: "3-lü Pulse Tüfəngi", en: "Tri-Burst Pulse Rifle" },
      style: "rifle",
      damage: 22,
      pellets: 1,
      fireRateMs: 360,
      magSize: 27,
      reloadMs: 1350,
      spread: 0.012,
      burstCount: 3,
      range: 105,
      color: "#22d3ee",
    },
    abilities: {
      q: {
        key: "Q",
        name: { az: "Time Rewind", en: "Time Rewind" },
        description: {
          az: "3 saniyə əvvəlki yerinə və canına qayıdır.",
          en: "Snap back to your position and HP from 3s ago.",
        },
        cooldownSec: 9,
      },
      e: {
        key: "E",
        name: { az: "Slow Bubble", en: "Slow Bubble" },
        description: {
          az: "Düşmənləri 4 saniyə 65% yavaşladır.",
          en: "Slows all enemies by 65% for 4 seconds.",
        },
        cooldownSec: 12,
      },
      x: {
        key: "X",
        name: { az: "Freeze Dome", en: "Freeze Dome" },
        description: {
          az: "Bütün düşmənləri 4.5 saniyə tam dondurur!",
          en: "Freezes every enemy in time for 4.5 seconds!",
        },
        cooldownSec: 28,
      },
    },
  },
  {
    id: "titan",
    name: "TITAN",
    role: { az: "Ağır Qalxan (Tank)", en: "Heavy Vanguard" },
    tagline: {
      az: "Güclü zireh, holoqram qalxan və dağıdıcı zərbə dalğası.",
      en: "Heavy armor, hologram barriers, and brutal shockwaves.",
    },
    accent: "#f59e0b",
    accentClass: "text-amber-300",
    bgGradient: "from-amber-500/30 via-orange-500/15 to-transparent",
    borderClass: "border-amber-400/50",
    maxHp: 170,
    maxShield: 90,
    moveSpeed: 9.2,
    stats: { attack: 78, defense: 98, mobility: 54 },
    weapon: {
      name: { az: "Plazma Şotqan", en: "Plasma Shotgun" },
      style: "shotgun",
      damage: 14,
      pellets: 7,
      fireRateMs: 650,
      magSize: 8,
      reloadMs: 1500,
      spread: 0.072,
      burstCount: 1,
      range: 48,
      color: "#fb923c",
    },
    abilities: {
      q: {
        key: "Q",
        name: { az: "Holo Barrier", en: "Holo Barrier" },
        description: {
          az: "Önündə düşmən atəşini kəsən enerji qalxanı açır.",
          en: "Deploys a front energy wall blocking incoming fire.",
        },
        cooldownSec: 8,
      },
      e: {
        key: "E",
        name: { az: "Ground Slam", en: "Ground Slam" },
        description: {
          az: "Yaxındakı düşmənləri geri atıb zədələyir.",
          en: "Shockwave knocks nearby enemies back with AoE damage.",
        },
        cooldownSec: 10,
      },
      x: {
        key: "X",
        name: { az: "Orbital Dome", en: "Orbital Dome" },
        description: {
          az: "5 saniyə zərərdən qoruyub can/qalxanı bərpa edir.",
          en: "5s invulnerability dome with rapid shield/HP regen.",
        },
        cooldownSec: 28,
      },
    },
  },
  {
    id: "volt",
    name: "VOLT",
    role: { az: "Texno-Mühəndis", en: "Tech Engineer" },
    tagline: {
      az: "Uçan avto-dron, elektrik tələsi və EMP dalğası.",
      en: "Hovering auto-turret, shock traps, and arena-wide EMP.",
    },
    accent: "#10b981",
    accentClass: "text-emerald-300",
    bgGradient: "from-emerald-500/30 via-teal-500/15 to-transparent",
    borderClass: "border-emerald-400/50",
    maxHp: 120,
    maxShield: 60,
    moveSpeed: 10.4,
    stats: { attack: 80, defense: 68, mobility: 78 },
    weapon: {
      name: { az: "Arc SMG", en: "Arc SMG" },
      style: "smg",
      damage: 17,
      pellets: 1,
      fireRateMs: 105,
      magSize: 32,
      reloadMs: 1250,
      spread: 0.025,
      burstCount: 1,
      range: 65,
      color: "#34d399",
    },
    abilities: {
      q: {
        key: "Q",
        name: { az: "Auto Drone", en: "Auto Drone" },
        description: {
          az: "Düşmənlərə özü atəş açan mini-dron göndərir.",
          en: "Deploys an orbiting drone that auto-fires at enemies.",
        },
        cooldownSec: 12,
      },
      e: {
        key: "E",
        name: { az: "Shock Zap", en: "Shock Zap" },
        description: {
          az: "Düşmənləri ildırımla vurub 2 saniyə dondurur.",
          en: "Chains lightning across enemies and stuns for 2s.",
        },
        cooldownSec: 10,
      },
      x: {
        key: "X",
        name: { az: "EMP Blackout", en: "EMP Blackout" },
        description: {
          az: "Bütün düşmənlərə ağır EMP zədəsi vurub susdurur.",
          en: "Massive EMP pulse damages and disables every enemy.",
        },
        cooldownSec: 26,
      },
    },
  },
  {
    id: "lyra",
    name: "LYRA",
    role: { az: "Hava Snayperi", en: "Aerial Marksman" },
    tagline: {
      az: "Yüksək sıçrayış, dəqiq Railgun və qravitasiya burulğanı.",
      en: "Sky-high boosts, lethal railgun shots, and gravity vortex.",
    },
    accent: "#f43f5e",
    accentClass: "text-rose-300",
    bgGradient: "from-rose-500/30 via-pink-500/15 to-transparent",
    borderClass: "border-rose-400/50",
    maxHp: 105,
    maxShield: 45,
    moveSpeed: 10.9,
    stats: { attack: 98, defense: 44, mobility: 92 },
    weapon: {
      name: { az: "Enerji Railgun", en: "Energy Railgun" },
      style: "railgun",
      damage: 88,
      pellets: 1,
      fireRateMs: 900,
      magSize: 5,
      reloadMs: 1450,
      spread: 0.001,
      burstCount: 1,
      range: 130,
      color: "#fb7185",
    },
    abilities: {
      q: {
        key: "Q",
        name: { az: "Jet Boost", en: "Jet Boost" },
        description: {
          az: "Havaya yüksək sıçrayış edərək üstünlük verir.",
          en: "Launches you high into the air for aerial snipes.",
        },
        cooldownSec: 6,
      },
      e: {
        key: "E",
        name: { az: "Flash Flare", en: "Flash Flare" },
        description: {
          az: "Düşmənləri 2.5 saniyə kor edib dayandırır.",
          en: "Blinds and halts enemies with a blinding solar flare.",
        },
        cooldownSec: 11,
      },
      x: {
        key: "X",
        name: { az: "Gravity Vortex", en: "Gravity Vortex" },
        description: {
          az: "Düşmənləri mərkəzə çəkib güclü zədə verir!",
          en: "Spawns a black hole pulling all enemies in for damage!",
        },
        cooldownSec: 28,
      },
    },
  },
];

export function getHero(id: HeroId): HeroSpec {
  return HEROES.find((h) => h.id === id) ?? HEROES[0];
}
