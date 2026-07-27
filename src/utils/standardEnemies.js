export const STANDARD_ENEMIES = {
  guardian: {
    id: 'guardian',
    name: '守卫',
    description: '高血量、护盾反伤。入门级肉盾，测试基础输出能力',
    difficulty: '★',
    color: '#5D4037',
    logic: {
      speedX: 0.6,
      speedY: 0.4,
      attack: 8,
      hp: 100,
      bounceAngle: 0,
      bounceSpeed: 0.5,
      everySecondsActions: [
        {
          interval: 8,
          actions: [
            { type: 'shield', amount: 12, duration: 3 }
          ]
        }
      ],
      onDamageTakenActions: [],
      onEnergyFullActions: []
    }
  },

  assassin: {
    id: 'assassin',
    name: '刺客',
    description: '低血量、高爆发、疾风突袭。测试爆发应对与生存能力',
    difficulty: '★★',
    color: '#B71C1C',
    logic: {
      speedX: -4,
      speedY: 1,
      attack: 10,
      hp: 85,
      bounceAngle: 0,
      bounceSpeed: 0.9,
      everySecondsActions: [
        {
          interval: 5,
          actions: [
            { type: 'guaranteed_crit' }
          ]
        }
      ],
      onCollisionActions: [],
      whenHpBelowActions: []
    }
  },

  ranger: {
    id: 'ranger',
    name: '游侠',
    description: '远程射击、毒素侵蚀。测试远程对抗与走位能力',
    difficulty: '★★★',
    color: '#1B5E20',
    logic: {
      speedX: 1.5,
      speedY: 2,
      attack: 10,
      hp: 110,
      bounceAngle: 0,
      bounceSpeed: 0.85,
      everySecondsActions: [
        {
          interval: 2,
          actions: [
            { type: 'shoot_bullet', speedX: 7, speedY: 0, attack: 8, hp: 15 }
          ]
        },
        {
          interval: 5,
          actions: [
            { type: 'poison', damage: 4, duration: 4 }
          ]
        }
      ],
      onDamageTakenActions: [],
      onCollisionActions: []
    }
  },

  mage: {
    id: 'mage',
    name: '法师',
    description: '范围爆发、控场冻结。测试走位与控场应对',
    difficulty: '★★★★',
    color: '#4A148C',
    logic: {
      speedX: 2,
      speedY: -1.5,
      attack: 9,
      hp: 120,
      bounceAngle: 0,
      bounceSpeed: 0.7,
      everySecondsActions: [
        {
          interval: 3,
          actions: [
            { type: 'aoe_damage', damage: 15, range: 100 }
          ]
        },
        {
          interval: 6,
          actions: [
            { type: 'freeze', percent: 35, duration: 1.5 }
          ]
        }
      ],
      onEnergyFullActions: [],
      whenHpBelowActions: []
    }
  },

  berserker: {
    id: 'berserker',
    name: '狂战',
    description: '生命汲取、越战越勇、狂暴增伤。测试持久战与压制能力',
    difficulty: '★★★★',
    color: '#E65100',
    logic: {
      speedX: 2.5,
      speedY: -2,
      attack: 11,
      hp: 130,
      bounceAngle: 0,
      bounceSpeed: 0.8,
      everySecondsActions: [
        {
          interval: 4,
          actions: [
            { type: 'lifesteal', amount: 8 }
          ]
        },
        {
          interval: 6,
          actions: [
            { type: 'berserk', percent: 30, duration: 4 }
          ]
        }
      ],
      onCollisionActions: [],
      whenHpBelowActions: [
        {
          percent: 30,
          actions: [
            { type: 'berserk', percent: 25, duration: 5 }
          ]
        }
      ],
      onKillActions: []
    }
  },

  paladin: {
    id: 'paladin',
    name: '圣骑',
    description: '攻守兼备、治疗圣盾、神圣裁决。综合实力的终极考验',
    difficulty: '★★★★★',
    color: '#0D47A1',
    logic: {
      speedX: 2,
      speedY: -1.5,
      attack: 11,
      hp: 150,
      bounceAngle: 0,
      bounceSpeed: 0.75,
      everySecondsActions: [
        {
          interval: 4,
          actions: [
            { type: 'heal', amount: 12 }
          ]
        },
        {
          interval: 6,
          actions: [
            { type: 'shield', amount: 20, duration: 4 }
          ]
        },
        {
          interval: 7,
          actions: [
            { type: 'raise_defense', percent: 25, duration: 4 }
          ]
        }
      ],
      onDamageTakenActions: [],
      onEnergyFullActions: []
    }
  }
}

export const STANDARD_ENEMY_LIST = Object.values(STANDARD_ENEMIES)

export const EVALUATION_CONFIG = {
  totalRounds: 10,
  simulationSpeed: 30,
  matchDuration: 10,
  playerStartHp: 100,
  enemyStartHp: 100,
  // ⭐ 难度权重：高星级敌人对最终评分影响更大
  difficultyWeights: {
    '★': 1,
    '★★': 1.5,
    '★★★': 2,
    '★★★★': 2.5,
    '★★★★★': 3,
    '★★★★★★': 3.5
  }
}

export const DEBUFF_TABLE = [
  { minWinRate: 95, maxWinRate: 101, debuff: 100, label: '禁止上传', block: true },
  { minWinRate: 95, maxWinRate: 101, debuff: 60, label: '传说' },
  { minWinRate: 80, maxWinRate: 95, debuff: 35, label: '精英' },
  { minWinRate: 60, maxWinRate: 80, debuff: 15, label: '强势' },
  { minWinRate: 40, maxWinRate: 60, debuff: 0, label: '健康' },
  { minWinRate: 0, maxWinRate: 40, debuff: 0, label: '新手庇护', bonus: 5 }
]

export function getDebuffInfo(winRate) {
  for (const tier of DEBUFF_TABLE) {
    if (tier.block && winRate >= tier.minWinRate && winRate < tier.maxWinRate) {
      return {
        ...tier,
        winRate: winRate,
        displayDebuff: '禁止上传'
      }
    }
  }
  for (const tier of DEBUFF_TABLE) {
    if (tier.block) continue
    if (winRate >= tier.minWinRate && winRate < tier.maxWinRate) {
      return {
        ...tier,
        winRate: winRate,
        displayDebuff: tier.debuff > 0 ? '-' + tier.debuff + '%' : (tier.bonus ? '+' + tier.bonus + '%' : '无')
      }
    }
  }
  return { winRate: winRate, debuff: 0, label: '未知', displayDebuff: '无' }
}

export function applyDebuff(playerLogic, winRate) {
  const info = getDebuffInfo(winRate)
  if (info.block) return null
  if (info.debuff === 0) {
    if (info.bonus) {
      return {
        ...playerLogic,
        attack: Math.round(playerLogic.attack * (1 + info.bonus / 100)),
        hp: Math.round(playerLogic.hp * (1 + info.bonus / 100))
      }
    }
    return playerLogic
  }
  const factor = 1 - info.debuff / 100
  return {
    ...playerLogic,
    attack: Math.round(playerLogic.attack * factor),
    hp: Math.round(playerLogic.hp * factor)
  }
}
