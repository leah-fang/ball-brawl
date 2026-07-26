import { STANDARD_ENEMIES } from './src/utils/standardEnemies.js'

const ARENA_W = 500
const ARENA_H = 400
const FRAME_DT = 0.1
const MAX_FRAMES = 600

function createCombatant(logic, faction, x, y, radius) {
  const unit = {
    faction,
    x, y, radius,
    vx: logic.speedX || 0,
    vy: logic.speedY || 0,
    maxHp: logic.hp || 100,
    hp: logic.hp || 100,
    baseAttack: logic.attack || 10,
    attack: logic.attack || 10,
    energy: 0, maxEnergy: 100,
    shield: 0, shieldTime: 0,
    invincible: 0,
    defenseFactor: 0, defenseTime: 0,
    critRate: 0, critRateTime: 0,
    nextCrit: false,
    cdrFactor: 0, cdrTime: 0,
    stun: 0, fear: 0,
    berserkFactor: 0, berserkTime: 0,
    regen: 0, regenTime: 0,
    reflect: 0, reflectTime: 0,
    poison: 0, poisonTime: 0,
    freeze: 0, freezeTime: 0,
    mark: 0, markTime: 0,
    attackBuff: 0, attackBuffTime: 0,
    speedBuffFactor: 1, speedBuffTime: 0,
    aiTimer: 0,
    baseSpeed: 2.5,
    timedSkills: [],
    lastCollisionTime: 0,
    _onKillTriggered: false,
    _energyFullTriggered: false,
  }
  return unit
}

function updatePosition(unit) {
  if (unit.stun > 0) return
  unit.x += unit.vx * FRAME_DT * 10
  unit.y += unit.vy * FRAME_DT * 10
  if (unit.x - unit.radius < 0) { unit.x = unit.radius; unit.vx = Math.abs(unit.vx) }
  else if (unit.x + unit.radius > ARENA_W) { unit.x = ARENA_W - unit.radius; unit.vx = -Math.abs(unit.vx) }
  if (unit.y - unit.radius < 0) { unit.y = unit.radius; unit.vy = Math.abs(unit.vy) }
  else if (unit.y + unit.radius > ARENA_H) { unit