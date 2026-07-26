import { STANDARD_ENEMIES, EVALUATION_CONFIG, getDebuffInfo } from './standardEnemies.js'

// ============================================================
// 评测系统 v2.0 — 真实战斗模拟
// 核心原理：
//   1. 每个对手模拟 10 场独立战斗，每场 60 秒上限（600 帧，0.1s/帧）
//   2. 模拟物理运动、墙壁反弹、圆形碰撞检测
//   3. 5层伤害判定链：无敌→防御减免→暴击→标记加成→护盾吸收→反伤
//   4. 状态效果：护盾/狂暴/防御/暴击率/减冷却/眩晕/恐惧/治疗等
//   5. 事件触发：定时技能、击杀、受伤、低血量、附近敌人
//   6. 召唤物与子弹计入输出
//   7. 10场取平均胜率，5个敌人取总平均
// ============================================================

export function evaluatePlayer(playerLogic, enemyId = null, onProgress = null) {
  const enemies = enemyId
    ? [STANDARD_ENEMIES[enemyId]].filter(Boolean)
    : Object.values(STANDARD_ENEMIES)

  const results = []

  for (let ei = 0; ei < enemies.length; ei++) {
    const enemy = enemies[ei]
    if (onProgress) {
      onProgress({
        currentEnemy: enemy.name,
        progress: ei / enemies.length,
        message: `正在评测 ${enemy.name}...`
      })
    }

    let wins = 0
    let losses = 0
    let draws = 0

    for (let i = 0; i < EVALUATION_CONFIG.totalRounds; i++) {
      const debug = false
      const result = runBattleSimulation(playerLogic, enemy.logic, debug)
      if (result === 'win') wins++
      else if (result === 'lose') losses++
      else draws++
    }

    const winRate = Math.round((wins / EVALUATION_CONFIG.totalRounds) * 100)

    results.push({
      enemyId: enemy.id,
      enemyName: enemy.name,
      enemyDifficulty: enemy.difficulty,
      enemyColor: enemy.color,
      wins,
      losses,
      draws,
      totalRounds: EVALUATION_CONFIG.totalRounds,
      winRate
    })
  }

  const avgWinRate = Math.round(results.reduce((sum, r) => sum + r.winRate, 0) / results.length)
  const debuffInfo = getDebuffInfo(avgWinRate)

  return {
    results,
    avgWinRate,
    debuffInfo,
    totalMatches: results.length * EVALUATION_CONFIG.totalRounds,
    timestamp: Date.now()
  }
}

// ============================================================
// 单场战斗模拟器
// ============================================================
const ARENA_W = 500
const ARENA_H = 400
const FRAME_DT = 0.1
const MAX_FRAMES = 600

// 创建战斗单位
function createCombatant(logic, faction, x, y, radius) {
  const unit = {
    faction,
    x,
    y,
    radius,
    vx: logic.speedX || 0,
    vy: logic.speedY || 0,
    maxHp: logic.hp || 100,
    hp: logic.hp || 100,
    baseAttack: logic.attack || 10,
    attack: logic.attack || 10,
    energy: 0,
    maxEnergy: 100,
    // 状态效果
    shield: 0,
    shieldTime: 0,
    invincible: 0,
    defenseFactor: 0,
    defenseTime: 0,
    critRate: 0,
    critRateTime: 0,
    nextCrit: false,
    cdrFactor: 0,
    cdrTime: 0,
    stun: 0,
    fear: 0,
    berserkFactor: 0,
    berserkTime: 0,
    regen: 0,
    regenTime: 0,
    reflect: 0,
    reflectTime: 0,
    poison: 0,
    poisonTime: 0,
    freeze: 0,
    freezeTime: 0,
    mark: 0,
    markTime: 0,
    attackBuff: 0,
    attackBuffTime: 0,
    speedBuffFactor: 1,
    speedBuffTime: 0,
    aiTimer: 0,
    baseSpeed: Math.max(2.5, Math.sqrt((logic.speedX || 0) ** 2 + (logic.speedY || 0) ** 2) * 1.2),
    // 冷却管理
    timedSkills: [],
    lastCollisionTime: 0,
    _onKillTriggered: false,
    _energyFullTriggered: false,
  }
  return unit
}

// 位置更新（墙壁反弹）
function updatePosition(unit) {
  if (unit.stun > 0) return
  unit.x += unit.vx * FRAME_DT * 10
  unit.y += unit.vy * FRAME_DT * 10

  if (unit.x - unit.radius < 0) {
    unit.x = unit.radius
    unit.vx = Math.abs(unit.vx)
  } else if (unit.x + unit.radius > ARENA_W) {
    unit.x = ARENA_W - unit.radius
    unit.vx = -Math.abs(unit.vx)
  }
  if (unit.y - unit.radius < 0) {
    unit.y = unit.radius
    unit.vy = Math.abs(unit.vy)
  } else if (unit.y + unit.radius > ARENA_H) {
    unit.y = ARENA_H - unit.radius
    unit.vy = -Math.abs(unit.vy)
  }
}

// 通用 AI：追踪目标（主动冲撞，保持碰撞压力）
// 玩家和敌人都用这个，确保碰撞频率对等
function updateCombatantAI(self, target) {
  if (self.stun > 0 || self.fear > 0) return
  if (!target || target.hp <= 0) return

  const dx = target.x - self.x
  const dy = target.y - self.y
  let dist = Math.sqrt(dx * dx + dy * dy)
  if (dist < 0.1) return

  const nx = dx / dist
  const ny = dy / dist
  // baseSpeed 由初始速度决定，保证玩家和敌人各有快慢
  const baseSpeed = self.baseSpeed || 2.5
  let speedBuff = 1
  if (self.speedBuffTime > 0) speedBuff = self.speedBuffFactor || 1

  let vx, vy
  if (dist < 80) {
    // 近距离：加速冲撞
    const speed = Math.min(5 * speedBuff, baseSpeed * 1.8)
    const wobble = Math.sin(self.aiTimer * 0.1) * 0.15
    vx = nx * speed + wobble * ny
    vy = ny * speed - wobble * nx
    self.aiTimer++
  } else {
    // 远距离：追踪 + 蛇形
    const speed = Math.min(4.5 * speedBuff, baseSpeed + 30 / (dist + 20))
    const wobble = Math.sin(self.aiTimer * 0.05) * 0.3
    vx = nx * speed + wobble * ny
    vy = ny * speed - wobble * nx
    self.aiTimer++
  }

  self.vx = vx
  self.vy = vy
}

// 保留旧名称兼容
function updateEnemyAI(enemy, target) {
  updateCombatantAI(enemy, target)
}

// 圆形碰撞检测
function checkCircleCollision(a, b) {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const dist = Math.sqrt(dx * dx + dy * dy)
  return dist < a.radius + b.radius
}

// 战斗碰撞处理（每 0.5 秒最多触发一次伤害 + 弹性分离）
function handleCombatCollision(a, b, t) {
  // 弹性分离（每帧都做，防止重叠穿透）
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
  // 弹性碰撞（速度沿法线交换分量，模拟完全弹性碰撞）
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
  if (t - a.lastCollisionTime < cooldown) return null
  a.lastCollisionTime = t
  b.lastCollisionTime = t

  // 相对速度影响伤害（模拟 speedFactor）
  const relSpeed = Math.sqrt((a.vx - b.vx) ** 2 + (a.vy - b.vy) ** 2)
  const speedFactor = Math.min(1.2, Math.max(0.3, relSpeed / 6))

  const dmgA = Math.round(a.attack * speedFactor)
  const dmgB = Math.round(b.attack * speedFactor)

  const dealtToB = computeDamage(dmgA, b, a, a)
  b.hp -= dealtToB

  const dealtToA = computeDamage(dmgB, a, b, b)
  a.hp -= dealtToA

  // 能量获取
  a.energy = Math.min(a.maxEnergy, a.energy + Math.max(1, Math.round(dealtToB * 0.15)) + Math.max(1, Math.round(dealtToA * 0.1)))
  b.energy = Math.min(b.maxEnergy, b.energy + Math.max(1, Math.round(dealtToA * 0.15)) + Math.max(1, Math.round(dealtToB * 0.1)))

  // 受伤事件触发
  if (dealtToA > 0) triggerOnDamageTaken(a, b)
  if (dealtToB > 0) triggerOnDamageTaken(b, a)

  // 碰撞事件触发
  triggerOnCollision(a, b)
  triggerOnCollision(b, a)

  return { dealtToA, dealtToB }
}

// 5层伤害判定链：无敌→防御减免→暴击→标记加成→护盾吸收→反伤
function computeDamage(rawAmount, target, attacker, ...rest) {
  if (rawAmount <= 0) return 0

  // 1. 无敌
  if (target.invincible > 0) return 0

  let amount = rawAmount

  // 2. 防御减免
  if (target.defenseFactor > 0) {
    amount = Math.round(amount * (1 - target.defenseFactor))
  }

  // 3. 暴击（攻击方）
  const atk = attacker
  if (atk && atk.faction !== target.faction) {
    const isCrit = atk.nextCrit || (atk.critRate > 0 && Math.random() < atk.critRate)
    if (isCrit) {
      amount = Math.round(amount * 1.8)
      if (atk.nextCrit) atk.nextCrit = false
    }
  }

  // 4. 标记加成
  if (target.mark > 0) {
    amount = Math.round(amount * (1 + target.mark))
  }

  let actual = amount

  // 5. 护盾吸收
  if (target.shield > 0) {
    if (target.shield >= actual) {
      target.shield -= actual
      actual = 0
    } else {
      actual -= target.shield
      target.shield = 0
    }
  }

  // 6. 反伤
  if (target.reflect > 0 && actual > 0 && atk) {
    const reflectDmg = Math.round(actual * target.reflect)
    atk.hp -= reflectDmg
  }

  return actual
}

// 状态效果更新
function updateStatusEffects(unit, dt) {
  if (unit.invincible > 0) unit.invincible = Math.max(0, unit.invincible - dt)
  if (unit.shieldTime > 0) {
    unit.shieldTime -= dt
    if (unit.shieldTime <= 0) { unit.shield = 0 }
  }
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

// ============================================================
// 定时技能系统
// ============================================================
function processTimedSkills(unit, opponent, projectiles, t) {
  if (unit.stun > 0) return
  for (const skill of unit.timedSkills) {
    if (t >= skill.nextTrigger) {
      executeSkillActions(skill.actions, unit, opponent, projectiles)
      // 计算下次触发时间（考虑CDR）
      const cdrMult = unit.cdrFactor > 0 ? (1 - unit.cdrFactor) : 1
      skill.nextTrigger = t + skill.interval * cdrMult
    }
  }

  // 能量满事件
  if (unit.energy >= unit.maxEnergy && !unit._energyFullTriggered) {
    unit._energyFullTriggered = true
    if (unit.energyFullActions && unit.energyFullActions.length > 0) {
      for (const cfg of unit.energyFullActions) {
        executeSkillActions(cfg.actions || [], unit, opponent, projectiles)
      }
    }
  }
  if (unit.energy < unit.maxEnergy) {
    unit._energyFullTriggered = false
  }

  // 低血量事件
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

function triggerOnDamageTaken(unit, attacker) {
  if (unit.onDamageTakenActions) {
    for (const cfg of unit.onDamageTakenActions) {
      executeSkillActions(cfg.actions || [], unit, attacker, [])
    }
  }
}

function triggerOnCollision(unit, other) {
  if (unit.onCollisionActions) {
    for (const cfg of unit.onCollisionActions) {
      executeSkillActions(cfg.actions || [], unit, other, [])
    }
  }
}

// 执行一组技能动作
function executeSkillActions(actions, self, target, projectiles) {
  for (const action of actions) {
    if (!action || !action.type) continue
    switch (action.type) {
      case 'heal': {
        const amt = action.amount || 20
        self.hp = Math.min(self.maxHp, self.hp + amt)
        break
      }
      case 'regen': {
        self.regen = action.amount || 10
        self.regenTime = action.duration || 5
        break
      }
      case 'shield': {
        self.shield += action.amount || 20
        self.shieldTime = Math.max(self.shieldTime, action.duration || 4)
        break
      }
      case 'reflect_damage': {
        self.reflect = (action.percent || 20) / 100
        self.reflectTime = action.duration || 3
        break
      }
      case 'raise_defense': {
        self.defenseFactor = (action.percent || 30) / 100
        self.defenseTime = action.duration || 4
        break
      }
      case 'invincible': {
        self.invincible = Math.max(self.invincible, action.duration || 2)
        break
      }
      case 'buff_attack': {
        const amt = action.amount || 10
        const dur = action.duration || 3
        if (dur > self.attackBuffTime || amt > self.attackBuff) {
          self.attackBuff = Math.max(self.attackBuff, amt)
          self.attackBuffTime = Math.max(self.attackBuffTime, dur)
        }
        self.attack = self.baseAttack + self.attackBuff + (self.berserkFactor > 0 ? Math.round(self.baseAttack * self.berserkFactor) : 0)
        break
      }
      case 'berserk': {
        self.berserkFactor = (action.percent || 50) / 100
        self.berserkTime = action.duration || 5
        self.attack = self.baseAttack + self.attackBuff + Math.round(self.baseAttack * self.berserkFactor)
        break
      }
      case 'crit_rate': {
        self.critRate = (action.percent || 30) / 100
        self.critRateTime = action.duration || 5
        break
      }
      case 'guaranteed_crit': {
        self.nextCrit = true
        break
      }
      case 'cooldown_reduction': {
        self.cdrFactor = (action.percent || 30) / 100
        self.cdrTime = action.duration || 5
        break
      }
      case 'shoot_bullet': {
        const dx = target.x - self.x
        const dy = target.y - self.y
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        const spd = Math.sqrt((action.speedX || 5) ** 2 + (action.speedY || 0) ** 2) || 5
        projectiles.push({
          x: self.x,
          y: self.y,
          vx: (dx / dist) * spd,
          vy: (dy / dist) * spd,
          radius: 8,
          attack: action.attack || 5,
          hp: action.hp || 30,
          life: 5,
          owner: self.faction
        })
        break
      }
      case 'summon_turret':
      case 'summon_warrior':
      case 'summon_follower':
      case 'summon_chaser':
      case 'summon_trap':
      case 'summon_growing': {
        const baseDmg = (action.attack || 8) * 0.5
        const dx = target.x - self.x
        const dy = target.y - self.y
        const dist = Math.sqrt(dx * dx + dy * dy) || 1
        projectiles.push({
          x: self.x + (dx / dist) * 30,
          y: self.y + (dy / dist) * 30,
          vx: (dx / dist) * 3,
          vy: (dy / dist) * 3,
          radius: 12,
          attack: baseDmg,
          hp: 50,
          life: 8,
          owner: self.faction
        })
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
      case 'damage_target': {
        const dmg = computeDamage(action.damage || 10, target, self)
        target.hp -= dmg
        break
      }
      case 'true_damage': {
        const dmg = action.damage || 15
        if (target.invincible > 0) break
        let actual = dmg
        if (target.shield > 0) {
          if (target.shield >= actual) { target.shield -= actual; actual = 0 }
          else { actual -= target.shield; target.shield = 0 }
        }
        target.hp -= actual
        break
      }
      case 'poison': {
        target.poison = action.damage || action.dps || 5
        target.poisonTime = action.duration || 4
        break
      }
      case 'freeze': {
        target.freeze = 1
        target.freezeTime = action.duration || 2
        break
      }
      case 'stun_target': {
        target.stun = Math.max(target.stun, action.duration || 1.5)
        break
      }
      case 'fear_target': {
        target.fear = Math.max(target.fear, action.duration || 2)
        break
      }
      case 'mark_target': {
        target.mark = (action.percent || 20) / 100
        target.markTime = action.duration || 4
        break
      }
      case 'lifesteal': {
        const steal = action.amount || 10
        target.hp -= steal
        self.hp = Math.min(self.maxHp, self.hp + steal)
        break
      }
      case 'gain_energy': {
        self.energy = Math.min(self.maxEnergy, self.energy + (action.amount || 20))
        break
      }
      case 'spend_energy': {
        const cost = action.cost || 30
        if (self.energy >= cost) {
          self.energy -= cost
          if (action.nestedActions && action.nestedActions.length > 0) {
            executeSkillActions(action.nestedActions, self, target, projectiles)
          }
        }
        break
      }
      case 'probability': {
        const prob = (action.prob || 50) / 100
        if (Math.random() < prob && action.nestedActions) {
          executeSkillActions(action.nestedActions, self, target, projectiles)
        }
        break
      }
      case 'repeat': {
        const count = action.count || 3
        for (let i = 0; i < count; i++) {
          if (action.nestedActions) {
            executeSkillActions(action.nestedActions, self, target, projectiles)
          }
        }
        break
      }
      case 'permanent_growth': {
        const atkGain = action.atkGain || 3
        const hpGain = action.hpGain || 10
        self.baseAttack += atkGain
        self.attack += atkGain
        self.maxHp += hpGain
        self.hp = Math.min(self.maxHp, self.hp + hpGain)
        break
      }
      case 'reset_skills': {
        // 重置所有定时技能（立即触发下一次）
        for (const skill of self.timedSkills) {
          skill.nextTrigger = 0
        }
        break
      }
      case 'dash':
      case 'blink': {
        // 简化：瞬间位移 + 短暂无敌
        self.invincible = Math.max(self.invincible, 0.5)
        break
      }
      case 'path_cruise': {
        // 路径巡航简化为加速效果
        break
      }
      case 'chain_lightning': {
        // 链式闪电：对目标造成伤害
        const dmg = computeDamage(action.damage || 12, target, self)
        target.hp -= dmg
        break
      }
      case 'execute_kill': {
        // 斩杀：目标血量低于阈值时造成巨额伤害
        const threshold = (action.threshold || 20) / 100
        if (target.hp / target.maxHp < threshold) {
          target.hp -= target.maxHp * 0.5
        }
        break
      }
      case 'knockback':
      case 'pull_target':
      case 'chain_bind':
      case 'sticky_target':
      case 'tornado':
      case 'leave_trail': {
        // 控制类简化：施加短暂减速/标记
        target.mark = Math.max(target.mark, 0.1)
        target.markTime = Math.max(target.markTime, 2)
        break
      }
      // 变量/随机类简化处理
      case 'set_variable':
      case 'modify_variable':
      case 'random_int':
      case 'random_float':
      case 'use_random_as_value':
      case 'buff_speed': {
        // 简化：忽略非核心战斗变量
        break
      }
    }
  }
}

// ============================================================
// 解析 logic 配置，将 actions 绑定到 unit
// ============================================================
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

// 包装 createCombatant
function createCombatantWithActions(logic, faction, x, y, radius) {
  const unit = createCombatant(logic, faction, x, y, radius)
  bindActionsToUnit(unit, logic)
  return unit
}

// 重写 runBattleSimulation 使用新的创建函数
function runBattleSimulation(playerLogic, enemyLogic, debug) {
  const player = createCombatantWithActions(playerLogic, 'player', ARENA_W * 0.3, ARENA_H / 2, 28)
  const enemy = createCombatantWithActions(enemyLogic, 'enemy', ARENA_W * 0.7, ARENA_H / 2, 28)

  const projectiles = []
  let frame = 0
  let collisionCount = 0
  let lastPlayerHp = player.hp
  let lastEnemyHp = enemy.hp

  while (frame < MAX_FRAMES) {
    const t = frame * FRAME_DT

    // 玩家和敌人都有AI追踪，确保碰撞频率对等
    updateCombatantAI(player, enemy)
    updateCombatantAI(enemy, player)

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

    let battleEnded = false

    if (checkCircleCollision(player, enemy)) {
      const result = handleCombatCollision(player, enemy, t)
      if (result) {
        collisionCount++
        if (debug) {
          console.log('  [碰撞 #' + collisionCount + '] t=' + t.toFixed(1) +
            ' 玩家HP=' + Math.round(player.hp) + ' 敌人HP=' + Math.round(enemy.hp) +
            ' 玩家ATK=' + player.attack + ' 敌人ATK=' + enemy.attack)
        }
        // 碰撞后立即检查死亡（攻击方先出手，防守方后死算攻击方赢）
        if (enemy.hp <= 0 && player.hp > 0) {
          if (debug) console.log('  结果: 玩家赢(碰撞击杀), 碰撞' + collisionCount + '次')
          return 'win'
        }
        if (player.hp <= 0 && enemy.hp > 0) {
          if (debug) console.log('  结果: 玩家输(碰撞击杀), 敌人剩' + Math.round(enemy.hp) + 'HP, 碰撞' + collisionCount + '次')
          return 'lose'
        }
        // 双方同时死亡：按剩余血量判定，血量高的赢
        if (player.hp <= 0 && enemy.hp <= 0) {
          const playerRemain = player.hp / player.maxHp
          const enemyRemain = enemy.hp / enemy.maxHp
          if (playerRemain > enemyRemain) {
            if (debug) console.log('  结果: 玩家赢(同归于尽,血量优势), 碰撞' + collisionCount + '次')
            return 'win'
          } else if (enemyRemain > playerRemain) {
            if (debug) console.log('  结果: 玩家输(同归于尽,血量劣势), 碰撞' + collisionCount + '次')
            return 'lose'
          } else {
            if (debug) console.log('  结果: 平局(同归于尽), 碰撞' + collisionCount + '次')
            return 'draw'
          }
        }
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
        projectiles.splice(i, 1)
        if (target.hp <= 0) {
          if (p.owner === 'player') {
            if (debug) console.log('  结果: 玩家赢(子弹击杀)')
            return 'win'
          } else {
            if (debug) console.log('  结果: 玩家输(子弹击杀)')
            return 'lose'
          }
        }
      }
    }

    // 毒/状态伤害死亡检查
    if (enemy.hp <= 0 && player.hp > 0) {
      if (debug) console.log('  结果: 玩家赢(状态伤害)')
      return 'win'
    }
    if (player.hp <= 0 && enemy.hp > 0) {
      if (debug) console.log('  结果: 玩家输(状态伤害)')
      return 'lose'
    }
    if (player.hp <= 0 && enemy.hp <= 0) {
      const playerRemain = player.hp / player.maxHp
      const enemyRemain = enemy.hp / enemy.maxHp
      if (playerRemain > enemyRemain) {
        if (debug) console.log('  结果: 玩家赢(同归于尽,血量优势)')
        return 'win'
      } else if (enemyRemain > playerRemain) {
        if (debug) console.log('  结果: 玩家输(同归于尽,血量劣势)')
        return 'lose'
      } else {
        if (debug) console.log('  结果: 平局(同归于尽)')
        return 'draw'
      }
    }

    if (debug && frame % 20 === 0) {
      console.log('  [帧' + frame + '] t=' + t.toFixed(1) +
        ' 玩家HP=' + Math.round(player.hp) + ' 敌人HP=' + Math.round(enemy.hp) +
        ' 敌人ATK=' + enemy.attack + ' 敌人BuffTime=' + enemy.attackBuffTime.toFixed(2) +
        ' 子弹数=' + projectiles.length)
    }

    frame++
  }

  if (debug) console.log('  结果: 超时, 碰撞' + collisionCount + '次, 玩家剩' + Math.round(player.hp) + 'HP, 敌人剩' + Math.round(enemy.hp) + 'HP')
  const playerHpRatio = player.hp / player.maxHp
  const enemyHpRatio = enemy.hp / enemy.maxHp
  if (playerHpRatio > enemyHpRatio + 0.1) return 'win'
  if (enemyHpRatio > playerHpRatio + 0.1) return 'lose'
  return 'draw'
}

// ============================================================
// 快速评测 — 六维评分模式
// 6 个维度（0-100）：
//   攻击 Attack  - 基础攻击 + 爆发/持续伤害
//   防御 Defense - 减伤 + 护盾 + 无敌
//   生存 Survival- 血量 + 治疗/回血
//   速度 Speed   - 移动速度 + 攻速
//   暴击 Crit    - 暴击率 + 必暴
//   功能 Utility - 控制/召唤/能量/位移等
// ============================================================
export function quickEvaluate(playerLogic) {
  // 计算六维原始值
  const raw = calculateSixDimensions(playerLogic)

  // 归一化到 0-100（使用对数缩放避免极值）
  const dimensions = {
    attack:  normalizeScore(raw.attack),
    defense: normalizeScore(raw.defense),
    survival: normalizeScore(raw.survival),
    speed:   normalizeScore(raw.speed),
    crit:    normalizeScore(raw.crit),
    utility: normalizeScore(raw.utility)
  }

  // 综合评分 = 六维加权平均
  const weights = { attack: 0.25, defense: 0.15, survival: 0.2, speed: 0.1, crit: 0.1, utility: 0.2 }
  let totalScore = 0
  for (const key of Object.keys(weights)) {
    totalScore += dimensions[key] * weights[key]
  }
  const avgScore = Math.round(totalScore)

  // 映射到 debuff 评级（用综合分代替胜率）
  const debuffInfo = getDebuffInfo(avgScore)

  return {
    dimensions,
    rawDimensions: raw,
    avgScore,
    debuffInfo,
    isQuick: true
  }
}

// 归一化到 0-100（对数缩放 + 线性截断）
function normalizeScore(value) {
  if (value <= 0) return 0
  // 使用对数缩放：value=10 -> 50, value=30 -> 80, value=60 -> 95
  const score = Math.round(20 * Math.log2(value + 1))
  return Math.min(100, Math.max(0, score))
}

// 计算六维原始值
function calculateSixDimensions(logic) {
  const attack = logic.attack || 10
  const hp = logic.hp || 100
  const speed = Math.abs(logic.speedX || 0) + Math.abs(logic.speedY || 0)

  // 累积器
  let burstDamage = 0
  let dotDamage = 0
  let heal = 0
  let shieldAmount = 0
  let defenseFactor = 0
  let invincibleTime = 0
  let critRate = 0
  let critBonus = 0
  let utility = 0

  const allTimed = logic.everySecondsActions || []
  const allEvent = [
    ...(logic.onKillActions || []),
    ...(logic.onDamageTakenActions || []),
    ...(logic.onCollisionActions || []),
    ...(logic.whenHpBelowActions || []),
    ...(logic.onEnergyFullActions || [])
  ]

  // 定时技能：按间隔折算为持续贡献
  for (const cfg of allTimed) {
    const interval = cfg.interval || 2
    const result = analyzeActions(cfg.actions || [])
    burstDamage += result.burstDamage / interval
    dotDamage += result.dotDamage / interval
    heal += result.heal / interval
    shieldAmount += result.shield / interval
    defenseFactor = Math.max(defenseFactor, result.defense)
    invincibleTime = Math.max(invincibleTime, result.invincible)
    critRate = Math.max(critRate, result.critRate)
    critBonus = Math.max(critBonus, result.critBonus)
    utility += result.utility / interval
  }

  // 事件技能：估算触发频率约每 5 秒一次
  for (const cfg of allEvent) {
    const result = analyzeActions(cfg.actions || [])
    burstDamage += (result.burstDamage + result.dotDamage) / 5
    heal += result.heal / 5
    shieldAmount += result.shield / 5
    defenseFactor = Math.max(defenseFactor, result.defense * 0.5)
    utility += result.utility / 5
  }

  // 6 维度计算
  // 攻击 = 基础攻击 × 攻速系数 + 爆发DPS + 持续DPS
  const attackScore = attack * (0.5 + Math.min(speed, 10) * 0.05) + burstDamage + dotDamage

  // 防御 = 减伤系数 × 100 + 护盾值 + 无敌时间 × 10
  const defenseScore = defenseFactor * 100 + shieldAmount * 0.5 + invincibleTime * 10

  // 生存 = 血量 × 0.3 + 治疗DPS × 5
  const survivalScore = hp * 0.3 + heal * 5

  // 速度 = 移动速度 × 6
  const speedScore = speed * 6

  // 暴击 = 暴击率 × 100 + 暴击加成 × 50
  const critScore = critRate * 100 + critBonus * 50

  // 功能 = 控制类 + 召唤类 + 能量类 + 位移类综合
  const utilityScore = utility * 10

  return {
    attack: attackScore,
    defense: defenseScore,
    survival: survivalScore,
    speed: speedScore,
    crit: critScore,
    utility: utilityScore
  }
}

// 分析一组动作的贡献
function analyzeActions(actions, depth = 0) {
  if (depth > 3) return { burstDamage: 0, dotDamage: 0, heal: 0, defense: 0, critBonus: 0, critRate: 0, shield: 0, invincible: 0, utility: 0 }

  let burstDamage = 0
  let dotDamage = 0
  let heal = 0
  let defense = 0
  let critBonus = 0
  let critRate = 0
  let shield = 0
  let invincible = 0
  let utility = 0

  for (const a of actions) {
    if (!a || !a.type) continue
    switch (a.type) {
      case 'damage_target': burstDamage += a.damage || 10; break
      case 'true_damage': burstDamage += (a.damage || 15) * 1.2; break
      case 'aoe_damage': burstDamage += (a.damage || 15) * 0.7; break
      case 'chain_lightning': burstDamage += (a.damage || 12) * 0.8; break
      case 'execute_kill': burstDamage += 30; utility += 0.5; break
      case 'lifesteal': burstDamage += a.amount || 10; heal += (a.amount || 10) * 0.5; break

      case 'shoot_bullet': burstDamage += (a.attack || 5) * 0.8; break
      case 'summon_turret':
      case 'summon_warrior':
      case 'summon_follower':
      case 'summon_chaser':
      case 'summon_trap':
      case 'summon_growing':
        burstDamage += (a.attack || 8) * 0.5; utility += 0.3; break

      case 'poison': dotDamage += (a.damage || a.dps || 5) * (a.duration || 4); break
      case 'mark_target': utility += 0.4; break

      case 'heal': heal += a.amount || 20; break
      case 'regen': heal += (a.amount || 10) * (a.duration || 5); break
      case 'shield': shield += a.amount || 20; break
      case 'reflect_damage': burstDamage += 10; utility += 0.3; break

      case 'raise_defense': defense = Math.max(defense, (a.percent || 30) / 100); break
      case 'invincible': invincible = Math.max(invincible, a.duration || 2); utility += 0.8; break
      case 'buff_attack': burstDamage += (a.amount || 10) * 2; break
      case 'berserk': burstDamage += 20; utility += 0.2; break
      case 'crit_rate': critRate = Math.max(critRate, (a.percent || 30) / 100); critBonus = Math.max(critBonus, 0.8 * (a.percent || 30) / 100); break
      case 'guaranteed_crit': critBonus = Math.max(critBonus, 0.5); break
      case 'cooldown_reduction': utility += 0.5; break

      case 'stun_target': utility += 0.8; break
      case 'fear_target': utility += 0.6; break
      case 'freeze': utility += 0.7; break
      case 'knockback': utility += 0.2; break
      case 'pull_target': utility += 0.3; break
      case 'chain_bind': utility += 0.5; break
      case 'sticky_target': utility += 0.4; break
      case 'tornado': utility += 0.4; burstDamage += 5; break
      case 'leave_trail': burstDamage += 3; utility += 0.2; break

      case 'dash': utility += 0.4; break
      case 'blink': utility += 0.5; break
      case 'path_cruise': utility += 0.3; break

      case 'gain_energy': utility += 0.3; break
      case 'spend_energy':
        if (a.nestedActions) {
          const nested = analyzeActions(a.nestedActions, depth + 1)
          burstDamage += nested.burstDamage * 0.5
          heal += nested.heal * 0.5
          shield += nested.shield * 0.5
          defense = Math.max(defense, nested.defense * 0.5)
          critRate = Math.max(critRate, nested.critRate * 0.5)
          critBonus = Math.max(critBonus, nested.critBonus * 0.5)
          utility += nested.utility * 0.5
        }
        break
      case 'permanent_growth':
        burstDamage += (a.atkGain || 3) * 3
        heal += (a.hpGain || 10) * 0.5
        utility += 0.4
        break
      case 'reset_skills': utility += 0.6; break

      case 'probability':
        if (a.nestedActions) {
          const prob = ((a.prob || 50) / 100)
          const nested = analyzeActions(a.nestedActions, depth + 1)
          burstDamage += nested.burstDamage * prob
          dotDamage += nested.dotDamage * prob
          heal += nested.heal * prob
          shield += nested.shield * prob
          defense = Math.max(defense, nested.defense * prob)
          critRate = Math.max(critRate, nested.critRate * prob)
          critBonus = Math.max(critBonus, nested.critBonus * prob)
          utility += nested.utility * prob
        }
        break
      case 'repeat':
        if (a.nestedActions) {
          const count = a.count || 3
          const nested = analyzeActions(a.nestedActions, depth + 1)
          burstDamage += nested.burstDamage * count
          dotDamage += nested.dotDamage * count
          heal += nested.heal * count
          shield += nested.shield * count
          utility += nested.utility * count
        }
        break
      case 'use_random_as_value':
        if (a.target === 'damage') burstDamage += ((a.min || 5) + (a.max || 20)) / 2
        else if (a.target === 'heal') heal += ((a.min || 5) + (a.max || 20)) / 2
        break
    }
  }

  return { burstDamage, dotDamage, heal, defense, critBonus, critRate, shield, invincible, utility }
}

// ============================================================
// 辅助函数（供 UI 展示评测原理）
// ============================================================
export const EVALUATION_PRINCIPLE = {
  title: '评测原理说明',
  sections: [
    {
      title: '模拟方式',
      content: '6 个标准敌人（守卫/刺客/游侠/法师/狂战/圣骑）各进行 10 场独立战斗模拟，每场最多 60 秒（600 帧，每帧 0.1 秒）。以 10 场胜率作为该敌人的评测结果，6 个敌人取平均得到总胜率。'
    },
    {
      title: '物理系统',
      content: '模拟真实的匀速运动与墙壁反弹，基于圆形碰撞检测判定接触伤害。碰撞频率受双方速度影响，速度越快碰撞频率越高。'
    },
    {
      title: '伤害判定',
      content: '采用 5 层伤害判定链：无敌 → 防御减免 → 暴击判定 → 标记加成 → 护盾吸收 → 反伤反弹。暴击伤害倍率 1.8 倍。'
    },
    {
      title: '状态系统',
      content: '支持护盾、狂暴、防御加成、暴击率、下次必暴、技能冷却缩减、眩晕、恐惧、治疗、持续治疗、中毒、冰冻、标记、反伤等状态效果。'
    },
    {
      title: '事件触发',
      content: '支持定时触发、击杀触发、受伤触发、血量低于阈值触发、能量满触发、附近敌人触发等事件系统。'
    },
    {
      title: '技能与召唤',
      content: '子弹飞行与碰撞检测、召唤物输出、范围伤害、链式闪电、斩杀、位移等技能均纳入模拟。能量系统包括战斗回能、主动获能、消耗释放大招。'
    },
    {
      title: '快速评测（六维评分）',
      content: 'QUICK 模式对小球进行六维评分：攻击（基础攻击+爆发/持续伤害）、防御（减伤+护盾+无敌）、生存（血量+治疗）、速度（移动速度）、暴击（暴击率+必暴）、功能（控制/召唤/能量/位移）。每维度 0-100 分，加权平均得到综合评分。'
    },
    {
      title: '评级标准',
      content: '新手庇护(<40%): +5%加成；健康(40-60%): 无调整；强势(60-80%): -15%削弱；精英(80-95%): -35%削弱；传说(95%+): -60%削弱；禁止上传(95%+): 禁用。'
    }
  ]
}

export function formatEvaluationResult(evaluation) {
  const summary = {
    avgWinRate: evaluation.avgWinRate,
    debuffLabel: evaluation.debuffInfo.label,
    debuffValue: evaluation.debuffInfo.displayDebuff,
    blockUpload: evaluation.debuffInfo.block,
    bonus: evaluation.debuffInfo.bonus
  }

  const details = evaluation.results.map(r => ({
    name: r.enemyName,
    difficulty: r.enemyDifficulty,
    winRate: r.winRate,
    bar: generateBar(r.winRate)
  }))

  return { summary, details }
}

function generateBar(winRate) {
  const filled = Math.round(winRate / 10)
  const empty = 10 - filled
  return '█'.repeat(filled) + '░'.repeat(empty)
}

export const EVALUATION_MESSAGES = {
  start: '🎯 开始评测...',
  progress: (enemyName, progress) => `⏳ 评测中: ${enemyName} (${Math.round(progress * 100)}%)`,
  complete: (avgWinRate, debuffLabel) => `✅ 评测完成! 平均胜率: ${avgWinRate}%, 评级: ${debuffLabel}`,
  error: '❌ 评测出错，请检查积木配置'
}
