import { STANDARD_ENEMIES } from './src/utils/standardEnemies.js'

// 直接复制 evaluator.js 中的核心函数来debug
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
    shield: 0, invincible: 0,
    defenseFactor: 0, defenseTime: 0,
    critRate: 0, critRateTime: 0, nextCrit: false,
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
    aiTimer: 0, baseSpeed: 2.5,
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
  else if (unit.y + unit.radius > ARENA_H) { unit.y = ARENA_H - unit.radius; unit.vy = -Math.abs(unit.vy) }
}

function updateEnemyAI(enemy, target) {
  if (enemy.stun > 0 || enemy.fear > 0) return
  if (!target || target.hp <= 0) return
  const dx = target.x - enemy.x
  const dy = target.y - enemy.y
  let dist = Math.sqrt(dx * dx + dy * dy)
  if (dist < 0.1) return
  const nx = dx / dist
  const ny = dy / dist
  const baseSpeed = enemy.baseSpeed || 2.5
  let speedBuff = 1
  if (enemy.speedBuffTime > 0) speedBuff = enemy.speedBuffFactor || 1
  let vx, vy
  if (dist < 60) {
    const perpX = -ny
    const perpY = nx
    const dir = (Math.floor(enemy.aiTimer / 60) % 2 === 0) ? 1 : -1
    vx = perpX * baseSpeed * 1.2 * speedBuff * dir + nx * 0.3
    vy = perpY * baseSpeed * 1.2 * speedBuff * dir + ny * 0.3
    enemy.aiTimer++
  } else {
    const speed = Math.min(4.5 * speedBuff, baseSpeed + 30 / (dist + 20))
    const wobble = Math.sin(enemy.aiTimer * 0.05) * 0.3
    vx = nx * speed + wobble * ny
    vy = ny * speed - wobble * nx
    enemy.aiTimer++
  }
  enemy.vx = vx
  enemy.vy = vy
}

function checkCircleCollision(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const dist = Math.sqrt(dx * dx + dy * dy)
  return dist < a.radius + b.radius
}

function computeDamage(rawAmount, target, attacker) {
  if (rawAmount <= 0) return 0
  if (target.invincible > 0) return 0
  let amount = rawAmount
  if (target.defenseFactor > 0) {
    amount = Math.round(amount * (1 - target.defenseFactor))
  }
  const atk = attacker
  if (atk && atk.faction !== target.faction) {
    const isCrit = atk.nextCrit || (atk.critRate > 0 && Math.random() < atk.critRate)
    if (isCrit) {
      amount = Math.round(amount * 1.8)
      if (atk.nextCrit) atk.nextCrit = false
    }
  }
  if (target.mark > 0) {
    amount = Math.round(amount * (1 + target.mark))
  }
  let actual = amount
  if (target.shield > 0) {
    if (target.shield >= actual) { target.shield -= actual; actual = 0 }
    else { actual -= target.shield; target.shield = 0 }
  }
  if (target.reflect > 0 && actual > 0 && atk) {
    const reflectDmg = Math.round(actual * target.reflect)
    atk.hp -= reflectDmg
  }
  return actual
}

function handleCombatCollision(a, b, t) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let dist = Math.sqrt(dx * dx + dy * dy)
  if (dist < 0.001) { dist = 0.001 }
  const nx = dx / dist
  const ny = dy / dist
  const overlap = (a.radius + b.radius) - dist
  if (overlap > 0) {
    a.x -= nx * overlap * 0.5
    a.y -= ny * overlap * 0.5
    b.x += nx * overlap * 0.5
    b.y += ny * overlap * 0.5
  }
  const dvx = a.vx - b.vx
  const dvy = a.vy - b.vy
  const dvDotN = dvx * nx + dvy * ny
  if (dvDotN > 0) {
    const bounce = 0.85
    a.vx -= bounce * dvDotN * nx
    a.vy -= bounce * dvDotN * ny
    b.vx += bounce * dvDotN * nx
    b.vy += bounce * dvDotN * ny
  }
  const cooldown = 0.5
  if (t - a.lastCollisionTime < cooldown) return
  a.lastCollisionTime = t
  b.lastCollisionTime = t
  const relSpeed = Math.sqrt((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2)
  const speedFactor = Math.min(1.2, Math.max(0.3, relSpeed / 6))
  const dmgA = Math.round(a.attack * speedFactor)
  const dmgB = Math.round(b.attack * speedFactor)
  const dealtToB = computeDamage(dmgA, b, a)
  b.hp -= dealtToB
  const dealtToA = computeDamage(dmgB, a, b)
  a.hp -= dealtToA
  return { dealtToA, dealtToB, speedFactor }
}

function updateStatusEffects(unit, dt) {
  if (unit.invincible > 0) unit.invincible = Math.max(0, unit.invincible - dt)
  if (unit.defenseTime > 0) {
    unit.defenseTime -= dt
    if (unit.defenseTime <= 0) { unit.defenseFactor = 0 }
  }
  if (unit.critRateTime > 0) {
    unit.critRateTime -= dt
    if (unit.critRateTime <= 0) { unit.critRate = 0 }
  }
  if (unit.cdrTime > 0) {
    unit.cdrTime -= dt
    if (unit.cdrTime <= 0) { unit.cdrFactor = 0 }
  }
  if (unit.stun > 0) unit.stun = Math.max(0, unit.stun - dt)
  if (unit.fear > 0) unit.fear = Math.max(0, unit.fear - dt)
  if (unit.berserkTime > 0) {
    unit.berserkTime -= dt
    if (unit.berserkTime <= 0) {
      unit.berserkFactor = 0
      unit.attack = unit.baseAttack + unit.attackBuff
    }
  }
  if (unit.attackBuffTime > 0) {
    unit.attackBuffTime -= dt
    if (unit.attackBuffTime <= 0) {
      unit.attackBuff = 0
      unit.attack = unit.baseAttack + (unit.berserkFactor > 0 ? Math.round(unit.baseAttack * unit.berserkFactor) : 0)
    }
  }
  if (unit.regenTime > 0) {
    unit.regenTime -= dt
    unit.hp = Math.min(unit.maxHp, unit.hp + unit.regen * dt)
    if (unit.regenTime <= 0) { unit.regen = 0 }
  }
  if (unit.reflectTime > 0) {
    unit.reflectTime -= dt
    if (unit.reflectTime <= 0) { unit.reflect = 0 }
  }
  if (unit.poisonTime > 0) {
    unit.poisonTime -= dt
    unit.hp -= unit.poison * dt
    if (unit.poisonTime <= 0) { unit.poison = 0 }
  }
  if (unit.freezeTime > 0) {
    unit.freezeTime -= dt
    if (unit.freezeTime <= 0) { unit.freeze = 0 }
  }
  if (unit.markTime > 0) {
    unit.markTime -= dt
    if (unit.markTime <= 0) { unit.mark = 0 }
  }
}

function executeSkillActions(actions, self, target, projectiles) {
  for (const action of actions) {
    if (!action || !action.type) continue
    switch (action.type) {
      case 'heal': {
        const amt = action.amount || 20
        self.hp = Math.min(self.maxHp, self.hp + amt)
        break
      }
      case 'shield': {
        self.shield += action.amount || 20
        break
      }
      case 'guaranteed_crit': {
        self.nextCrit = true
        break
      }
      case 'shoot_bullet': {
        const dx = target.x - self.x
        const dy = target.y - self.y
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const spd = Math.sqrt((action.speedX || 5) ** 2 + (action.speedY || 0) ** 2) || 5
        projectiles.push({
          x: self.x, y: self.y,
          vx: (dx / dist) * spd, vy: (dy / dist) * spd,
          radius: 8, attack: action.attack || 5,
          hp: action.hp || 30, life: 5,
          owner: self.faction
        })
        break
      }
      case 'poison': {
        target.poison = action.damage || action.dps || 5
        target.poisonTime = action.duration || 4
        break
      }
      case 'aoe_damage': {
        const range = action.range || 80
        const dx = target.x - self.x
        const dy = target.y - self.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < range + target.radius) {
          const dmg = computeDamage(action.damage || 15, target, self)
          target.hp -= dmg
        }
        break
      }
      case 'freeze': {
        target.freeze = 1
        target.freezeTime = action.duration || 2
        break
      }
      case 'lifesteal': {
        const steal = action.amount || 10
        target.hp -= steal
        self.hp = Math.min(self.maxHp, self.hp + steal)
        break
      }
      case 'berserk': {
        self.berserkFactor = (action.percent || 50) / 100
        self.berserkTime = action.duration || 5
        self.attack = self.baseAttack + self.attackBuff + Math.round(self.baseAttack * self.berserkFactor)
        break
      }
      case 'raise_defense': {
        self.defenseFactor = (action.percent || 30) / 100
        self.defenseTime = action.duration || 4
        break
      }
    }
  }
}

function bindActionsToUnit(unit, logic) {
  unit.timedSkills = []
  if (logic.everySecondsActions) {
    for (const cfg of logic.everySecondsActions) {
      unit.timedSkills.push({
        interval: cfg.interval || 2,
        actions: cfg.actions || [],
        nextTrigger: cfg.interval || 2
      })
    }
  }
  unit.onDamageTakenActions = logic.onDamageTakenActions || []
  unit.onKillActions = logic.onKillActions || []
  unit.whenHpBelowActions = logic.whenHpBelowActions ? JSON.parse(JSON.stringify(logic.whenHpBelowActions)) : []
  unit.nearbyEnemyActions = logic.nearbyEnemyActions || []
  unit.onCollisionActions = logic.onCollisionActions || []
  unit.energyFullActions = logic.onEnergyFullActions || []
}

function processTimedSkills(unit, opponent, projectiles, t) {
  if (unit.stun > 0) return
  for (const skill of unit.timedSkills) {
    if (t >= skill.nextTrigger) {
      executeSkillActions(skill.actions, unit, opponent, projectiles)
      const cdrMult = unit.cdrFactor > 0 ? (1 - unit.cdrFactor) : 1
      skill.nextTrigger = t + skill.interval * cdrMult
    }
  }
  if (unit.whenHpBelowActions && unit.whenHpBelowActions.length > 0) {
    for (const cfg of unit.whenHpBelowActions) {
      const threshold = cfg.percent || cfg.threshold || 30
      const ratio = unit.hp / unit.maxHp * 100
      if (ratio < threshold && !cfg._triggered) {
        cfg._triggered = true
        executeSkillActions(cfg.actions || [], unit, opponent, projectiles)
      }
      if (ratio >= threshold) cfg._triggered = false
    }
  }
}

function runBattle(playerLogic, enemyLogic, enemyName) {
  const player = createCombatant(playerLogic, 'player', ARENA_W * 0.3, ARENA_H / 2, 28)
  const enemy = createCombatant(enemyLogic, 'enemy', ARENA_W * 0.7, ARENA_H / 2, 28)
  bindActionsToUnit(player, playerLogic)
  bindActionsToUnit(enemy, enemyLogic)

  const projectiles = []
  let frame = 0
  let collisionCount = 0
  let totalPlayerDmg = 0
  let totalEnemyDmg = 0

  console.log(`\n=== 对战 ${enemyName} ===`)
  console.log(`玩家: HP=${player.maxHp}, ATK=${player.attack}`)
  console.log(`敌人: HP=${enemy.maxHp}, ATK=${enemy.attack}`)

  while (frame < MAX_FRAMES) {
    const t = frame * FRAME_DT

    updateEnemyAI(enemy, player)
    updateEnemyAI(player, enemy)

    updatePosition(player)
    updatePosition(enemy)

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i]
      p.x += p.vx * FRAME_DT * 10
      p.y += p.vy * FRAME_DT * 10
      p.life -= FRAME_DT
      if (p.life <= 0 || p.x < -50 || p.x > ARENA_W + 50 || p.y < -50 || p.y > ARENA_H + 50) {
        projectiles.splice(i, 1)
      }
    }

    processTimedSkills(player, enemy, projectiles, t)
    processTimedSkills(enemy, player, projectiles, t)

    updateStatusEffects(player, FRAME_DT)
    updateStatusEffects(enemy, FRAME_DT)

    if (checkCircleCollision(player, enemy)) {
      const pvp = player.hp
      const evp = enemy.hp
      const result = handleCombatCollision(player, enemy, t)
      if (result) {
        collisionCount++
        totalPlayerDmg += result.dealtToB
        totalEnemyDmg += result.dealtToA
      }
    }

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i]
      const target = p.owner === 'player' ? enemy : player
      const dx = p.x - target.x
      const dy = p.y - target.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < p.radius + target.radius) {
        const dmg = computeDamage(p.attack, target, p.owner === 'player' ? player : enemy)
        target.hp -= dmg
        if (p.owner === 'player') totalPlayerDmg += dmg
        else totalEnemyDmg += dmg
        projectiles.splice(i, 1)
        if (target.hp <= 0) break
      }
    }

    if (player.hp <= 0 && enemy.hp <= 0) {
      console.log(`  结果: 平局 (t=${t.toFixed(1)}s)`)
      console.log(`  碰撞次数: ${collisionCount}`)
      console.log(`  玩家总输出: ${totalPlayerDmg}, 敌人总输出: ${totalEnemyDmg}`)
      return 'draw'
    }
    if (player.hp <= 0) {
      console.log(`  结果: 玩家输 (t=${t.toFixed(1)}s)`)
      console.log(`  敌人剩${Math.round(enemy.hp)}HP`)
      console.log(`  碰撞次数: ${collisionCount}`)
      console.log(`  玩家总输出: ${totalPlayerDmg}, 敌人总输出: ${totalEnemyDmg}`)
      return 'lose'
    }
    if (enemy.hp <= 0) {
      console.log(`  结果: 玩家赢 (t=${t.toFixed(1)}s)`)
      console.log(`  玩家剩${Math.round(player.hp)}HP`)
      console.log(`  碰撞次数: ${collisionCount}`)
      console.log(`  玩家总输出: ${totalPlayerDmg}, 敌人总输出: ${totalEnemyDmg}`)
      return 'win'
    }

    frame++
  }

  console.log(`  结果: 超时 (60s)`)
  console.log(`  玩家剩${Math.round(player.hp)}/${player.maxHp} HP (${Math.round(player.hp/player.maxHp*100)}%)`)
  console.log(`  敌人剩${Math.round(enemy.hp)}/${enemy.maxHp} HP (${Math.round(enemy.hp/enemy.maxHp*100)}%)`)
  console.log(`  碰撞次数: ${collisionCount}`)
  console.log(`  玩家总输出: ${totalPlayerDmg}, 敌人总输出: ${totalEnemyDmg}`)
  const playerHpRatio = player.hp / player.maxHp
  const enemyHpRatio = enemy.hp / enemy.maxHp
  if (playerHpRatio > enemyHpRatio + 0.1) { console.log('  判定: 玩家赢(血量优势)'); return 'win' }
  if (enemyHpRatio > playerHpRatio + 0.1) { console.log('  判定: 玩家输(血量劣势)'); return 'lose' }
  console.log('  判定: 平局(血量接近)')
  return 'draw'
}

const playerLogic = {
  speedX: 3, speedY: -2, attack: 10, hp: 100,
  bounceAngle: 0, bounceSpeed: 0.8,
  everySecondsActions: [], onKillActions: [], onDamageTakenActions: [],
  whenHpBelowActions: [], nearbyEnemyActions: [], onCollisionActions: [], onEnergyFullActions: []
}

// 测试每个敌人
for (const [id, enemy] of Object.entries(STANDARD_ENEMIES)) {
  runBattle(playerLogic, enemy.logic, enemy.name)
}
