<template>
  <div class="ark-arena">
    <div ref="container" class="physics-container">
      <canvas ref="canvas"></canvas>
      
      <!-- 角标装饰 -->
      <div class="corner-deco top-left"></div>
      <div class="corner-deco top-right"></div>
      <div class="corner-deco bottom-left"></div>
      <div class="corner-deco bottom-right"></div>
      
      <!-- 顶部HUD（决斗模式隐藏，避免遮挡） -->
      <div class="hud-top" v-if="!duelMode">
        <div class="hud-tag hud-tag-left">
          <span class="hud-dot"></span>
          <span class="hud-label">战斗区域</span>
        </div>
        <div class="hud-tag hud-tag-right">
          <span class="hud-label">帧率 {{ fps }}</span>
          <button class="sound-toggle" @click="toggleSound" :title="soundEnabled ? '关闭音效' : '开启音效'">
            {{ soundEnabled ? '🔊' : '🔇' }}
          </button>
        </div>
      </div>
      
      <!-- 底部HUD（决斗模式隐藏） -->
      <div class="hud-bottom" v-if="!duelMode">
        <div class="hud-tag hud-tag-left">
          <span class="hud-label">击杀 {{ String(killCount).padStart(3, '0') }}</span>
        </div>
        <div class="hud-tag hud-tag-right">
          <span class="hud-label">单位 {{ balls.length }}</span>
        </div>
      </div>

      <!-- 玩家死亡遮罩 -->
      <div v-if="isPlayerDead" class="death-overlay">
        <div class="death-box">
          <div class="death-title">DEFEATED</div>
          <div class="death-sub">玩家已被击败</div>
          <div class="death-hint">点击「重置」按钮重新开始</div>
        </div>
      </div>
      
      <!-- 扫描线效果 -->
      <div class="scan-line"></div>
    </div>
  </div>
</template>

<script>
import Matter from 'matter-js'
import { STANDARD_ENEMIES } from '../utils/standardEnemies.js'

// 常量定义
const DEFAULT_BALL_RADIUS = 28        // 默认球半径
const DEFAULT_PLAYER_HP = 100         // 默认玩家血量
const DEFAULT_PLAYER_ATTACK = 10      // 默认玩家攻击力
const MAX_ENERGY = 100                // 最大能量值

const DUEL_WARMUP_DURATION = 2        // 决斗开局热身（秒）
const DUEL_HP_BOOST_MULTIPLIER = 3    // 决斗血量加成倍数
const DUEL_DEATH_COUNTDOWN = 0.9      // 决斗濒死倒计时（秒）
const DUEL_POISON_RING_DELAY = 12     // 毒圈启动延迟（秒）
const DUEL_POISON_RING_SHRINK_SPEED = 12  // 毒圈缩小速度（px/秒）
const DUEL_POISON_RING_DAMAGE = 3     // 毒圈圈外每秒伤害
const DUEL_POISON_RING_TARGET_RADIUS = 70  // 毒圈最终目标半径
const DUEL_PICKUP_SPAWN_INTERVAL = 6  // 回血点生成间隔（秒）
const DUEL_PICKUP_MAX_COUNT = 3       // 场地最多回血点数量
const DUEL_PICKUP_HEAL_AMOUNT = 15    // 回血点恢复血量
const DUEL_PICKUP_LIFETIME = 8        // 回血点存在时长（秒）
const DUEL_PICKUP_RADIUS = 12         // 回血点半径
const DUEL_BOUNDARY_MARGIN = 60       // 决斗边界回中阈值（px）
const DUEL_LAST_STAND_ATK_THRESHOLD = 0.3  // 绝地反击血量阈值（30%）
const DUEL_LAST_STAND_ATK_MULTIPLIER = 1.4  // 绝地反击攻击力倍数
const DUEL_SLOW_MOTION_THRESHOLD = 0.25     // 慢动作血量阈值（25%）
const DUEL_SLOW_MOTION_TIMESCALE = 0.5      // 慢动作时间缩放
const DUEL_SHAKE_ON_DYING = 8         // 濒死震屏强度
const DUEL_SHAKE_ON_DEATH = 12        // 死亡震屏强度
const DUEL_SHAKE_ON_LAST_STAND = 6    // 绝地反击震屏强度
const DUEL_SHAKE_DECAY = 0.85         // 震屏衰减系数
const DUEL_SHAKE_THRESHOLD = 0.3      // 震屏停止阈值
const DUEL_OBSTACLE_SAFE_RADIUS = 80  // 障碍物中心安全半径
const DUEL_OBSTACLE_MARGIN = 60       // 障碍物生成边距

const ENEMY_DEFAULT_HP = 80           // 默认敌人血量
const ENEMY_DEFAULT_RADIUS = 26       // 默认敌人半径
const ENEMY_BASE_SPEED = 2.8          // 敌人基础追击速度
const ENEMY_CLOSE_COMBAT_RANGE = 60   // 敌人近战环绕距离
const ENEMY_DASH_COOLDOWN = 4         // 冲撞冷却时间（秒）
const ENEMY_DASH_SPEED = 5.5          // 冲撞速度倍率
const ENEMY_DASH_DURATION = 0.35      // 冲撞持续时间（秒）
const KILL_ENERGY_GAIN = 20           // 击杀敌人获得能量

const BULLET_LIFETIME = 5000          // 子弹生命周期（毫秒）
const BULLET_RADIUS = 14              // 子弹半径
const CLONE_DEFAULT_RADIUS = 20       // 召唤物默认半径

const MAX_BALL_RADIUS = 40            // 成长体最大半径上限
const FOLLOWER_CHASE_SPEED = 3.5      // 护卫追击速度
const FOLLOWER_RETREAT_SPEED = 1.5    // 护卫撤退速度
const GROWING_BODY_MAX_RADIUS = 28    // 成长体半径上限

const TARGET_FPS = 60                 // 目标帧率
const DT = 1 / TARGET_FPS            // 每帧时间步长

const RESIZE_DEBOUNCE = 200           // 窗口缩放防抖（毫秒）
const ARENA_REBUILD_DEBOUNCE = 300    // 场地重建防抖（毫秒）

// 战斗系统常量
const MIN_DAMAGE = 1                    // 单次最低伤害
const MAX_DAMAGE_PERCENT = 0.35         // 单次伤害上限为最大HP的35%
const CRIT_MULTIPLIER = 1.8             // 暴击倍率
const CONTROL_PRIORITY = ['stun', 'fear', 'freeze'] // 控制优先级
const SUMMON_MAX_ACTIVE = 5             // 场上召唤物上限
const ENERGY_DECAY_DELAY = 5            // 能量开始衰减的延迟(秒)
const ENERGY_DECAY_RATE = 3             // 能量衰减速度(点/秒)
const ENERGY_OVERFLOW_SPEED_BUFF = 0.15 // 能量溢出时短暂加速
const ENERGY_OVERFLOW_DURATION = 2      // 溢出Buff持续时间(秒)

export default {
  name: 'PhysicsArena',
  props: {
    speedX: { type: Number, default: 3 },
    speedY: { type: Number, default: -2 },
    attack: { type: Number, default: DEFAULT_PLAYER_ATTACK },
    hp: { type: Number, default: DEFAULT_PLAYER_HP },
    bounceAngle: { type: Number, default: 0 },
    bounceSpeed: { type: Number, default: 0.8 },
    
    everySecondsActions: { type: Array, default: () => [] },
    onKillActions: { type: Array, default: () => [] },
    onDamageTakenActions: { type: Array, default: () => [] },
    whenHpBelowActions: { type: Array, default: () => [] },
    nearbyEnemyActions: { type: Array, default: () => [] },
    onCollisionActions: { type: Array, default: () => [] },
    onEnergyFullActions: { type: Array, default: () => [] },

    arenaConfig: {
      type: Object,
      default: () => ({
        bgColor: '#0f1a24',
        gravityX: 0,
        gravityY: 0,
        friction: 0.02,
        restitution: 0.85,
        airFriction: 0.001,
        arenaWidth: 500,
        arenaHeight: 400,
        obstacleCount: 0,
        obstacleShape: 'rect',
        enemyType: 'paladin',
        enemyDifficulty: 'normal'
      })
    }
  },
  data() {
    return {
      engine: null,
      render: null,
      runner: null,
      canvasCtx: null,
      playerBall: null,
      balls: [],
      enemyCount: 0,
      logMessages: [],
      isRunning: true,
      isAutoRunning: false,
      _lastCollisionTime: {},
      intervalTimers: [],
      _timeoutTimers: [],
      
      variables: {},
      
      killCount: 0,
      damageTaken: 0,
      buffs: {},
      
      effectAreas: [],
      chains: [],
      
      hpThresholdTriggered: false,
      nearbyEnemyTriggered: false,
      hpThresholdCooldown: 0,
      nearbyEnemyCooldown: 0,
      fps: 60,
      _fpsCounter: 0,
      _lastFpsTime: 0,
      _resizeObserver: null,
      // ⭐ 斗蛐蛐模式
      duelMode: false,
      duelWinner: null,
      duelP1Name: '玩家1',
      duelP2Name: '玩家2',
      player2Ball: null,
      _duelTimers: [],
      _savedArenaConfig: null,  // ⭐ 决斗开始前保存的普通模式配置，结束时恢复
      // 毒圈机制
      poisonRing: null,  // { centerX, centerY, radius, targetRadius, shrinkSpeed, damage, startTime }
      duelPickups: [],
      // ⭐ 决斗悬念系统
      duelClutch: false,         // 决战时刻（任一方血量<25%）
      duelShake: 0,              // 屏幕震动剩余强度
      duelShakeDecay: DUEL_SHAKE_DECAY,      // 震动衰减系数
      duelWarmup: 0,              // 开局热身倒计时（秒），期间 AI 不冲撞
      summonDeathEffects: [],
      // ⭐ 战斗特效
      damageTexts: [],           // 伤害飘字
      killExplosions: [],        // 击杀爆炸特效
      screenFlash: 0,            // 屏幕闪光强度（击杀/暴击时）
      particles: [],             // ⭐ 粒子系统
      audioCtx: null,            // ⭐ Web Audio 上下文
      soundEnabled: true         // 音效开关
    }
  },
  computed: {
    isPlayerDead() {
      return this.playerBall && this.playerBall.gameData.isDead
    }
  },
  mounted() {
    this.$nextTick(() => {
      this.initPhysics()
      this.setupResizeObserver()
      // ⭐ 首次用户交互时初始化音频（浏览器策略要求）
      const initOnInteraction = () => {
        this.initAudio()
        window.removeEventListener('click', initOnInteraction)
        window.removeEventListener('touchstart', initOnInteraction)
      }
      window.addEventListener('click', initOnInteraction)
      window.addEventListener('touchstart', initOnInteraction)
    })
  },
  beforeUnmount() {
    this.stopIntervalActions()
    this.stopAllTimeouts()
    if (this._resizeObserver) {
      this._resizeObserver.disconnect()
      this._resizeObserver = null
    }
    if (this._arenaRebuildTimer) {
      clearTimeout(this._arenaRebuildTimer)
      this._arenaRebuildTimer = null
    }
    if (this.runner) Matter.Runner.stop(this.runner)
    if (this.engine) {
      Matter.World.clear(this.engine.world)
      Matter.Engine.clear(this.engine)
    }
  },
  methods: {
    addLog(msg) {
      this.logMessages.push(msg)
      this.$emit('log', msg)
    },

    // ⭐ 粒子系统：添加一组粒子
    spawnParticles(x, y, opts = {}) {
      const count = opts.count || 8
      const color = opts.color || '#fff'
      const speed = opts.speed || 2
      const life = opts.life || 0.5
      const size = opts.size || 3
      const spread = opts.spread || Math.PI * 2
      const baseAngle = opts.baseAngle || 0
      for (let i = 0; i < count; i++) {
        const angle = baseAngle + (Math.random() - 0.5) * spread
        const sp = speed * (0.5 + Math.random() * 0.5)
        this.particles.push({
          x, y,
          vx: Math.cos(angle) * sp,
          vy: Math.sin(angle) * sp,
          life: life * (0.7 + Math.random() * 0.6),
          maxLife: life,
          color,
          size: size * (0.7 + Math.random() * 0.6)
        })
      }
    },

    // ⭐ 更新粒子
    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i]
        p.x += p.vx
        p.y += p.vy
        p.vx *= 0.94
        p.vy *= 0.94
        p.life -= dt
        if (p.life <= 0) {
          this.particles.splice(i, 1)
        }
      }
    },

    // ⭐ 渲染粒子
    drawParticles(ctx) {
      for (const p of this.particles) {
        const alpha = Math.max(0, p.life / p.maxLife)
        ctx.globalAlpha = alpha
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    },

    // ⭐ 音效系统：初始化 Web Audio
    initAudio() {
      if (this.audioCtx) return
      try {
        this.audioCtx = new (window.AudioContext || window.webkitAudioContext)()
      } catch (e) {
        this.soundEnabled = false
      }
    },

    // ⭐ 切换音效
    toggleSound() {
      this.soundEnabled = !this.soundEnabled
      if (this.soundEnabled) this.initAudio()
    },

    // ⭐ 播放音效（程序生成，无需音频文件）
    playSound(type) {
      if (!this.soundEnabled || !this.audioCtx) return
      const ctx = this.audioCtx
      if (ctx.state === 'suspended') ctx.resume()
      const now = ctx.currentTime

      switch (type) {
        case 'hit': {
          // 受击：短促低频"咚"
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(180, now)
          osc.frequency.exponentialRampToValueAtTime(80, now + 0.08)
          gain.gain.setValueAtTime(0.3, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.12)
          break
        }
        case 'crit': {
          // 暴击：金属感"叮"
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'triangle'
          osc.frequency.setValueAtTime(800, now)
          osc.frequency.exponentialRampToValueAtTime(200, now + 0.15)
          gain.gain.setValueAtTime(0.35, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.22)
          // 加一层高频
          const osc2 = ctx.createOscillator()
          const gain2 = ctx.createGain()
          osc2.type = 'sine'
          osc2.frequency.setValueAtTime(1200, now)
          gain2.gain.setValueAtTime(0.15, now)
          gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.1)
          osc2.connect(gain2).connect(ctx.destination)
          osc2.start(now)
          osc2.stop(now + 0.12)
          break
        }
        case 'kill': {
          // 击杀：低沉爆炸
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sawtooth'
          osc.frequency.setValueAtTime(120, now)
          osc.frequency.exponentialRampToValueAtTime(30, now + 0.3)
          gain.gain.setValueAtTime(0.4, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.4)
          // 噪声层
          const bufferSize = ctx.sampleRate * 0.2
          const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
          const data = buffer.getChannelData(0)
          for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize)
          }
          const noise = ctx.createBufferSource()
          noise.buffer = buffer
          const noiseGain = ctx.createGain()
          noiseGain.gain.setValueAtTime(0.3, now)
          noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.2)
          noise.connect(noiseGain).connect(ctx.destination)
          noise.start(now)
          break
        }
        case 'dash': {
          // 冲撞：呼啸声
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sawtooth'
          osc.frequency.setValueAtTime(400, now)
          osc.frequency.exponentialRampToValueAtTime(100, now + 0.2)
          gain.gain.setValueAtTime(0.15, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.26)
          break
        }
        case 'pickup': {
          // 拾取：清脆"叮"
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(1000, now)
          osc.frequency.exponentialRampToValueAtTime(1500, now + 0.08)
          gain.gain.setValueAtTime(0.2, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.16)
          break
        }
        case 'bullet': {
          // 子弹发射：短促"嗖"
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'square'
          osc.frequency.setValueAtTime(600, now)
          osc.frequency.exponentialRampToValueAtTime(200, now + 0.06)
          gain.gain.setValueAtTime(0.08, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.09)
          break
        }
        case 'heal': {
          // 治疗：柔和上升音
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(400, now)
          osc.frequency.exponentialRampToValueAtTime(800, now + 0.15)
          gain.gain.setValueAtTime(0.15, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.22)
          break
        }
        case 'victory': {
          // 胜利：上升三音
          const notes = [523, 659, 784]
          notes.forEach((freq, i) => {
            const osc = ctx.createOscillator()
            const gain = ctx.createGain()
            osc.type = 'square'
            osc.frequency.setValueAtTime(freq, now + i * 0.12)
            gain.gain.setValueAtTime(0.15, now + i * 0.12)
            gain.gain.exponentialRampToValueAtTime(0.01, now + i * 0.12 + 0.2)
            osc.connect(gain).connect(ctx.destination)
            osc.start(now + i * 0.12)
            osc.stop(now + i * 0.12 + 0.22)
          })
          break
        }
        case 'defeat': {
          // 失败：下降音
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sawtooth'
          osc.frequency.setValueAtTime(400, now)
          osc.frequency.exponentialRampToValueAtTime(80, now + 0.5)
          gain.gain.setValueAtTime(0.2, now)
          gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6)
          osc.connect(gain).connect(ctx.destination)
          osc.start(now)
          osc.stop(now + 0.6)
          break
        }
      }
    },

    // ⭐ 被动能量获取：战斗中自然积累能量（不重复打日志，仅在能量变化时静默累积）
    addPassiveEnergy(amount, reason) {
      if (!this.playerBall || this.playerBall.gameData.isDead) return
      const data = this.playerBall.gameData
      const before = data.energy || 0
      const max = data.maxEnergy || MAX_ENERGY
      if (before >= max) return
      data.energy = Math.min(before + amount, max)
      // 仅在日志级别较高时输出，避免日志爆炸（击杀才打详细日志）
      if (reason === '击杀敌人') {
        this.addLog('[ENG] 击杀回能 +' + amount + ' (当前: ' + Math.floor(data.energy) + '/' + max + ')')
      }
    },

    initPhysics() {
      try {
        const container = this.$refs.container
        const canvas = this.$refs.canvas
        if (!container || !canvas) {
          console.error('initPhysics: 容器或画布不存在')
          return
        }

        const cfg = this.arenaConfig
        const w = container.clientWidth || cfg.arenaWidth || 500
        const h = container.clientHeight || cfg.arenaHeight || 400

        canvas.width = w
        canvas.height = h
        canvas.style.width = '100%'
        canvas.style.height = '100%'

        // ⭐ 只保留 2D 上下文，不创建 Matter.Render
        // 避免默认渲染器绘制 body 导致贴图残留（Matter.js 0.20 visible 不稳定）
        this.canvasCtx = canvas.getContext('2d')

        this.engine = Matter.Engine.create({
          gravity: { x: cfg.gravityX || 0, y: cfg.gravityY || 0 },
          positionIterations: 8,
          velocityIterations: 6
        })

        const thick = 30
        const wallOptions = {
          isStatic: true,
          restitution: cfg.restitution != null ? cfg.restitution : 0.85,
          friction: cfg.friction != null ? cfg.friction : 0.02,
          frictionStatic: 0
        }
        Matter.World.add(this.engine.world, [
          Matter.Bodies.rectangle(w/2, h + thick/2, w + thick*2, thick, wallOptions),
          Matter.Bodies.rectangle(w/2, -thick/2, w + thick*2, thick, wallOptions),
          Matter.Bodies.rectangle(-thick/2, h/2, thick, h + thick*2, wallOptions),
          Matter.Bodies.rectangle(w + thick/2, h/2, thick, h + thick*2, wallOptions)
        ])

        // 生成障碍物
        if (cfg.obstacleCount > 0) {
          this.spawnObstacles(cfg.obstacleCount, cfg.obstacleShape, w, h)
        }

        this.playerBall = this.createBall(w/2, h/2, DEFAULT_BALL_RADIUS, '#FF6B6B', true)
        this.lastPlayerPos = { x: this.playerBall.position.x, y: this.playerBall.position.y }

        Matter.Events.on(this.engine, 'collisionStart', (event) => {
          this.handleCollision(event)
        })

        // ⭐ 只跑物理引擎，渲染交给 gameLoop 手动处理
        this.runner = Matter.Runner.create()
        Matter.Runner.run(this.runner, this.engine)

        this.gameLoop()
        this.addLog('[SYS] PHYSICS ENGINE ONLINE')
      } catch (e) {
        console.error('initPhysics 错误:', e)
      }
    },

    spawnObstacles(count, shape, w, h) {
      const obstacleOptions = {
        isStatic: true,
        restitution: 0.5,
        friction: 0.1,
        render: { fillStyle: '#4a6a7a' }
      }

      for (let i = 0; i < count; i++) {
        const x = 80 + Math.random() * (w - 160)
        const y = 60 + Math.random() * (h - 120)

        let body
        let currentShape = shape
        if (shape === 'mixed') {
          const shapes = ['rect', 'circle', 'triangle']
          currentShape = shapes[Math.floor(Math.random() * shapes.length)]
        }

        if (currentShape === 'rect') {
          const rw = 40 + Math.random() * 60
          const rh = 20 + Math.random() * 40
          body = Matter.Bodies.rectangle(x, y, rw, rh, obstacleOptions)
        } else if (currentShape === 'circle') {
          const r = 15 + Math.random() * 25
          body = Matter.Bodies.circle(x, y, r, obstacleOptions)
        } else {
          const size = 20 + Math.random() * 30
          body = Matter.Bodies.polygon(x, y, 3, size, obstacleOptions)
        }

        body.gameData = { isObstacle: true }
        Matter.World.add(this.engine.world, body)
      }
    },

    createBall(x, y, radius, color, isPlayer, extraData) {
      const fillColor = color || (isPlayer ? '#FF6B6B' : '#3498db')
      const cfg = this.arenaConfig
      const airFric = cfg.airFriction != null ? cfg.airFriction : 0.005
      const rest = cfg.restitution != null ? cfg.restitution : 0.6

      // ⭐ 不再使用 Matter.Render，无需设置 render 属性
      const ball = Matter.Bodies.circle(x, y, radius || DEFAULT_BALL_RADIUS, {
        restitution: rest,
        friction: 0.02,
        frictionAir: airFric,
        frictionStatic: 0
      })

      const isBullet = extraData?.isBullet || false
      const isClone = extraData?.isClone || false
      
      ball.gameData = {
        hp: extraData?.hp || (isPlayer ? this.hp : ENEMY_DEFAULT_HP),
        maxHp: extraData?.hp || (isPlayer ? this.hp : ENEMY_DEFAULT_HP),
        attack: isPlayer ? this.attack : (extraData?.attack || 8 + Math.floor(Math.random() * 5)),
        isPlayer: isPlayer || false,
        isDead: false,
        aiTimer: 0,
        isBullet: isBullet,
        isClone: isClone,
        owner: extraData?.owner || null,
        // ⭐ 新增：用于追踪击杀
        killedBy: null,
        // ⭐ 状态效果：护盾/中毒/冰冻/反伤/标记
        shield: 0,
        poison: null,
        freeze: null,
        reflect: null,
        mark: null,
        // ⭐ 新增状态效果
        invincible: 0,
        defense: null,
        regen: null,
        critRate: null,
        nextCrit: false,
        cdr: null,
        stun: 0,
        fear: 0,
        berserk: null,
        cruise: null,
        baseAttack: 0,
        color: fillColor,
        // ⭐ 召唤物类型
        summonType: extraData?.summonType || null,
        summonRange: extraData?.summonRange || 0,
        summonSpeed: extraData?.summonSpeed || 0,
        summonFollowDist: extraData?.summonFollowDist || 0,
        summonTriggerRange: extraData?.summonTriggerRange || 0,
        summonExplosionRange: extraData?.summonExplosionRange || 0,
        summonExplosionDamage: extraData?.summonExplosionDamage || 0,
        summonGrowth: extraData?.summonGrowth || 0,
        summonGrowthAcc: 0,
        summonAttackCooldown: 0,
        // ⭐ 子弹系统：穿透次数 / 弹道类型
        bulletPierce: extraData?.bulletPierce || 0,
        bulletTrajectory: extraData?.bulletTrajectory || 'straight',
        bulletHitTargets: [],
        // ⭐ 资源系统
        energy: 0,
        maxEnergy: MAX_ENERGY,
        growthLevel: 0,
        resources: {}
      }

      if (isBullet) {
        ball.circleRadius = BULLET_RADIUS
      }

      if (isClone) {
        ball.circleRadius = CLONE_DEFAULT_RADIUS
      }
      
      Matter.World.add(this.engine.world, ball)
      this.balls.push(ball)
      return ball
    },

    // 颜色明暗调整：percent 为正变亮，为负变暗
    shadeColor(hex, percent) {
      let h = hex.replace('#', '')
      if (h.length === 3) h = h.split('').map(c => c + c).join('')
      const num = parseInt(h, 16)
      let r = (num >> 16) & 0xff
      let g = (num >> 8) & 0xff
      let b = num & 0xff
      const amt = Math.round(255 * percent / 100)
      r = Math.max(0, Math.min(255, r + amt))
      g = Math.max(0, Math.min(255, g + amt))
      b = Math.max(0, Math.min(255, b + amt))
      return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')
    },

    // ⭐ 应用伤害（无敌判定 + 防御减免 + 暴击 + 标记加成 + 护盾优先吸收 + 反伤反弹）
    applyDamage(body, amount, ignoreShield, attacker) {
      if (!body || !body.gameData || amount <= 0) return 0
      const data = body.gameData

      // 无敌：完全免疫，且不消耗护盾
      if (data.invincible > 0) return 0

      // 伤害下限
      let finalAmount = Math.max(MIN_DAMAGE, amount)

      // 伤害上限：单次最多造成35%最大HP的伤害（防秒杀）
      const maxDmg = Math.max(MIN_DAMAGE, Math.round(data.maxHp * MAX_DAMAGE_PERCENT))
      finalAmount = Math.min(finalAmount, maxDmg)

      // 防御减免
      if (data.defense && data.defense.remaining > 0) {
        finalAmount = Math.round(finalAmount * (1 - data.defense.factor))
        finalAmount = Math.max(MIN_DAMAGE, finalAmount) // 防御减免后仍有最低伤害
      }

      let isCrit = false
      if (attacker && attacker.gameData) {
        const atkData = attacker.gameData
        isCrit = atkData.nextCrit || (atkData.critRate && atkData.critRate.remaining > 0 && Math.random() < atkData.critRate.factor)
        if (isCrit) {
          finalAmount = Math.round(finalAmount * CRIT_MULTIPLIER)
          if (atkData.nextCrit) atkData.nextCrit = false
          if (this.duelMode) {
            this.duelShake = Math.max(this.duelShake, 6)
          }
        }
      }

      // 标记加成：改为加法叠加（与暴击加法而非乘法）
      if (data.mark && data.mark.remaining > 0) {
        finalAmount = Math.round(finalAmount * (1 + data.mark.factor))
      }

      let remain = finalAmount

      // 护盾吸收（无敌时跳过护盾消耗）
      if (!ignoreShield && data.shield && data.shield > 0) {
        if (data.shield >= remain) {
          data.shield -= remain
          remain = 0
        } else {
          remain -= data.shield
          data.shield = 0
        }
      }

      if (remain > 0) {
        data.hp -= remain
        if (data.hp < 0) data.hp = 0
      }

      // 记录受击时间（用于能量衰减判断）
      data.lastHitTime = Date.now()
      // 命中闪光效果
      data.hitFlash = isCrit ? 1.5 : 1.0
      data.lastHitWasCrit = isCrit

      // ⭐ 受击粒子
      if (body.position) {
        const particleColor = isCrit ? '#ffd700' : '#fff'
        const particleCount = isCrit ? 12 : 6
        this.spawnParticles(body.position.x, body.position.y, {
          count: particleCount,
          color: particleColor,
          speed: isCrit ? 3 : 1.5,
          life: isCrit ? 0.4 : 0.25,
          size: isCrit ? 3 : 2
        })
      }

      // ⭐ 伤害飘字
      if (body.position) {
        this.damageTexts.push({
          x: body.position.x + (Math.random() - 0.5) * 20,
          y: body.position.y - 10 - Math.random() * 10,
          value: Math.round(finalAmount),
          isCrit: isCrit,
          isHeal: false,
          alpha: 1,
          vy: -1.2 - Math.random() * 0.8,
          life: 0.9
        })
      }

      // ⭐ 暴击屏幕闪光
      if (isCrit) {
        this.screenFlash = Math.max(this.screenFlash, 0.3)
      }

      // 反伤
      if (attacker && data.reflect && data.reflect.remaining > 0 && remain > 0) {
        const reflectDmg = Math.round(remain * data.reflect.factor)
        if (reflectDmg > 0 && attacker.gameData && !attacker.gameData.isDead) {
          this.applyDamage(attacker, reflectDmg, true)
        }
      }

      return finalAmount - remain
    },

    // ⭐ 获取攻击目标：优先碰撞目标，否则取最近敌人（支持定时触发）
    getTarget(context) {
      if (context && context.target && context.target.gameData) {
        const t = context.target.gameData
        if (!t.isDead && !t.isBullet && !t.isPlayer) {
          return context.target
        }
      }
      if (!this.playerBall) return null
      const pos = this.playerBall.position
      let nearest = null
      let minDist = Infinity
      for (const b of this.balls) {
        const d = b.gameData
        if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
        const dx = b.position.x - pos.x
        const dy = b.position.y - pos.y
        const dist = dx * dx + dy * dy
        if (dist < minDist) { minDist = dist; nearest = b }
      }
      return nearest
    },

    executeActions(actions, context) {
      if (!actions || actions.length === 0) return

      // 设置当前施法者（斗蛐蛐模式下区分 P1/P2）
      const caster = (context && context.player) || this.playerBall
      const casterId = caster ? (caster.gameData.playerId || 1) : 1
      const casterOwner = 'player' + casterId
      const prevCaster = this._currentCaster
      this._currentCaster = caster
      this._currentOwner = casterOwner

      for (const action of actions) {
        if (!action || !action.type) continue
        
        switch(action.type) {
          case 'heal': {
            const amount = action.amount || 20
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const oldHp = this.playerBall.gameData.hp
              this.playerBall.gameData.hp = Math.min(oldHp + amount, this.playerBall.gameData.maxHp)
              const healed = this.playerBall.gameData.hp - oldHp
              this.addLog('[HEAL] 恢复血量 +' + amount + ' (当前: ' + Math.floor(this.playerBall.gameData.hp) + ')')
              this.playSound('heal')
              // ⭐ 治疗飘字
              if (healed > 0 && this.playerBall.position) {
                this.damageTexts.push({
                  x: this.playerBall.position.x + (Math.random() - 0.5) * 15,
                  y: this.playerBall.position.y - 10,
                  value: Math.round(healed),
                  isCrit: false,
                  isHeal: true,
                  alpha: 1,
                  vy: -1,
                  life: 0.9
                })
              }
            }
            break
          }
          
          case 'buff_attack': {
            const amount = action.amount || 10
            const duration = action.duration || 3
            if (this.playerBall) {
              this.playerBall.gameData.attack += amount
              this.addLog('[ATK] 攻击力 +' + amount + ' 持续 ' + duration + '秒')
              const timer = setTimeout(() => {
                if (this.playerBall && !this.playerBall.gameData.isDead) {
                  this.playerBall.gameData.attack -= amount
                  this.addLog('[END] 攻击力 buff 消失')
                }
                this._removeTimeout(timer)
              }, duration * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }
          
          case 'buff_speed': {
            const percent = (action.percent || 50) / 100
            const duration = action.duration || 2
            if (this.playerBall) {
              const vel = this.playerBall.velocity
              Matter.Body.setVelocity(this.playerBall, {
                x: vel.x * (1 + percent),
                y: vel.y * (1 + percent)
              })
              this.addLog('[SPD] 速度 +' + (percent * 100) + '% 持续 ' + duration + '秒')
              const timer = setTimeout(() => {
                if (this.playerBall && !this.playerBall.gameData.isDead) {
                  const currentVel = this.playerBall.velocity
                  Matter.Body.setVelocity(this.playerBall, {
                    x: currentVel.x / (1 + percent),
                    y: currentVel.y / (1 + percent)
                  })
                  this.addLog('[END] 速度 buff 消失')
                }
                this._removeTimeout(timer)
              }, duration * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }
          
          case 'aoe_damage': {
            const damage = action.damage || 15
            const range = action.range || 80
            if (this.playerBall) {
              const pos = this.playerBall.position
              let hitCount = 0
              for (const b of this.balls) {
                if (b === this.playerBall) continue
                if (b.gameData.isDead) continue
                if (b.gameData.isPlayer) continue
                if (b.gameData.isBullet) continue
                const dx = b.position.x - pos.x
                const dy = b.position.y - pos.y
                const dist = Math.sqrt(dx*dx + dy*dy)
                if (dist < range) {
                  b.gameData.hp -= damage
                  if (b.gameData.hp < 0) b.gameData.hp = 0
                  hitCount++
                  this.checkDeath(b)
                }
              }
              this.addLog('[DMG] AOE 伤害 ' + damage + '，命中 ' + hitCount + ' 个敌人')
            }
            break
          }
          
          case 'damage_target': {
            const damage = action.damage || 10
            const target = this.getTarget(context)
            if (target) {
              this.applyDamage(target, damage)
              this.addLog('[DMG] 对目标造成 ' + damage + ' 点伤害')
              this.checkDeath(target)
            }
            break
          }

          case 'lifesteal': {
            const lsDamage = action.damage || 10
            const lsPercent = (action.percent || 50) / 100
            const lsTarget = this.getTarget(context)
            if (lsTarget && this.playerBall && !this.playerBall.gameData.isDead) {
              const dealt = this.applyDamage(lsTarget, lsDamage)
              const heal = Math.round(dealt * lsPercent)
              if (heal > 0) {
                this.playerBall.gameData.hp = Math.min(
                  this.playerBall.gameData.hp + heal,
                  this.playerBall.gameData.maxHp
                )
              }
              this.addLog('[VAMP] 吸血 ' + dealt + ' 伤害，恢复 ' + heal + ' 血量')
              this.checkDeath(lsTarget)
            }
            break
          }

          case 'poison': {
            const pDps = action.damage || 5
            const pDur = action.duration || 3
            const pTarget = this.getTarget(context)
            if (pTarget) {
              pTarget.gameData.poison = { dps: pDps, remaining: pDur, tickAcc: 0 }
              this.addLog('[PSN] 目标中毒 每秒 ' + pDps + ' 持续 ' + pDur + '秒')
            }
            break
          }

          case 'freeze': {
            const fPercent = (action.percent || 50) / 100
            const fDur = action.duration || 2
            const fTarget = this.getTarget(context)
            if (fTarget) {
              fTarget.gameData.freeze = { factor: fPercent, remaining: fDur }
              this.addLog('[FRZ] 目标冰冻 减速 ' + (fPercent * 100) + '% 持续 ' + fDur + '秒')
            }
            break
          }

          case 'true_damage': {
            const tdDamage = action.damage || 15
            const tdTarget = this.getTarget(context)
            if (tdTarget) {
              this.applyDamage(tdTarget, tdDamage, true)
              this.addLog('[TRUE] 真实伤害 ' + tdDamage + '（无视护盾）')
              this.checkDeath(tdTarget)
            }
            break
          }

          case 'dash': {
            const dPercent = (action.percent || 150) / 100
            const dDur = action.duration || 0.8
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const p = this.playerBall
              const speed = Math.sqrt(p.velocity.x * p.velocity.x + p.velocity.y * p.velocity.y)
              if (speed > 0.1) {
                const boost = speed * dPercent
                const nx = p.velocity.x / speed
                const ny = p.velocity.y / speed
                Matter.Body.setVelocity(p, { x: nx * boost, y: ny * boost })
              }
              this.playerBall.gameData.dashEnd = Date.now() + dDur * 1000
              this.addLog('[DASH] 冲刺！速度提升 ' + (dPercent * 100) + '%')
            }
            break
          }

          case 'blink': {
            const bDist = action.distance || 80
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const p = this.playerBall
              const speed = Math.sqrt(p.velocity.x * p.velocity.x + p.velocity.y * p.velocity.y)
              let dx = 0, dy = 0
              if (speed > 0.1) {
                dx = (p.velocity.x / speed) * bDist
                dy = (p.velocity.y / speed) * bDist
              } else {
                dx = bDist
                dy = 0
              }
              const container = this.$refs.container
              const w = container.clientWidth || 500
              const h = container.clientHeight || 400
              const r = p.circleRadius || 20
              let nx = p.position.x + dx
              let ny = p.position.y + dy
              nx = Math.max(r, Math.min(w - r, nx))
              ny = Math.max(r, Math.min(h - r, ny))
              Matter.Body.setPosition(p, { x: nx, y: ny })
              this.addLog('[BLINK] 闪现 ' + bDist + ' 像素')
            }
            break
          }

          case 'knockback': {
            const kForce = action.force || 15
            const kTarget = this.getTarget(context)
            if (kTarget && this.playerBall) {
              const dx = kTarget.position.x - this.playerBall.position.x
              const dy = kTarget.position.y - this.playerBall.position.y
              const dist = Math.sqrt(dx * dx + dy * dy) || 1
              Matter.Body.applyForce(kTarget, kTarget.position, {
                x: (dx / dist) * kForce * 0.01,
                y: (dy / dist) * kForce * 0.01
              })
              this.addLog('[KNOCK] 击退目标 推力' + kForce)
            }
            break
          }

          case 'pull_target': {
            const pForce = action.force || 12
            const pTarget = this.getTarget(context)
            if (pTarget && this.playerBall) {
              const dx = this.playerBall.position.x - pTarget.position.x
              const dy = this.playerBall.position.y - pTarget.position.y
              const dist = Math.sqrt(dx * dx + dy * dy) || 1
              Matter.Body.applyForce(pTarget, pTarget.position, {
                x: (dx / dist) * pForce * 0.01,
                y: (dy / dist) * pForce * 0.01
              })
              this.addLog('[PULL] 牵引目标 拉力' + pForce)
            }
            break
          }

          case 'sticky_target': {
            const stPercent = (action.percent || 70) / 100
            const stDur = action.duration || 2
            const stTarget = this.getTarget(context)
            if (stTarget) {
              stTarget.gameData.freeze = { factor: stPercent, remaining: stDur }
              this.addLog('[STICKY] 粘粘目标 减速 ' + (stPercent * 100) + '% 持续 ' + stDur + '秒')
            }
            break
          }

          case 'chain_bind': {
            const cbDamage = action.damage || 5
            const cbDur = action.duration || 2.5
            const cbMaxDist = action.maxDist || 150
            const cbTarget = this.getTarget(context)
            if (cbTarget && this.playerBall) {
              this.chains.push({
                target: cbTarget,
                dps: cbDamage,
                remaining: cbDur,
                maxDist: cbMaxDist,
                tickAcc: 0
              })
              this.addLog('[CHAIN] 锁链束缚 每秒' + cbDamage + '伤害 持续' + cbDur + '秒')
            }
            break
          }

          case 'leave_trail': {
            const ltDamage = action.damage || 8
            const ltDur = action.duration || 3
            const ltRadius = action.radius || 40
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.effectAreas.push({
                type: 'trail',
                x: this.playerBall.position.x,
                y: this.playerBall.position.y,
                radius: ltRadius,
                dps: ltDamage,
                remaining: ltDur,
                tickAcc: 0
              })
              this.addLog('[TRAIL] 留下痕迹 每秒' + ltDamage + '伤害 持续' + ltDur + '秒')
            }
            break
          }

          case 'tornado': {
            const tDamage = action.damage || 10
            const tDur = action.duration || 4
            const tRadius = action.radius || 60
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.effectAreas.push({
                type: 'tornado',
                x: this.playerBall.position.x,
                y: this.playerBall.position.y,
                radius: tRadius,
                dps: tDamage,
                remaining: tDur,
                tickAcc: 0,
                followPlayer: true,
                rotation: 0
              })
              this.addLog('[TORNADO] 召唤旋风 每秒' + tDamage + '伤害 持续' + tDur + '秒')
            }
            break
          }

          case 'shield': {
            const sAmount = action.amount || 30
            const sDur = action.duration || 4
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.shield = (this.playerBall.gameData.shield || 0) + sAmount
              this.addLog('[SHLD] 生成护盾 ' + sAmount + ' 持续 ' + sDur + '秒')
              const timer = setTimeout(() => {
                if (this.playerBall && !this.playerBall.gameData.isDead) {
                  this.playerBall.gameData.shield = 0
                  this.addLog('[END] 护盾消失')
                }
                this._removeTimeout(timer)
              }, sDur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'reflect_damage': {
            const rPercent = (action.percent || 40) / 100
            const rDur = action.duration || 3
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.reflect = { factor: rPercent, remaining: rDur }
              this.addLog('[REFL] 反伤护体 ' + (rPercent * 100) + '% 持续 ' + rDur + '秒')
            }
            break
          }

          case 'execute_kill': {
            const ekThreshold = (action.threshold || 30) / 100
            const ekTarget = this.getTarget(context)
            if (ekTarget) {
              const ratio = ekTarget.gameData.hp / ekTarget.gameData.maxHp
              if (ratio <= ekThreshold) {
                this.applyDamage(ekTarget, ekTarget.gameData.hp, true)
                this.addLog('[EXEC] 斩杀！目标血量 ' + Math.round(ratio * 100) + '% 低于阈值，直接击杀')
                this.checkDeath(ekTarget)
              } else {
                this.addLog('[EXEC] 目标血量 ' + Math.round(ratio * 100) + '% 未达斩杀线')
              }
            }
            break
          }

          case 'chain_lightning': {
            const clDamage = action.damage || 12
            const clChains = action.chains || 3
            const clRange = action.range || 120
            const clTarget = this.getTarget(context)
            if (clTarget && this.playerBall) {
              let hit = clTarget
              const hitSet = new Set()
              let chainCount = 0
              while (hit && chainCount < clChains) {
                hitSet.add(hit)
                this.applyDamage(hit, clDamage)
                this.checkDeath(hit)
                chainCount++
                // 寻找下一个最近的未命中敌人
                let next = null
                let minDist = clRange * clRange
                const pos = hit.position
                for (const b of this.balls) {
                  if (hitSet.has(b)) continue
                  const d = b.gameData
                  if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
                  const dx = b.position.x - pos.x
                  const dy = b.position.y - pos.y
                  const dist = dx * dx + dy * dy
                  if (dist < minDist) { minDist = dist; next = b }
                }
                hit = next
              }
              this.addLog('[CHAIN] 连锁闪电命中 ' + chainCount + ' 个目标，每个 ' + clDamage + ' 伤害')
            }
            break
          }

          case 'mark_target': {
            const mPercent = (action.percent || 30) / 100
            const mDur = action.duration || 3
            const mTarget = this.getTarget(context)
            if (mTarget) {
              mTarget.gameData.mark = { factor: mPercent, remaining: mDur }
              this.addLog('[MARK] 标记目标 受到伤害+' + (mPercent * 100) + '% 持续 ' + mDur + '秒')
            }
            break
          }
          
          case 'shoot_bullet': {
            const bSpeedX = action.speedX || 5
            const bSpeedY = action.speedY || 0
            const bAttack = action.attack || 5
            const bHp = action.hp || 30
            const bPierce = action.pierce || 0
            const bTrajectory = action.trajectory || 'straight'
            this.shootBullet(bSpeedX, bSpeedY, bAttack, bHp, null, bPierce, bTrajectory)
            break
          }
          
          case 'probability': {
            const prob = action.prob || 50
            if (Math.random() * 100 < prob) {
              if (action.nestedActions && action.nestedActions.length > 0) {
                this.executeActions(action.nestedActions, context)
              }
            }
            break
          }
          
          case 'repeat': {
            const count = action.count || 3
            if (action.nestedActions && action.nestedActions.length > 0) {
              for (let i = 0; i < count; i++) {
                this.executeActions(action.nestedActions, context)
              }
            }
            break
          }

          case 'spend_energy': {
            const cost = action.cost || 30
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const data = this.playerBall.gameData
              if ((data.energy || 0) >= cost) {
                data.energy -= cost
                if (action.nestedActions && action.nestedActions.length > 0) {
                  this.executeActions(action.nestedActions, context)
                }
                this.addLog('[ENG] 消耗能量 ' + cost + ' 点 (剩余: ' + Math.floor(data.energy) + ')')
              } else {
                this.addLog('[ENG] 能量不足，跳过 (需要: ' + cost + ' 当前: ' + Math.floor(data.energy || 0) + ')')
              }
            }
            break
          }
          
          case 'set_variable': {
            const varName = action.varName
            const value = action.value || 0
            this.variables[varName] = value
            this.addLog('[VAR] 设置变量 ' + varName + ' = ' + value)
            break
          }
          
          case 'modify_variable': {
            const varName = action.varName
            const delta = action.delta || 1
            if (this.variables[varName] === undefined) {
              this.variables[varName] = delta
            } else {
              this.variables[varName] += delta
            }
            this.addLog('[VAR] 改变变量 ' + varName + ' += ' + delta + ' (当前: ' + this.variables[varName] + ')')
            break
          }
          
          case 'random_int': {
            const min = Math.ceil(action.min || 1)
            const max = Math.floor(action.max || 10)
            const randomVal = Math.floor(Math.random() * (max - min + 1)) + min
            this.addLog('[RND] 随机整数: ' + randomVal + ' (范围: ' + min + '-' + max + ')')
            
            if (context && context.target && !context.target.gameData.isDead) {
              if (context.target.gameData.isPlayer) {
                const bonus = this.variables['atk_bonus'] || 0
                const totalBuff = randomVal + bonus
                this.playerBall.gameData.attack += totalBuff
                this.addLog('[ATK] 攻击力临时 +' + totalBuff)
                const timer = setTimeout(() => {
                  if (this.playerBall && !this.playerBall.gameData.isDead) {
                    this.playerBall.gameData.attack -= totalBuff
                  }
                  this._removeTimeout(timer)
                }, 3000)
                this._timeoutTimers.push(timer)
              } else if (!context.target.gameData.isBullet && !context.target.gameData.isClone) {
                this.damageEnemy(context.target, randomVal)
              }
            }
            break
          }
          
          case 'random_float': {
            const min = action.min || 0
            const max = action.max || 1
            const randomVal = Math.random() * (max - min) + min
            this.addLog('[RND] 随机小数: ' + randomVal.toFixed(2) + ' (范围: ' + min + '-' + max + ')')
            
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const vel = this.playerBall.velocity
              Matter.Body.setVelocity(this.playerBall, {
                x: vel.x * randomVal,
                y: vel.y * randomVal
              })
              this.addLog('[SPD] 速度调整为 ' + (randomVal * 100).toFixed(0) + '%')
            }
            break
          }
          
          case 'use_random_as_value': {
            const target = action.target || 'damage'
            const min = action.min || 5
            const max = action.max || 20
            const randomVal = Math.floor(Math.random() * (max - min + 1)) + min
            
            if (target === 'damage') {
              if (context && context.target && !context.target.gameData.isDead) {
                context.target.gameData.hp -= randomVal
                if (context.target.gameData.hp < 0) context.target.gameData.hp = 0
                this.addLog('[DMG] 随机伤害 ' + randomVal + ' (范围: ' + min + '-' + max + ')')
                this.checkDeath(context.target)
              }
            } else if (target === 'heal') {
              if (this.playerBall && !this.playerBall.gameData.isDead) {
                const oldHp = this.playerBall.gameData.hp
                this.playerBall.gameData.hp = Math.min(oldHp + randomVal, this.playerBall.gameData.maxHp)
                this.addLog('[HEAL] 随机恢复 ' + randomVal + ' (范围: ' + min + '-' + max + ')')
              }
            } else if (target === 'attack') {
              if (this.playerBall) {
                this.playerBall.gameData.attack += randomVal
                this.addLog('[ATK] 攻击力随机 +' + randomVal + ' (范围: ' + min + '-' + max + ')')
                const timer = setTimeout(() => {
                  if (this.playerBall && !this.playerBall.gameData.isDead) {
                    this.playerBall.gameData.attack -= randomVal
                  }
                  this._removeTimeout(timer)
                }, 3000)
                this._timeoutTimers.push(timer)
              }
            }
            break
          }

          case 'invincible': {
            const dur = action.duration || 2
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.invincible = Math.max(this.playerBall.gameData.invincible, dur)
              this.addLog('[INV] 无敌 ' + dur + ' 秒')
            }
            break
          }

          case 'berserk': {
            const atkPct = (action.atkPercent || 40) / 100
            const spdPct = (action.spdPercent || 25) / 100
            const dur = action.duration || 4
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.berserk = { atkFactor: atkPct, spdFactor: spdPct, remaining: dur }
              const baseAtk = this.playerBall.gameData.baseAttack || this.playerBall.gameData.attack
              this.playerBall.gameData.baseAttack = baseAtk
              this.playerBall.gameData.attack = Math.round(baseAtk * (1 + atkPct))
              this.addLog('[BRK] 狂暴 攻击+' + (atkPct * 100) + '% 速度+' + (spdPct * 100) + '% 持续' + dur + '秒')
            }
            break
          }

          case 'raise_defense': {
            const pct = (action.percent || 30) / 100
            const dur = action.duration || 4
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.defense = { factor: pct, remaining: dur }
              this.addLog('[DEF] 强化防御 减伤' + (pct * 100) + '% 持续' + dur + '秒')
            }
            break
          }

          case 'regen': {
            const amt = action.amount || 5
            const dur = action.duration || 5
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.regen = { amount: amt, remaining: dur, tickAcc: 0 }
              this.addLog('[REG] 持续治疗 每秒+' + amt + ' 持续' + dur + '秒')
            }
            break
          }

          case 'crit_rate': {
            const pct = (action.percent || 30) / 100
            const dur = action.duration || 5
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.critRate = { factor: pct, remaining: dur }
              this.addLog('[CRT] 暴击率+' + (pct * 100) + '% 持续' + dur + '秒')
            }
            break
          }

          case 'guaranteed_crit': {
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.nextCrit = true
              this.addLog('[CRT] 下次攻击必定暴击')
            }
            break
          }

          case 'cooldown_reduction': {
            const pct = (action.percent || 30) / 100
            const dur = action.duration || 5
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.cdr = { factor: pct, remaining: dur }
              this.addLog('[CDR] 冷却缩减-' + (pct * 100) + '% 持续' + dur + '秒')
            }
            break
          }

          case 'stun_target': {
            const dur = action.duration || 1.5
            const target = this.getTarget(context)
            if (target && !target.gameData.isBullet) {
              target.gameData.stun = Math.max(target.gameData.stun, dur)
              this.addLog('[STN] 眩晕目标 ' + dur + ' 秒')
            }
            break
          }

          case 'fear_target': {
            const dur = action.duration || 2
            const target = this.getTarget(context)
            if (target && !target.gameData.isBullet) {
              target.gameData.fear = Math.max(target.gameData.fear, dur)
              this.addLog('[FER] 恐惧目标 ' + dur + ' 秒')
            }
            break
          }

          case 'path_cruise': {
            const pattern = action.pattern || 'circle'
            const amp = action.amplitude || 80
            const spd = action.speed || 2
            const dur = action.duration || 5
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.playerBall.gameData.cruise = {
                pattern: pattern,
                amplitude: amp,
                speed: spd,
                remaining: dur,
                baseX: this.playerBall.position.x,
                baseY: this.playerBall.position.y,
                startTime: Date.now()
              }
              this.addLog('[CRS] 路径巡航 模式:' + pattern + ' 幅度:' + amp + ' 持续' + dur + '秒')
            }
            break
          }

          case 'summon_turret': {
            const atk = action.attack || 8
            const hp = action.hp || 30
            const range = action.range || 120
            const dur = action.duration || 6
            // 检查场上召唤物数量上限
            const activeSummons = this.balls.filter(b => b.gameData.isClone && b.gameData.owner === 'player').length
            if (activeSummons >= SUMMON_MAX_ACTIVE) {
              this.addLog('[SUMMON] 召唤物已达上限(' + SUMMON_MAX_ACTIVE + ')，无法继续召唤')
              break
            }
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const pos = this.playerBall.position
              const container = this.$refs.container
              const w = container.clientWidth || 500
              const h = container.clientHeight || 400
              const spawnX = Math.min(Math.max(pos.x + (Math.random() - 0.5) * 60, 30), w - 30)
              const spawnY = Math.min(Math.max(pos.y + (Math.random() - 0.5) * 60, 30), h - 30)
              const turret = this.createBall(spawnX, spawnY, 18, '#8E44AD', false, {
                hp: hp,
                attack: atk,
                isClone: true,
                owner: this._currentOwner || 'player',
                summonType: 'turret',
                summonRange: range
              })
              Matter.Body.setVelocity(turret, { x: 0, y: 0 })
              this.addLog('[SUM] 召唤固定炮塔 ATK:' + atk + ' HP:' + hp + ' 范围:' + range + ' 持续' + dur + '秒')
              const timer = setTimeout(() => {
                if (turret && !turret.gameData.isDead) {
                  turret.gameData.isDead = true
                  this.addLog('[END] 炮塔消失')
                }
                this._removeTimeout(timer)
              }, dur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'summon_warrior': {
            const atk = action.attack || 10
            const hp = action.hp || 50
            const spd = action.speed || 2
            const dur = action.duration || 8
            // 检查场上召唤物数量上限
            const activeSummons = this.balls.filter(b => b.gameData.isClone && b.gameData.owner === 'player').length
            if (activeSummons >= SUMMON_MAX_ACTIVE) {
              this.addLog('[SUMMON] 召唤物已达上限(' + SUMMON_MAX_ACTIVE + ')，无法继续召唤')
              break
            }
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const pos = this.playerBall.position
              const container = this.$refs.container
              const w = container.clientWidth || 500
              const h = container.clientHeight || 400
              const spawnX = Math.min(Math.max(pos.x + (Math.random() - 0.5) * 50, 30), w - 30)
              const spawnY = Math.min(Math.max(pos.y + (Math.random() - 0.5) * 50, 30), h - 30)
              const warrior = this.createBall(spawnX, spawnY, 22, '#9B59B6', false, {
                hp: hp,
                attack: atk,
                isClone: true,
                owner: this._currentOwner || 'player',
                summonType: 'warrior',
                summonSpeed: spd
              })
              this.addLog('[SUM] 召唤独立战士 ATK:' + atk + ' HP:' + hp + ' 持续' + dur + '秒')
              const timer = setTimeout(() => {
                if (warrior && !warrior.gameData.isDead) {
                  warrior.gameData.isDead = true
                  this.addLog('[END] 战士消失')
                }
                this._removeTimeout(timer)
              }, dur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'summon_follower': {
            const atk = action.attack || 6
            const hp = action.hp || 25
            const followDist = action.followDist || 40
            const dur = action.duration || 7
            // 检查场上召唤物数量上限
            const activeSummons = this.balls.filter(b => b.gameData.isClone && b.gameData.owner === 'player').length
            if (activeSummons >= SUMMON_MAX_ACTIVE) {
              this.addLog('[SUMMON] 召唤物已达上限(' + SUMMON_MAX_ACTIVE + ')，无法继续召唤')
              break
            }
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const pos = this.playerBall.position
              const follower = this.createBall(pos.x + 30, pos.y, 16, '#AF7AC5', false, {
                hp: hp,
                attack: atk,
                isClone: true,
                owner: this._currentOwner || 'player',
                summonType: 'follower',
                summonFollowDist: followDist
              })
              this.addLog('[SUM] 召唤护卫分身 ATK:' + atk + ' HP:' + hp + ' 距离:' + followDist + ' 持续' + dur + '秒')
              const timer = setTimeout(() => {
                if (follower && !follower.gameData.isDead) {
                  follower.gameData.isDead = true
                  this.addLog('[END] 护卫消失')
                }
                this._removeTimeout(timer)
              }, dur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'summon_chaser': {
            const atk = action.attack || 12
            const hp = action.hp || 20
            const spd = action.speed || 4
            const dur = action.duration || 5
            // 检查场上召唤物数量上限
            const activeSummons = this.balls.filter(b => b.gameData.isClone && b.gameData.owner === 'player').length
            if (activeSummons >= SUMMON_MAX_ACTIVE) {
              this.addLog('[SUMMON] 召唤物已达上限(' + SUMMON_MAX_ACTIVE + ')，无法继续召唤')
              break
            }
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const pos = this.playerBall.position
              const chaser = this.createBall(pos.x, pos.y, 15, '#BB8FCE', false, {
                hp: hp,
                attack: atk,
                isClone: true,
                owner: this._currentOwner || 'player',
                summonType: 'chaser',
                summonSpeed: spd
              })
              this.addLog('[SUM] 召唤追击者 ATK:' + atk + ' HP:' + hp + ' 速度:' + spd + ' 持续' + dur + '秒')
              const timer = setTimeout(() => {
                if (chaser && !chaser.gameData.isDead) {
                  chaser.gameData.isDead = true
                  this.addLog('[END] 追击者消失')
                }
                this._removeTimeout(timer)
              }, dur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'summon_trap': {
            const dmg = action.damage || 25
            const triggerRange = action.triggerRange || 50
            const explosionRange = action.explosionRange || 70
            const dur = action.duration || 10
            // 检查场上召唤物数量上限
            const activeSummons = this.balls.filter(b => b.gameData.isClone && b.gameData.owner === 'player').length
            if (activeSummons >= SUMMON_MAX_ACTIVE) {
              this.addLog('[SUMMON] 召唤物已达上限(' + SUMMON_MAX_ACTIVE + ')，无法继续召唤')
              break
            }
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const pos = this.playerBall.position
              const container = this.$refs.container
              const w = container.clientWidth || 500
              const h = container.clientHeight || 400
              const spawnX = Math.min(Math.max(pos.x + (Math.random() - 0.5) * 80, 30), w - 30)
              const spawnY = Math.min(Math.max(pos.y + (Math.random() - 0.5) * 80, 30), h - 30)
              const trap = this.createBall(spawnX, spawnY, 14, '#7D3C98', false, {
                hp: 1,
                attack: 0,
                isClone: true,
                owner: this._currentOwner || 'player',
                summonType: 'trap',
                summonTriggerRange: triggerRange,
                summonExplosionRange: explosionRange,
                summonExplosionDamage: dmg
              })
              Matter.Body.setVelocity(trap, { x: 0, y: 0 })
              Matter.Body.setStatic(trap, true)
              this.addLog('[SUM] 召唤陷阱 伤害:' + dmg + ' 触发:' + triggerRange + ' 爆炸:' + explosionRange + ' 持续' + dur + '秒')
              const timer = setTimeout(() => {
                if (trap && !trap.gameData.isDead) {
                  trap.gameData.isDead = true
                  this.addLog('[END] 陷阱失效')
                }
                this._removeTimeout(timer)
              }, dur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'summon_growing': {
            const baseAtk = action.baseAtk || 3
            const baseHp = action.baseHp || 15
            const growth = action.growth || 2
            const dur = action.duration || 10
            // 检查场上召唤物数量上限
            const activeSummons = this.balls.filter(b => b.gameData.isClone && b.gameData.owner === 'player').length
            if (activeSummons >= SUMMON_MAX_ACTIVE) {
              this.addLog('[SUMMON] 召唤物已达上限(' + SUMMON_MAX_ACTIVE + ')，无法继续召唤')
              break
            }
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const pos = this.playerBall.position
              const growing = this.createBall(pos.x - 25, pos.y, 14, '#A569BD', false, {
                hp: baseHp,
                maxHp: baseHp,
                attack: baseAtk,
                isClone: true,
                owner: this._currentOwner || 'player',
                summonType: 'growing',
                summonGrowth: growth,
                summonGrowthAcc: 0
              })
              this.addLog('[SUM] 召唤成长体 ATK:' + baseAtk + ' HP:' + baseHp + ' 增长:' + growth + ' 持续' + dur + '秒')
              const timer = setTimeout(() => {
                if (growing && !growing.gameData.isDead) {
                  growing.gameData.isDead = true
                  this.addLog('[END] 成长体消失')
                }
                this._removeTimeout(timer)
              }, dur * 1000)
              this._timeoutTimers.push(timer)
            }
            break
          }

          case 'gain_energy': {
            const amt = action.amount || 20
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const data = this.playerBall.gameData
              data.energy = Math.min((data.energy || 0) + amt, data.maxEnergy || MAX_ENERGY)
              this.addLog('[ENG] 获得能量 +' + amt + ' (当前: ' + Math.floor(data.energy) + '/' + data.maxEnergy + ')')
            }
            break
          }

          case 'reset_skills': {
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              this.stopIntervalActions()
              this.startIntervalActions()
              this.addLog('[RST] 技能冷却已重置！所有定时技能立即触发')
            }
            break
          }

          case 'permanent_growth': {
            const atkGain = action.atkGain || 3
            const hpGain = action.hpGain || 10
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const data = this.playerBall.gameData
              data.attack += atkGain
              data.maxHp += hpGain
              data.hp += hpGain
              data.growthLevel = (data.growthLevel || 0) + 1
              const r = this.playerBall.circleRadius || DEFAULT_BALL_RADIUS
              this.playerBall.circleRadius = Math.min(MAX_BALL_RADIUS, r + 0.5)
              this.addLog('[GRW] 永久成长 Lv.' + data.growthLevel + ' ATK+' + atkGain + ' MaxHP+' + hpGain)
            }
            break
          }

          case 'gain_resource': {
            const name = action.name || '金币'
            const amt = action.amount || 10
            if (this.playerBall && !this.playerBall.gameData.isDead) {
              const data = this.playerBall.gameData
              if (!data.resources) data.resources = {}
              data.resources[name] = (data.resources[name] || 0) + amt
              this.addLog('[RES] 获得 ' + name + ' +' + amt + ' (总计: ' + data.resources[name] + ')')
            }
            break
          }

        }
      }
    },

    drawHealthBars(ctx) {
      ctx.save()

      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i]
        const data = b.gameData
        // ⭐ 濒死中的球继续渲染（缩小动画），已彻底死亡的跳过
        if (data.isDead) continue

        const pos = b.position
        const radius = b.circleRadius || DEFAULT_BALL_RADIUS
        const vel = b.velocity || { x: 0, y: 0 }
        
        // 子弹特殊渲染
        if (data.isBullet) {
          // 敌方子弹用红色，玩家子弹用黄色
          const isEnemyBullet = data.owner === 'enemy'
          const coreCol = isEnemyBullet ? '#FF4444' : '#F1C40F'
          const glowR = isEnemyBullet ? 255 : 255
          const glowG = isEnemyBullet ? 68 : 235
          const glowB = isEnemyBullet ? 68 : 59
          const midG = isEnemyBullet ? 68 : 196
          const midB = isEnemyBullet ? 68 : 15
          // 外发光
          const gradient = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, radius + 8)
          gradient.addColorStop(0, 'rgba(' + glowR + ', ' + glowG + ', ' + glowB + ', 0.9)')
          gradient.addColorStop(0.5, 'rgba(' + glowR + ', ' + midG + ', ' + midB + ', 0.5)')
          gradient.addColorStop(1, 'rgba(' + glowR + ', ' + midG + ', ' + midB + ', 0)')
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 8, 0, Math.PI * 2)
          ctx.fillStyle = gradient
          ctx.fill()

          // 核心
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius * 0.7, 0, Math.PI * 2)
          ctx.fillStyle = coreCol
          ctx.fill()
          
          // 高光点
          ctx.beginPath()
          ctx.arc(pos.x - radius * 0.3, pos.y - radius * 0.3, radius * 0.2, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)'
          ctx.fill()
          
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.font = 'bold 14px "Courier New"'
          ctx.fillStyle = '#1a1a2e'
          ctx.fillText(Math.floor(data.hp), pos.x, pos.y)
          ctx.textBaseline = 'alphabetic'
          continue
        }
        
        // === 通用金属质感小球 ===

        // ⭐ 决斗濒死效果：缩小 + 闪烁
        let renderRadius = radius
        let dyingAlpha = 1
        if (data.duelDying > 0) {
          const dyingProgress = 1 - (data.duelDying / DUEL_DEATH_COUNTDOWN) // 0→1
          renderRadius = radius * (1 - dyingProgress * 0.6) // 缩小到 40%
          dyingAlpha = 0.4 + 0.5 * Math.abs(Math.sin(performance.now() * 0.03)) // 闪烁
        }

        // ⭐ 绝地反击光环：血量<30% 时显示红色脉冲光环
        if (this.duelMode && (data.playerId === 1 || data.playerId === 2) && data.duelDying === 0) {
          const hpRatio = data.maxHp > 0 ? data.hp / data.maxHp : 1
          if (hpRatio < 0.3) {
            const pulseR = renderRadius * (1.8 + 0.3 * Math.sin(performance.now() * 0.012))
            const auraGrad = ctx.createRadialGradient(pos.x, pos.y, renderRadius, pos.x, pos.y, pulseR)
            auraGrad.addColorStop(0, 'rgba(231, 76, 60, 0.5)')
            auraGrad.addColorStop(1, 'rgba(231, 76, 60, 0)')
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, pulseR, 0, Math.PI * 2)
            ctx.fillStyle = auraGrad
            ctx.fill()
          }
        }

        ctx.globalAlpha = dyingAlpha

        // 1. 外发光层
        let glowColor
        if (data.isPlayer) glowColor = 'rgba(255, 107, 107, 0.25)'
        else if (data.isClone) glowColor = 'rgba(155, 89, 182, 0.25)'
        else if (data.isEnemy && data.color) {
          const gc = data.color.replace('#', '')
          const gn = parseInt(gc.length === 3 ? gc.split('').map(c => c + c).join('') : gc, 16)
          glowColor = 'rgba(' + ((gn >> 16) & 0xff) + ', ' + ((gn >> 8) & 0xff) + ', ' + (gn & 0xff) + ', 0.28)'
        }
        else glowColor = 'rgba(52, 152, 219, 0.25)'

        const glowGrad = ctx.createRadialGradient(pos.x, pos.y, renderRadius * 0.6, pos.x, pos.y, renderRadius * 1.6)
        glowGrad.addColorStop(0, glowColor)
        glowGrad.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, renderRadius * 1.6, 0, Math.PI * 2)
        ctx.fillStyle = glowGrad
        ctx.fill()
        
        // 2. 球体主体 - 金属渐变
        const ballGrad = ctx.createRadialGradient(
          pos.x - renderRadius * 0.4, pos.y - renderRadius * 0.4, renderRadius * 0.1,
          pos.x, pos.y, renderRadius
        )
        
        if (data.isPlayer) {
          const isP2 = data.playerId === 2
          if (isP2) {
            ballGrad.addColorStop(0, '#85c1e9')
            ballGrad.addColorStop(0.4, '#3498DB')
            ballGrad.addColorStop(0.8, '#21618C')
            ballGrad.addColorStop(1, '#154360')
          } else {
            ballGrad.addColorStop(0, '#ff9999')
            ballGrad.addColorStop(0.4, '#FF6B6B')
            ballGrad.addColorStop(0.8, '#c0392b')
            ballGrad.addColorStop(1, '#7d1f12')
          }
        } else if (data.isClone) {
          ballGrad.addColorStop(0, '#c39bd3')
          ballGrad.addColorStop(0.4, '#9B59B6')
          ballGrad.addColorStop(0.8, '#6c3483')
          ballGrad.addColorStop(1, '#4a235a')
        } else if (data.isEnemy && data.color) {
          const c = data.color
          ballGrad.addColorStop(0, this.shadeColor(c, 28))
          ballGrad.addColorStop(0.4, c)
          ballGrad.addColorStop(0.8, this.shadeColor(c, -22))
          ballGrad.addColorStop(1, this.shadeColor(c, -42))
        } else {
          ballGrad.addColorStop(0, '#5dade2')
          ballGrad.addColorStop(0.4, '#3498db')
          ballGrad.addColorStop(0.8, '#1f618d')
          ballGrad.addColorStop(1, '#0e3a5c')
        }

        ctx.beginPath()
        ctx.arc(pos.x, pos.y, renderRadius, 0, Math.PI * 2)
        ctx.fillStyle = ballGrad
        ctx.fill()

        // 命中闪光效果
        if (data.hitFlash > 0) {
          const flashRadius = renderRadius * (1 + data.hitFlash * 0.3)
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, flashRadius, 0, Math.PI * 2)
          const flashAlpha = Math.max(0, data.hitFlash - 0.3)
          const flashColor = data.lastHitWasCrit ? 'rgba(255, 215, 0,' : 'rgba(255, 255, 255,'
          ctx.fillStyle = flashColor + flashAlpha.toFixed(2) + ')'
          ctx.fill()
          data.hitFlash -= 0.08 // 每帧衰减
          if (data.hitFlash < 0) data.hitFlash = 0
        }

        // 3. 外环描边
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, renderRadius, 0, Math.PI * 2)
        let strokeColor
        if (data.isPlayer) strokeColor = data.playerId === 2 ? '#2980B9' : '#ff5555'
        else if (data.isClone) strokeColor = '#7d3c98'
        else if (data.isEnemy && data.color) strokeColor = this.shadeColor(data.color, -10)
        else strokeColor = '#2471a3'
        ctx.strokeStyle = strokeColor
        ctx.lineWidth = 2
        ctx.stroke()

        // 3.5 状态特效层：护盾/中毒/冰冻
        if (data.shield && data.shield > 0) {
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 5, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(0, 212, 255, 0.85)'
          ctx.lineWidth = 3
          ctx.shadowColor = 'rgba(0, 212, 255, 0.6)'
          ctx.shadowBlur = 10
          ctx.stroke()
          ctx.shadowColor = 'transparent'
          ctx.shadowBlur = 0
        }
        if (data.poison) {
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius * 0.95, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(46, 204, 113, 0.28)'
          ctx.fill()
        }
        if (data.freeze) {
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius * 0.95, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(52, 152, 219, 0.28)'
          ctx.fill()
          // 冰晶边框
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 2, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(133, 193, 233, 0.7)'
          ctx.lineWidth = 1.5
          ctx.stroke()
        }
        if (data.mark && data.mark.remaining > 0) {
          // 标记：红色十字准星
          ctx.strokeStyle = 'rgba(231, 76, 60, 0.9)'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(pos.x - radius - 6, pos.y)
          ctx.lineTo(pos.x - radius - 2, pos.y)
          ctx.moveTo(pos.x + radius + 2, pos.y)
          ctx.lineTo(pos.x + radius + 6, pos.y)
          ctx.moveTo(pos.x, pos.y - radius - 6)
          ctx.lineTo(pos.x, pos.y - radius - 2)
          ctx.moveTo(pos.x, pos.y + radius + 2)
          ctx.lineTo(pos.x, pos.y + radius + 6)
          ctx.stroke()
        }
        if (data.reflect && data.reflect.remaining > 0) {
          // 反伤：橙色荆棘环
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 4, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(230, 126, 34, 0.8)'
          ctx.lineWidth = 1.5
          ctx.setLineDash([4, 3])
          ctx.stroke()
          ctx.setLineDash([])
        }

        // 无敌：金色护盾
        if (data.invincible > 0) {
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 6, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(255, 215, 0, 0.85)'
          ctx.lineWidth = 3
          ctx.shadowColor = 'rgba(255, 215, 0, 0.6)'
          ctx.shadowBlur = 15
          ctx.stroke()
          ctx.shadowBlur = 0
        }

        // 防御强化：蓝色护甲光
        if (data.defense && data.defense.remaining > 0) {
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 3, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(52, 152, 219, 0.7)'
          ctx.lineWidth = 2.5
          ctx.setLineDash([6, 4])
          ctx.stroke()
          ctx.setLineDash([])
        }

        // 持续治疗：绿色脉动
        if (data.regen && data.regen.remaining > 0) {
          const pulse = 0.5 + 0.5 * Math.sin(Date.now() / 200)
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius * 0.9, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(46, 204, 113, ' + (0.2 + pulse * 0.15) + ')'
          ctx.fill()
        }

        // 暴击率：橙色闪烁
        if (data.critRate && data.critRate.remaining > 0) {
          const flicker = Math.random() > 0.5 ? 1 : 0.6
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 2, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(231, 76, 60, ' + (0.7 * flicker) + ')'
          ctx.lineWidth = 2
          ctx.stroke()
        }

        // 下次必暴：顶部红星
        if (data.nextCrit) {
          ctx.fillStyle = 'rgba(231, 76, 60, 0.95)'
          ctx.beginPath()
          const starX = pos.x
          const starY = pos.y - radius - 12
          for (let i = 0; i < 5; i++) {
            const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2
            const r = i === 0 ? 0 : 6
            const px = starX + Math.cos(angle) * 6
            const py = starY + Math.sin(angle) * 6
            if (i === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.closePath()
          ctx.fill()
        }

        // 冷却缩减：青色螺旋点
        if (data.cdr && data.cdr.remaining > 0) {
          ctx.fillStyle = 'rgba(0, 212, 170, 0.9)'
          for (let i = 0; i < 3; i++) {
            const angle = Date.now() / 300 + (i * Math.PI * 2) / 3
            const px = pos.x + Math.cos(angle) * (radius + 8)
            const py = pos.y + Math.sin(angle) * (radius + 8)
            ctx.beginPath()
            ctx.arc(px, py, 2.5, 0, Math.PI * 2)
            ctx.fill()
          }
        }

        // 眩晕：黄色星星旋转
        if (data.stun > 0) {
          ctx.strokeStyle = 'rgba(241, 196, 15, 0.9)'
          ctx.lineWidth = 2
          const starCount = 3
          for (let i = 0; i < starCount; i++) {
            const angle = Date.now() / 200 + (i * Math.PI * 2) / starCount
            const sx = pos.x + Math.cos(angle) * (radius + 10)
            const sy = pos.y - radius - 5 + Math.sin(angle) * 6
            ctx.beginPath()
            for (let j = 0; j < 4; j++) {
              const a = angle + (j * Math.PI) / 2
              const px = sx + Math.cos(a) * 4
              const py = sy + Math.sin(a) * 4
              if (j === 0) ctx.moveTo(px, py)
              else ctx.lineTo(px, py)
            }
            ctx.closePath()
            ctx.stroke()
          }
        }

        // 恐惧：紫色颤抖
        if (data.fear > 0) {
          const shake = (Math.random() - 0.5) * 2
          ctx.beginPath()
          ctx.arc(pos.x + shake, pos.y, radius * 0.95, 0, Math.PI * 2)
          ctx.fillStyle = 'rgba(155, 89, 182, 0.3)'
          ctx.fill()
        }

        // 狂暴：红色气焰
        if (data.berserk && data.berserk.remaining > 0) {
          const flameGrad = ctx.createRadialGradient(pos.x, pos.y, radius, pos.x, pos.y, radius + 12)
          flameGrad.addColorStop(0, 'rgba(231, 76, 60, 0.4)')
          flameGrad.addColorStop(1, 'rgba(231, 76, 60, 0)')
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 12, 0, Math.PI * 2)
          ctx.fillStyle = flameGrad
          ctx.fill()
        }

        // ⭐ 残血狂暴（敌人 AI rage 模式）：红色脉动气焰 + 抖动
        if (data.aiMode === 'rage') {
          const pulse = 1 + 0.15 * Math.sin(performance.now() * 0.015)
          const rageGrad = ctx.createRadialGradient(pos.x, pos.y, radius * 0.8, pos.x, pos.y, radius * pulse + 14)
          rageGrad.addColorStop(0, 'rgba(255, 80, 50, 0.6)')
          rageGrad.addColorStop(0.6, 'rgba(255, 50, 30, 0.3)')
          rageGrad.addColorStop(1, 'rgba(200, 0, 0, 0)')
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius * pulse + 14, 0, Math.PI * 2)
          ctx.fillStyle = rageGrad
          ctx.fill()
        }

        // ⭐ 路径巡航：淡紫色虚线轨迹环
        if (data.cruise && data.cruise.remaining > 0) {
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 3, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(155, 89, 182, 0.6)'
          ctx.lineWidth = 1.5
          ctx.setLineDash([3, 4])
          ctx.stroke()
          ctx.setLineDash([])
        }

        // ⭐ 能量溢出加速：青色拖尾光晕
        if (data.speedOverflowEnd && Date.now() < data.speedOverflowEnd) {
          const tailGrad = ctx.createRadialGradient(pos.x, pos.y, radius, pos.x, pos.y, radius + 10)
          tailGrad.addColorStop(0, 'rgba(0, 212, 170, 0.35)')
          tailGrad.addColorStop(1, 'rgba(0, 212, 170, 0)')
          ctx.beginPath()
          ctx.arc(pos.x, pos.y, radius + 10, 0, Math.PI * 2)
          ctx.fillStyle = tailGrad
          ctx.fill()
        }

        // 召唤物类型标记
        if (data.isClone && data.summonType) {
          if (data.summonType === 'turret') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, radius * 0.5, 0, Math.PI * 2)
            ctx.stroke()
            ctx.beginPath()
            ctx.moveTo(pos.x - radius * 0.3, pos.y)
            ctx.lineTo(pos.x + radius * 0.3, pos.y)
            ctx.moveTo(pos.x, pos.y - radius * 0.3)
            ctx.lineTo(pos.x, pos.y + radius * 0.3)
            ctx.stroke()
          } else if (data.summonType === 'warrior') {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
            ctx.beginPath()
            ctx.moveTo(pos.x, pos.y - radius * 0.5)
            ctx.lineTo(pos.x + radius * 0.4, pos.y + radius * 0.3)
            ctx.lineTo(pos.x - radius * 0.4, pos.y + radius * 0.3)
            ctx.closePath()
            ctx.fill()
          } else if (data.summonType === 'follower') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'
            ctx.lineWidth = 2
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, radius * 0.4, 0, Math.PI * 2)
            ctx.stroke()
          } else if (data.summonType === 'chaser') {
            ctx.fillStyle = 'rgba(255, 100, 100, 0.9)'
            ctx.beginPath()
            ctx.moveTo(pos.x + radius * 0.5, pos.y)
            ctx.lineTo(pos.x - radius * 0.3, pos.y - radius * 0.35)
            ctx.lineTo(pos.x - radius * 0.3, pos.y + radius * 0.35)
            ctx.closePath()
            ctx.fill()
          } else if (data.summonType === 'trap') {
            ctx.fillStyle = 'rgba(255, 80, 80, 0.9)'
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, radius * 0.6, 0, Math.PI * 2)
            ctx.fill()
            ctx.strokeStyle = 'rgba(255, 200, 50, 0.95)'
            ctx.lineWidth = 2
            ctx.setLineDash([3, 2])
            ctx.beginPath()
            ctx.arc(pos.x, pos.y, data.summonTriggerRange || 50, 0, Math.PI * 2)
            ctx.stroke()
            ctx.setLineDash([])
          } else if (data.summonType === 'growing') {
            ctx.fillStyle = 'rgba(100, 255, 150, 0.9)'
            ctx.beginPath()
            ctx.moveTo(pos.x, pos.y - radius * 0.5)
            ctx.lineTo(pos.x + radius * 0.35, pos.y + radius * 0.4)
            ctx.lineTo(pos.x - radius * 0.35, pos.y + radius * 0.4)
            ctx.closePath()
            ctx.fill()
          }
        }
        
        // 4. 内圈科技环
        ctx.beginPath()
        ctx.arc(pos.x, pos.y, radius * 0.85, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
        ctx.lineWidth = 1
        ctx.stroke()
        
        // 5. 顶部高光点
        ctx.beginPath()
        ctx.arc(pos.x - radius * 0.35, pos.y - radius * 0.4, radius * 0.15, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
        ctx.fill()
        
        // 6. 中心血量数字
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.font = 'bold 18px "Courier New"'
        ctx.fillStyle = '#FFFFFF'
        ctx.shadowColor = 'rgba(0,0,0,0.95)'
        ctx.shadowBlur = 6
        ctx.fillText(Math.floor(data.hp), pos.x, pos.y)
        ctx.shadowColor = 'transparent'
      ctx.shadowBlur = 0
        
        // 7. 头顶血条 + 护盾条 + 能量条
        const barWidth = radius * 2.4
        const barHeight = 5
        const bx = pos.x - barWidth / 2
        const by = pos.y - radius - 16

        // ⭐ 护盾条：在血条上方叠加，浅蓝色，表示护盾值（相对于maxHp的比例）
        if (data.shield > 0) {
          const shieldBarHeight = 3
          const sby = by - shieldBarHeight - 1
          const shieldRatio = Math.min(1, data.shield / data.maxHp)
          const shieldWidth = barWidth * shieldRatio
          ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
          ctx.fillRect(bx, sby, barWidth, shieldBarHeight)
          ctx.fillStyle = 'rgba(135, 206, 250, 0.9)' // 浅蓝
          ctx.fillRect(bx, sby, shieldWidth, shieldBarHeight)
          ctx.strokeStyle = 'rgba(135, 206, 250, 0.5)'
          ctx.lineWidth = 0.5
          ctx.strokeRect(bx, sby, barWidth, shieldBarHeight)
        }

        // 血条背景
        ctx.fillStyle = 'rgba(0, 0, 0, 0.85)'
        ctx.fillRect(bx - 1, by - 1, barWidth + 2, barHeight + 2)
        ctx.fillStyle = 'rgba(20, 30, 40, 0.95)'
        ctx.fillRect(bx, by, barWidth, barHeight)

        const ratio = Math.max(0, data.hp / data.maxHp)
        let barColor
        if (ratio > 0.6) barColor = '#00ffaa'
        else if (ratio > 0.3) barColor = '#f7dc6f'
        else barColor = '#ff7675'

        const fillWidth = (barWidth - 2) * ratio
        ctx.fillStyle = barColor
        ctx.fillRect(bx + 1, by + 1, fillWidth, barHeight - 2)

        ctx.strokeStyle = 'rgba(0, 212, 170, 0.6)'
        ctx.lineWidth = 0.5
        ctx.strokeRect(bx, by, barWidth, barHeight)

        // ⭐ 能量条：所有单位都在血条下方显示
        const energyBarHeight = 3
        const eby = by + barHeight + 2
        const energyRatio = Math.max(0, Math.min(1, (data.energy || 0) / (data.maxEnergy || 100)))
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
        ctx.fillRect(bx, eby, barWidth, energyBarHeight)
        // 能量条颜色：玩家/友方青色，敌方橙色
        const energyColor = (data.isPlayer || data.isClone) ? '#00d4aa' : '#e67e22'
        ctx.fillStyle = energyColor
        ctx.fillRect(bx, eby, barWidth * energyRatio, energyBarHeight)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)'
        ctx.lineWidth = 0.5
        ctx.strokeRect(bx, eby, barWidth, energyBarHeight)

        // 状态图标绘制（能量条下方，更大更清晰的带色方块+缩写）
        const buffs = []
        const debuffs = []
        if (data.shield > 0) buffs.push({ label: '盾', color: '#3498db', value: Math.round(data.shield) })
        if (data.invincible > 0) buffs.push({ label: '无', color: '#f1c40f' })
        if (data.berserk && data.berserk.remaining > 0) buffs.push({ label: '狂', color: '#e74c3c' })
        if (data.defense && data.defense.remaining > 0) buffs.push({ label: '甲', color: '#2980b9' })
        if (data.regen && data.regen.remaining > 0) buffs.push({ label: '愈', color: '#27ae60' })
        if (data.critRate && data.critRate.remaining > 0) buffs.push({ label: '暴', color: '#c0392b' })
        if (data.cdr && data.cdr.remaining > 0) buffs.push({ label: '速', color: '#1abc9c' })
        if (data.nextCrit) buffs.push({ label: '必', color: '#e74c3c' })
        if (data.reflect && data.reflect.remaining > 0) buffs.push({ label: '反', color: '#e67e22' })
        if (data.stun > 0) debuffs.push({ label: '晕', color: '#9b59b6' })
        if (data.poison && data.poison.remaining > 0) debuffs.push({ label: '毒', color: '#2ecc71' })
        if (data.freeze && data.freeze.remaining > 0) debuffs.push({ label: '冻', color: '#5dade2' })
        if (data.mark && data.mark.remaining > 0) debuffs.push({ label: '记', color: '#e74c3c' })
        if (data.fear > 0) debuffs.push({ label: '惧', color: '#8e44ad' })
        const allStatuses = [...buffs, ...debuffs]
        if (allStatuses.length > 0) {
          const iconW = 16
          const iconH = 10
          const iconGap = 2
          const totalWidth = allStatuses.length * iconW + (allStatuses.length - 1) * iconGap
          let iconX = pos.x - totalWidth / 2
          const iconY = eby + energyBarHeight + 3
          for (const s of allStatuses) {
            // 背景
            ctx.fillStyle = 'rgba(0, 0, 0, 0.8)'
            ctx.fillRect(iconX, iconY, iconW, iconH)
            // 左侧色块
            ctx.fillStyle = s.color
            ctx.fillRect(iconX, iconY, 3, iconH)
            // 文字
            ctx.fillStyle = '#fff'
            ctx.font = 'bold 9px "Courier New"'
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText(s.label, iconX + iconW / 2 + 1, iconY + iconH / 2 + 0.5)
            iconX += iconW + iconGap
          }
          ctx.textBaseline = 'alphabetic'
        }

        // 7.5 玩家成长等级 + 资源显示
        if (data.isPlayer) {
          if (data.growthLevel > 0) {
            const levelY = by - 6
            ctx.font = 'bold 9px "Courier New"'
            ctx.textAlign = 'center'
            ctx.fillStyle = '#16a085'
            ctx.fillText('Lv.' + data.growthLevel, pos.x, levelY)
          }

          if (data.resources) {
            const resKeys = Object.keys(data.resources)
            if (resKeys.length > 0) {
              ctx.font = '8px "Courier New"'
              ctx.textAlign = 'left'
              ctx.fillStyle = '#f1c40f'
              let resY = pos.y + radius + 28
              for (const key of resKeys.slice(0, 3)) {
                ctx.fillText(key + ':' + data.resources[key], pos.x - barWidth / 2, resY)
                resY += 10
              }
            }
          }
        }
        
        // 8. 名字标签
        let label = data.isPlayer ? 'P-01' : ''
        if (data.isClone) label = 'C-01'
        else if (!data.isPlayer) label = 'E-' + String(b.enemyIndex || 0).padStart(2, '0')
        
        // 敌人名字标签后追加星级
        let starLabel = ''
        if (data.isEnemy && data.enemyStarDifficulty) {
          starLabel = ' ' + data.enemyStarDifficulty
        }
        
        ctx.font = 'bold 10px "Courier New"'
        ctx.textAlign = 'center'
        const labelY = pos.y + radius + 16
        const fullLabel = label + starLabel
        const labelW = ctx.measureText(fullLabel).width + 8
        
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
        ctx.fillRect(pos.x - labelW / 2, labelY - 8, labelW, 12)
        ctx.strokeStyle = data.isPlayer ? '#00d4aa' : (data.isClone ? '#9b59b6' : '#3498db')
        ctx.lineWidth = 0.5
        ctx.strokeRect(pos.x - labelW / 2, labelY - 8, labelW, 12)
        
        // 先画名字部分
        ctx.fillStyle = data.isPlayer ? '#00d4aa' : (data.isClone ? '#c39bd3' : '#5dade2')
        ctx.fillText(label, pos.x - ctx.measureText(starLabel).width / 2, labelY + 1)
        // 再画星级部分（金色）
        if (starLabel) {
          ctx.fillStyle = '#F1C40F'
          ctx.fillText(starLabel, pos.x + ctx.measureText(label).width / 2, labelY + 1)
        }

        // ⭐ 决斗模式：在球上方显示选手名字
        if (this.duelMode && (data.playerId === 1 || data.playerId === 2) && data.duelName) {
          ctx.font = 'bold 10px "Courier New"'
          ctx.textAlign = 'center'
          const nameY = pos.y - radius - 26
          ctx.fillStyle = data.playerId === 1 ? '#FF6B6B' : '#3498DB'
          ctx.fillText(data.duelName, pos.x, nameY)
        }

        // 重置透明度
        ctx.globalAlpha = 1
      }
      
      ctx.restore()
    },

    handleCollision(event) {
      try {
        const pairs = event.pairs
        if (!pairs || !Array.isArray(pairs)) return

        for (let i = 0; i < pairs.length; i++) {
          try {
            const pair = pairs[i]
            if (!pair || !pair.bodyA || !pair.bodyB) continue

            const bodyA = pair.bodyA
            const bodyB = pair.bodyB

            if (!bodyA.gameData || !bodyB.gameData) continue

            const dataA = bodyA.gameData
            const dataB = bodyB.gameData

            if (dataA.isDead || dataB.isDead) continue

            // 过滤无效碰撞组合
            const isAPlayer = dataA.isPlayer
            const isBPlayer = dataB.isPlayer
            const isABullet = dataA.isBullet
            const isBBullet = dataB.isBullet
            const isAClone = dataA.isClone
            const isBClone = dataB.isClone
            const isAEnemy = !isAPlayer && !isABullet && !isAClone
            const isBEnemy = !isBPlayer && !isBBullet && !isBClone

            // 计算双方阵营：player1 / player2 / enemy
            const getFaction = (d) => {
              if (d.isPlayer) return 'player' + (d.playerId || 1)
              if (d.owner && d.owner.startsWith('player')) return d.owner
              if (d.isClone) return 'player1'
              return 'enemy'
            }
            const factionA = getFaction(dataA)
            const factionB = getFaction(dataB)
            // 同阵营不互相伤害
            if (factionA === factionB) continue
            // 子弹之间不互相伤害（跨阵营也不伤害，避免子弹互消）
            if (isABullet && isBBullet) continue

            const relVx = bodyA.velocity.x - bodyB.velocity.x
            const relVy = bodyA.velocity.y - bodyB.velocity.y
            const relSpeed = Math.sqrt(relVx * relVx + relVy * relVy)

            const pairId = bodyA.id < bodyB.id ? bodyA.id + '_' + bodyB.id : bodyB.id + '_' + bodyA.id
            const now = Date.now()
            // ⭐ 决斗模式碰撞冷却 120ms（与普通模式接近，增加交战频率）
            const collisionCooldown = this.duelMode ? 120 : 80
            if (this._lastCollisionTime[pairId]) {
              const elapsed = now - this._lastCollisionTime[pairId]
              if (elapsed < collisionCooldown) continue
            }
            this._lastCollisionTime[pairId] = now

            // ⭐ 决斗模式 speedFactor 上限与普通模式一致
            const speedFactorMax = this.duelMode ? 1.0 : 1.2
            const speedFactor = Math.min(speedFactorMax, Math.max(0.25, relSpeed / 6))

            // ⭐ 冲撞时伤害加成（普通模式敌人 + 决斗模式双方）
            const getDashBonus = (d) => {
              if (d.dashTimeLeft > 0) return 1.4
              return 1
            }
            const dashBonusA = getDashBonus(dataA)
            const dashBonusB = getDashBonus(dataB)

            // ⭐ 决斗模式伤害 ×0.8（略低于普通模式，但保持激烈交战）
            const duelDamageScale = this.duelMode ? 0.8 : 1
            const baseDamageA = (dataA.attack || 0) * duelDamageScale * dashBonusA
            const baseDamageB = (dataB.attack || 0) * duelDamageScale * dashBonusB
            const damageA = Math.max(1, Math.round(baseDamageA * speedFactor))
            const damageB = Math.max(1, Math.round(baseDamageB * speedFactor))

            const dealtA = this.applyDamage(bodyA, damageB, false, bodyB)
            const dealtB = this.applyDamage(bodyB, damageA, false, bodyA)

            // ⭐ 被动能量获取：玩家参与战斗时积累能量（造成伤害/受到伤害）
            if (dataA.isPlayer && dealtB > 0) {
              this.addPassiveEnergy(Math.max(1, Math.round(dealtB * 0.15)), '造成伤害')
            }
            if (dataB.isPlayer && dealtA > 0) {
              this.addPassiveEnergy(Math.max(1, Math.round(dealtA * 0.15)), '造成伤害')
            }
            if (dataA.isPlayer && dealtA > 0) {
              this.addPassiveEnergy(Math.max(1, Math.round(dealtA * 0.1)), '受到伤害')
            }
            if (dataB.isPlayer && dealtB > 0) {
              this.addPassiveEnergy(Math.max(1, Math.round(dealtB * 0.1)), '受到伤害')
            }

            // ⭐ 子弹穿透逻辑：有穿透次数的子弹不立即死亡，可穿过多个目标
            if (isABullet && dealtB > 0 && dataA.bulletPierce > 0) {
              const targetId = bodyB.id
              if (!dataA.bulletHitTargets.includes(targetId)) {
                dataA.bulletHitTargets.push(targetId)
                dataA.bulletPierce--
              }
              if (dataA.bulletPierce >= 0) {
                dataA.hp = Math.max(1, dataA.hp) // 穿透期间保持存活
              }
            }
            if (isBBullet && dealtA > 0 && dataB.bulletPierce > 0) {
              const targetId = bodyA.id
              if (!dataB.bulletHitTargets.includes(targetId)) {
                dataB.bulletHitTargets.push(targetId)
                dataB.bulletPierce--
              }
              if (dataB.bulletPierce >= 0) {
                dataB.hp = Math.max(1, dataB.hp)
              }
            }

            const nameA = dataA.isPlayer ? '[PLYR]' : (dataA.isBullet ? '[BULLET]' : (dataA.isClone ? '[CLN]分身' : '[FOE]敌人'))
            const nameB = dataB.isPlayer ? '[PLYR]' : (dataB.isBullet ? '[BULLET]' : (dataB.isClone ? '[CLN]分身' : '[FOE]敌人'))
            const pct = Math.round(speedFactor * 100)
            this.addLog('[HIT] ' + nameA + ' ↔ ' + nameB + ' | ' + nameA + ':-' + damageB + ' ' + nameB + ':-' + damageA + ' [' + pct + '%]')

            // ⭐ 碰撞粒子效果
            const cx = (bodyA.position.x + bodyB.position.x) / 2
            const cy = (bodyA.position.y + bodyB.position.y) / 2
            const isCrit = dataA.lastHitWasCrit || dataB.lastHitWasCrit
            if (isCrit) {
              // 暴击：金色大粒子
              this.spawnParticles(cx, cy, { count: 20, color: '#ffd700', speed: 4, life: 0.6, size: 4 })
              this.playSound('crit')
            } else if (relSpeed > 4) {
              // 高速碰撞：白色火花
              this.spawnParticles(cx, cy, { count: 12, color: '#fff', speed: 3, life: 0.4, size: 3 })
              this.playSound('hit')
            } else {
              // 普通碰撞：少量粒子
              this.spawnParticles(cx, cy, { count: 6, color: '#aaa', speed: 1.5, life: 0.3, size: 2 })
            }
            // 冲撞粒子（普通模式敌人 + 决斗模式双方）
            if (dataA.dashTimeLeft > 0) {
              this.spawnParticles(bodyA.position.x, bodyA.position.y, { count: 10, color: '#e74c3c', speed: 2.5, life: 0.4, size: 3 })
            }
            if (dataB.dashTimeLeft > 0) {
              this.spawnParticles(bodyB.position.x, bodyB.position.y, { count: 10, color: '#e74c3c', speed: 2.5, life: 0.4, size: 3 })
            }

            const dx = bodyB.position.x - bodyA.position.x
            const dy = bodyB.position.y - bodyA.position.y
            const dist = Math.sqrt(dx*dx + dy*dy)
            if (dist > 1) {
              // ⭐ 碰撞击退，确保双方弹开
              const pushForce = this.duelMode ? 8 : 8
              const normDx = dx / dist
              const normDy = dy / dist
              Matter.Body.setVelocity(bodyA, {
                x: bodyA.velocity.x - normDx * pushForce,
                y: bodyA.velocity.y - normDy * pushForce
              })
              Matter.Body.setVelocity(bodyB, {
                x: bodyB.velocity.x + normDx * pushForce,
                y: bodyB.velocity.y + normDy * pushForce
              })
            }

            if (dataA.isPlayer || dataB.isPlayer) {
              this.triggerOnCollision(bodyA, bodyB)
            }

            this.checkDeath(bodyA)
            this.checkDeath(bodyB)
          } catch (e) {
            console.error('碰撞处理错误:', e)
          }
        }
      } catch (e) {
        console.error('handleCollision 错误:', e)
      }
    },

    damageEnemy(enemy, damage) {
      if (!enemy || !enemy.gameData || enemy.gameData.isDead) return
      enemy.gameData.hp -= damage
      if (enemy.gameData.hp < 0) enemy.gameData.hp = 0
      this.addLog('[DMG] 对敌人造成 ' + damage + ' 点伤害')
      this.checkDeath(enemy)
    },

    // ⭐ 触发碰撞积木
    triggerOnCollision(bodyA, bodyB) {
      const player = bodyA.gameData.isPlayer ? bodyA : bodyB
      const target = bodyA.gameData.isPlayer ? bodyB : bodyA
      
      for (const action of this.onCollisionActions) {
        const context = {
          target: target,
          player: player,
          attacker: player,
          victim: target
        }
        if (action.actions && action.actions.length > 0) {
          // 检查是否有概率块嵌套
          this.executeActions(action.actions, context)
        }
      }
    },

    checkDeath(body) {
      const data = body.gameData
      if (data && data.hp <= 0 && !data.isDead) {
        // ⭐ 决斗模式：双方有 DUEL_DEATH_COUNTDOWN 秒濒死动画，期间无敌、缩小，可能被对方先死而反败为胜
        if (this.duelMode && (data.playerId === 1 || data.playerId === 2)) {
          if (!data.duelDying) {
            // 首次进入濒死
            data.duelDying = DUEL_DEATH_COUNTDOWN
            data.invincible = 1  // 濒死期间无敌，避免持续掉血
            const dname = data.duelName || (data.playerId === 1 ? '红方' : '蓝方')
            this.addLog('[DUEL] ' + dname + ' 濒死！' + DUEL_DEATH_COUNTDOWN + '秒内若对手先倒下则平局')
            // ⭐ 触发濒死震屏
            this.duelShake = Math.max(this.duelShake, DUEL_SHAKE_ON_DYING)
          }
          // 濒死期间不判定死亡，由 _updateDuelSuspense 倒计时结束后置 isDead
          return
        }
        data.isDead = true
        data.hp = 0

        const name = data.isPlayer ? '玩家' : (data.isBullet ? '子弹' : (data.isClone ? '分身' : '敌人'))
        this.addLog('[DIE] ' + name + ' 被击败！')

        // ⭐ 如果是敌人被击杀，触发"当击杀敌人时"，并累加击杀数
        if (!data.isPlayer && !data.isBullet && !data.isClone) {
          this.killCount++
          // ⭐ 击杀敌人获得额外能量
          this.addPassiveEnergy(KILL_ENERGY_GAIN, '击杀敌人')
          this.triggerOnKill(body)
        }

        // ⭐ 如果玩家受到伤害，触发"当受到伤害时"
        if (data.isPlayer) {
          this.triggerOnDamageTaken(body)
        }
      }
    },

    // ⭐ 触发击杀积木
    triggerOnKill(target) {
      for (const action of this.onKillActions) {
        const context = {
          target: target,
          player: this.playerBall,
          attacker: this.playerBall,
          victim: target
        }
        if (action.actions && action.actions.length > 0) {
          this.executeActions(action.actions, context)
        }
      }
    },

    // ⭐ 触发受伤积木
    triggerOnDamageTaken(target) {
      for (const action of this.onDamageTakenActions) {
        const context = {
          target: target,
          player: target,
          attacker: null,
          victim: target
        }
        if (action.actions && action.actions.length > 0) {
          this.executeActions(action.actions, context)
        }
      }
    },

    checkHpThreshold() {
      if (!this.playerBall || this.playerBall.gameData.isDead) return
      
      if (this.hpThresholdCooldown > 0) {
        this.hpThresholdCooldown--
        return
      }
      
      const ratio = this.playerBall.gameData.hp / this.playerBall.gameData.maxHp * 100
      
      for (const action of this.whenHpBelowActions) {
        const percent = action.percent || 30
        if (ratio < percent && !this.hpThresholdTriggered) {
          this.hpThresholdTriggered = true
          const context = {
            target: this.playerBall,
            player: this.playerBall,
            victim: this.playerBall
          }
          if (action.actions && action.actions.length > 0) {
            this.executeActions(action.actions, context)
          }
          this.hpThresholdCooldown = 180
        } else if (ratio >= percent) {
          this.hpThresholdTriggered = false
        }
      }
    },

    checkNearbyEnemy() {
      if (!this.playerBall || this.playerBall.gameData.isDead) return
      
      if (this.nearbyEnemyCooldown > 0) {
        this.nearbyEnemyCooldown--
        return
      }
      
      const pos = this.playerBall.position
      
      for (const action of this.nearbyEnemyActions) {
        const range = action.range || 100
        let hasNearby = false
        let nearest = null
        let nearestDist = range
        
        for (const b of this.balls) {
          if (b === this.playerBall) continue
          if (b.gameData.isDead) continue
          if (b.gameData.isPlayer) continue
          if (b.gameData.isBullet) continue
          const dx = b.position.x - pos.x
          const dy = b.position.y - pos.y
          const dist = Math.sqrt(dx*dx + dy*dy)
          if (dist < range && dist < nearestDist) {
            nearestDist = dist
            nearest = b
            hasNearby = true
          }
        }
        
        if (hasNearby && nearest && !this.nearbyEnemyTriggered) {
          this.nearbyEnemyTriggered = true
          const context = {
            target: nearest,
            player: this.playerBall,
            attacker: this.playerBall,
            victim: nearest
          }
          if (action.actions && action.actions.length > 0) {
            this.executeActions(action.actions, context)
          }
          this.nearbyEnemyCooldown = TARGET_FPS * 2
        } else if (!hasNearby) {
          this.nearbyEnemyTriggered = false
        }
      }
    },

    removeEnemy(body) {
      const index = this.balls.indexOf(body)
      if (index > -1) this.balls.splice(index, 1)
      // 清理该敌人遗留的定时器
      if (body && body.gameData && body.gameData._enemyTimers) {
        for (const t of body.gameData._enemyTimers) {
          clearTimeout(t)
        }
        body.gameData._enemyTimers = []
      }
      if (this.engine && this.engine.world) {
        try {
          Matter.World.remove(this.engine.world, body)
        } catch (e) {
          // 已经被移除，忽略
        }
      }
    },

    cleanDeadEnemies() {
      const toRemove = []
      for (let i = 0; i < this.balls.length; i++) {
        const ball = this.balls[i]
        if (ball && ball.gameData && !ball.gameData.isPlayer && ball.gameData.isDead) {
          const data = ball.gameData
          if (data.isBullet) {
            // 子弹消失小闪光 + 粒子
            this.summonDeathEffects.push({
              x: ball.position.x,
              y: ball.position.y,
              radius: 0,
              maxRadius: 20,
              alpha: 0.6,
              color: '#f1c40f'
            })
            this.spawnParticles(ball.position.x, ball.position.y, { count: 6, color: '#f1c40f', speed: 2, life: 0.3, size: 2 })
          } else if (data.isClone) {
            // 召唤物死亡爆炸 + 粒子
            this.summonDeathEffects.push({
              x: ball.position.x,
              y: ball.position.y,
              radius: 0,
              maxRadius: 40,
              alpha: 1,
              color: data.summonType === 'trap' ? '#e67e22' : '#9b59b6'
            })
            this.spawnParticles(ball.position.x, ball.position.y, { count: 12, color: data.summonType === 'trap' ? '#e67e22' : '#9b59b6', speed: 3, life: 0.5, size: 3 })
          } else {
            // ⭐ 敌人击杀爆炸特效（更大更炫）+ 大量粒子 + 音效
            this.killExplosions.push({
              x: ball.position.x,
              y: ball.position.y,
              radius: 0,
              maxRadius: 60 + Math.random() * 20,
              alpha: 1,
              color: '#ff6b35'
            })
            this.spawnParticles(ball.position.x, ball.position.y, { count: 30, color: '#ff6b35', speed: 5, life: 0.7, size: 4 })
            this.spawnParticles(ball.position.x, ball.position.y, { count: 15, color: '#ffd700', speed: 3, life: 0.5, size: 3 })
            // 屏幕震动+闪光+音效
            this.duelShake = Math.max(this.duelShake, 4)
            this.screenFlash = Math.max(this.screenFlash, 0.25)
            this.playSound('kill')
          }
          toRemove.push(ball)
        }
      }
      for (let j = 0; j < toRemove.length; j++) {
        this.removeEnemy(toRemove[j])
      }
    },

    updateAI() {
      // ===== 统一 AI 入口：普通模式与角斗场模式使用相同的追击/冲撞/血量分段战术 =====
      if (this.duelMode && this.playerBall && this.player2Ball) {
        // 角斗场：双方玩家互相攻击，使用与普通模式完全相同的 AI 逻辑
        this._applyAIMovement(this.playerBall, this.player2Ball, 1, true)
        this._applyAIMovement(this.player2Ball, this.playerBall, 1, true)
        return
      }

      // 普通模式：所有敌人攻击玩家
      const player = this.playerBall
      if (!player || player.gameData.isDead) return

      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i]
        if (!b.gameData.isPlayer && !b.gameData.isDead && !b.gameData.isBullet && !b.gameData.isClone) {
          const speedMult = b.gameData.enemySpeedMult || 1
          this._applyAIMovement(b, player, speedMult, false)
        }
      }
    },

    // 统一 AI 核心：主动追击 + 冲撞 + 血量分段战术
    // self: 执行 AI 的球体, target: 目标球体, speedMult: 速度倍率, isDuel: 是否决斗模式
    _applyAIMovement(self, target, speedMult, isDuel) {
      if (!self || !target) return
      if (self.gameData.isDead) return
      if (self.gameData.stun > 0 || self.gameData.fear > 0) return

      // 决斗模式专属：跳过濒死中的球
      if (isDuel) {
        if (self.gameData.duelDying > 0) return
        if (target.gameData.isDead) return
        if (target.gameData.duelDying > 0) return
        // 决斗热身期：原地轻微漂浮
        if (this.duelWarmup > 0) {
          const t = (self.gameData.aiTimer = (self.gameData.aiTimer || 0) + 1)
          const sway = Math.sin(t * 0.04) * 0.6
          const sway2 = Math.cos(t * 0.05) * 0.6
          Matter.Body.setVelocity(self, { x: sway, y: sway2 })
          return
        }
      } else {
        if (target.gameData.isDead) return
        // 普通模式：速度增益 buff
        let buffFactor = 1
        if (self.gameData.enemySpeedBuffEnd && Date.now() < self.gameData.enemySpeedBuffEnd) {
          buffFactor = self.gameData.enemySpeedBuffFactor || 1
        } else if (self.gameData.enemySpeedBuffEnd) {
          self.gameData.enemySpeedBuffEnd = 0
        }
        speedMult *= buffFactor
      }

      const dx = target.position.x - self.position.x
      const dy = target.position.y - self.position.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < 5) return

      const normDx = dx / dist
      const normDy = dy / dist
      const baseSpeed = ENEMY_BASE_SPEED * speedMult

      // 初始化冲撞冷却
      if (self.gameData.dashCooldown === undefined) {
        self.gameData.dashCooldown = ENEMY_DASH_COOLDOWN * Math.random()
        self.gameData.dashTimeLeft = 0
        self.gameData.dashVx = 0
        self.gameData.dashVy = 0
      }
      if (self.gameData.dashCooldown > 0) self.gameData.dashCooldown -= DT
      if (self.gameData.dashTimeLeft > 0) self.gameData.dashTimeLeft -= DT

      // 边界检测：靠近墙壁时先脱离角落
      const container = this.$refs.container
      const w = container ? container.clientWidth : 500
      const h = container ? container.clientHeight : 400
      const px = self.position.x
      const py = self.position.y
      let nearWall = false
      let toCenterX = 0, toCenterY = 0
      if (px < DUEL_BOUNDARY_MARGIN) { toCenterX = 1; nearWall = true }
      else if (px > w - DUEL_BOUNDARY_MARGIN) { toCenterX = -1; nearWall = true }
      if (py < DUEL_BOUNDARY_MARGIN) { toCenterY = 1; nearWall = true }
      else if (py > h - DUEL_BOUNDARY_MARGIN) { toCenterY = -1; nearWall = true }

      const hpRatio = self.gameData.maxHp > 0 ? self.gameData.hp / self.gameData.maxHp : 1
      let vx, vy

      // ⭐ 冲撞中：保持冲撞方向和速度
      if (self.gameData.dashTimeLeft > 0) {
        vx = self.gameData.dashVx
        vy = self.gameData.dashVy
      } else if (nearWall) {
        // 被逼到角落时，朝场地中心偏移，同时向对手方向移动
        const len = Math.sqrt(toCenterX * toCenterX + toCenterY * toCenterY) || 1
        vx = (toCenterX / len) * 2.6 + normDx * 0.8
        vy = (toCenterY / len) * 2.6 + normDy * 0.8
      } else if (hpRatio < 0.25) {
        // ⭐ 残血狂暴模式：速度大幅提升，拼死冲锋
        const rageSpeed = baseSpeed * 1.5
        vx = normDx * rageSpeed
        vy = normDy * rageSpeed
        const wobble = Math.sin((self.gameData.aiTimer || 0) * 0.15) * 0.3
        vx += wobble * normDy * rageSpeed
        vy -= wobble * normDx * rageSpeed
        self.gameData.aiTimer = (self.gameData.aiTimer || 0) + 1
        self.gameData.aiMode = 'rage'
        // 残血时冲撞更频繁
        if (self.gameData.dashCooldown <= 0 && dist > 30 && dist < 200) {
          self.gameData.dashTimeLeft = ENEMY_DASH_DURATION
          self.gameData.dashCooldown = ENEMY_DASH_COOLDOWN * 0.5
          const dashSpeed = baseSpeed * ENEMY_DASH_SPEED
          self.gameData.dashVx = normDx * dashSpeed
          self.gameData.dashVy = normDy * dashSpeed
          if (!isDuel) {
            self.gameData.enemyAttackBuff = 1.5
            self.gameData.enemyAttackBuffEnd = Date.now() + ENEMY_DASH_DURATION * 1000 + 500
          }
          this.playSound('dash')
        }
      } else if (hpRatio < 0.5) {
        // ⭐ 中血量：谨慎绕圈 + 偶尔突进
        const perpX = -normDy
        const perpY = normDx
        const dir = (Math.floor((self.gameData.aiTimer || 0) / 60) % 2 === 0) ? 1 : -1
        const circleSpeed = baseSpeed * 1.2
        vx = perpX * circleSpeed * dir + normDx * 0.2
        vy = perpY * circleSpeed * dir + normDy * 0.2
        self.gameData.aiTimer = (self.gameData.aiTimer || 0) + 1
        self.gameData.aiMode = 'cautious'
        const dashChance = isDuel ? 0.03 : 0.015
        if (self.gameData.dashCooldown <= 0 && dist < 150 && dist > 40 && Math.random() < dashChance) {
          self.gameData.dashTimeLeft = ENEMY_DASH_DURATION
          self.gameData.dashCooldown = ENEMY_DASH_COOLDOWN
          const dashSpeed = baseSpeed * ENEMY_DASH_SPEED
          self.gameData.dashVx = normDx * dashSpeed
          self.gameData.dashVy = normDy * dashSpeed
          this.playSound('dash')
        }
      } else {
        // ⭐ 高血量：激进追击 + 近身绕圈
        if (dist < ENEMY_CLOSE_COMBAT_RANGE) {
          const perpX = -normDy
          const perpY = normDx
          const dir = (Math.floor((self.gameData.aiTimer || 0) / 60) % 2 === 0) ? 1 : -1
          vx = perpX * baseSpeed * 1.3 + normDx * 0.5
          vy = perpY * baseSpeed * 1.3 + normDy * 0.5
          vx *= dir
          vy *= dir
        } else {
          const speed = Math.min(5 * speedMult, baseSpeed + 40 / (dist + 15))
          const wobble = Math.sin((self.gameData.aiTimer || 0) * 0.05) * 0.3
          vx = normDx * speed + wobble * normDy
          vy = normDy * speed - wobble * normDx
        }
        self.gameData.aiTimer = (self.gameData.aiTimer || 0) + 1
        self.gameData.aiMode = 'aggressive'
        // 远距离时冲撞接敌
        if (self.gameData.dashCooldown <= 0 && dist > 120 && dist < 250) {
          self.gameData.dashTimeLeft = ENEMY_DASH_DURATION
          self.gameData.dashCooldown = ENEMY_DASH_COOLDOWN
          const dashSpeed = baseSpeed * ENEMY_DASH_SPEED
          self.gameData.dashVx = normDx * dashSpeed
          self.gameData.dashVy = normDy * dashSpeed
          this.playSound('dash')
        }
      }

      Matter.Body.setVelocity(self, { x: vx, y: vy })
    },

    ensureMinSpeed() {
      const minSpeed = 1.2
      const allBalls = [this.playerBall, ...this.balls].filter(b => b && !b.gameData.isDead && !b.gameData.isBullet)
      allBalls.forEach(ball => {
        const vx = ball.velocity.x
        const vy = ball.velocity.y
        const speed = Math.sqrt(vx * vx + vy * vy)
        if (speed < minSpeed && speed > 0.001) {
          const scale = minSpeed / speed
          Matter.Body.setVelocity(ball, {
            x: vx * scale,
            y: vy * scale
          })
        } else if (speed === 0 || speed < 0.001) {
          const angle = Math.random() * Math.PI * 2
          Matter.Body.setVelocity(ball, {
            x: Math.cos(angle) * minSpeed,
            y: Math.sin(angle) * minSpeed
          })
        }
      })
    },

    // ⭐ 每帧处理持续状态效果：中毒掉血、冰冻减速
    updateStatusEffects() {
      const dt = DT
      const bodies = [this.playerBall, ...this.balls]
      for (const body of bodies) {
        if (!body || !body.gameData || body.gameData.isDead) continue
        const data = body.gameData

        // 控制状态优先级：眩晕 > 恐惧 > 冻结，同时存在时只生效最高优先级的
        let highestControl = null
        for (let ci = 0; ci < CONTROL_PRIORITY.length; ci++) {
          const cname = CONTROL_PRIORITY[ci]
          if (cname === 'stun' && data.stun > 0) { highestControl = 'stun'; break }
          if (cname === 'fear' && data.fear > 0) { highestControl = 'fear'; break }
          if (cname === 'freeze' && data.freeze && data.freeze.remaining > 0) { highestControl = 'freeze'; break }
        }
        // 如果存在控制状态，低优先级的控制状态暂停计时（被覆盖）
        if (highestControl === 'stun') {
          // 恐惧和冻结暂停
          if (data.fear > 0) data.fear += dt // 补偿被跳过的帧
          if (data.freeze && data.freeze.remaining > 0) data.freeze.remaining += dt
        } else if (highestControl === 'fear') {
          if (data.freeze && data.freeze.remaining > 0) data.freeze.remaining += dt
        }

        // 中毒：每秒扣血
        if (data.poison && data.poison.remaining > 0) {
          data.poison.tickAcc += dt
          if (data.poison.tickAcc >= 1) {
            data.poison.tickAcc -= 1
            data.hp -= data.poison.dps
            if (data.hp < 0) data.hp = 0
            this.checkDeath(body)
          }
          data.poison.remaining -= dt
          if (data.poison.remaining <= 0) data.poison = null
        }

        // 冰冻：持续减速
        if (data.freeze && data.freeze.remaining > 0) {
          const damp = 1 - data.freeze.factor * 0.06
          const vel = body.velocity
          Matter.Body.setVelocity(body, { x: vel.x * damp, y: vel.y * damp })
          data.freeze.remaining -= dt
          if (data.freeze.remaining <= 0) data.freeze = null
        }

        // 反伤：倒计时
        if (data.reflect && data.reflect.remaining > 0) {
          data.reflect.remaining -= dt
          if (data.reflect.remaining <= 0) data.reflect = null
        }

        // 标记：倒计时
        if (data.mark && data.mark.remaining > 0) {
          data.mark.remaining -= dt
          if (data.mark.remaining <= 0) data.mark = null
        }

        // 无敌：倒计时
        if (data.invincible > 0) {
          data.invincible -= dt
          if (data.invincible <= 0) data.invincible = 0
        }

        // 防御强化：倒计时
        if (data.defense && data.defense.remaining > 0) {
          data.defense.remaining -= dt
          if (data.defense.remaining <= 0) data.defense = null
        }

        // 持续治疗：每秒回血
        if (data.regen && data.regen.remaining > 0) {
          data.regen.tickAcc += dt
          if (data.regen.tickAcc >= 1) {
            data.regen.tickAcc -= 1
            data.hp = Math.min(data.hp + data.regen.amount, data.maxHp)
          }
          data.regen.remaining -= dt
          if (data.regen.remaining <= 0) data.regen = null
        }

        // 暴击率：倒计时
        if (data.critRate && data.critRate.remaining > 0) {
          data.critRate.remaining -= dt
          if (data.critRate.remaining <= 0) data.critRate = null
        }

        // 冷却缩减：倒计时
        if (data.cdr && data.cdr.remaining > 0) {
          data.cdr.remaining -= dt
          if (data.cdr.remaining <= 0) data.cdr = null
        }

        // 眩晕：停止移动
        if (data.stun > 0) {
          Matter.Body.setVelocity(body, { x: 0, y: 0 })
          Matter.Body.setAngularVelocity(body, 0)
          data.stun -= dt
          if (data.stun <= 0) data.stun = 0
        }

        // 恐惧：逃跑（反向移动）
        if (data.fear > 0) {
          if (this.playerBall && !data.isPlayer && !data.isBullet) {
            const dx = body.position.x - this.playerBall.position.x
            const dy = body.position.y - this.playerBall.position.y
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist > 0.01) {
              const fearSpeed = 2.5
              Matter.Body.setVelocity(body, {
                x: (dx / dist) * fearSpeed,
                y: (dy / dist) * fearSpeed
              })
            }
          }
          data.fear -= dt
          if (data.fear <= 0) data.fear = 0
        }

        // 狂暴：倒计时 + 速度加成
        if (data.berserk && data.berserk.remaining > 0) {
          if (data.berserk.spdFactor > 0) {
            const vel = body.velocity
            const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y)
            if (speed > 0.1) {
              const boost = 1 + data.berserk.spdFactor * 0.02
              Matter.Body.setVelocity(body, {
                x: vel.x * boost,
                y: vel.y * boost
              })
            }
          }
          data.berserk.remaining -= dt
          if (data.berserk.remaining <= 0) {
            if (data.baseAttack > 0) {
              data.attack = data.baseAttack
            }
            data.berserk = null
          }
        }

        // 路径巡航：沿路径移动
        if (data.cruise && data.cruise.remaining > 0) {
          const elapsed = (Date.now() - data.cruise.startTime) / 1000
          const t = elapsed * data.cruise.speed
          let dx = 0, dy = 0
          const amp = data.cruise.amplitude

          if (data.cruise.pattern === 'circle') {
            dx = Math.cos(t) * amp
            dy = Math.sin(t) * amp
          } else if (data.cruise.pattern === 'figure8') {
            dx = Math.sin(t) * amp
            dy = Math.sin(t * 2) * amp * 0.5
          } else if (data.cruise.pattern === 'zigzag') {
            const phase = (t % 4) / 4
            if (phase < 0.25) {
              dx = phase * 4 * amp
              dy = 0
            } else if (phase < 0.5) {
              dx = amp
              dy = (phase - 0.25) * 4 * amp
            } else if (phase < 0.75) {
              dx = amp - (phase - 0.5) * 4 * amp
              dy = amp
            } else {
              dx = 0
              dy = amp - (phase - 0.75) * 4 * amp
            }
            dx -= amp * 0.5
            dy -= amp * 0.5
          }

          Matter.Body.setPosition(body, {
            x: data.cruise.baseX + dx,
            y: data.cruise.baseY + dy
          })
          Matter.Body.setVelocity(body, { x: 0, y: 0 })

          data.cruise.remaining -= dt
          if (data.cruise.remaining <= 0) data.cruise = null
        }

        // 召唤物：炮塔 - 固定攻击范围内敌人
        if (data.summonType === 'turret' && data.summonRange > 0) {
          Matter.Body.setVelocity(body, { x: 0, y: 0 })
          data.summonAttackCooldown -= dt
          if (data.summonAttackCooldown <= 0) {
            let nearest = null
            let minDist = data.summonRange * data.summonRange
            const bx = body.position.x
            const by = body.position.y
            for (const b of this.balls) {
              const d = b.gameData
              if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
              const dx = b.position.x - bx
              const dy = b.position.y - by
              const dist = dx * dx + dy * dy
              if (dist < minDist) { minDist = dist; nearest = b }
            }
            if (nearest) {
              this.applyDamage(nearest, data.attack, false, body)
              this.checkDeath(nearest)
              data.summonAttackCooldown = 1.2
            }
          }
        }

        // 召唤物：独立战士 - 主动追击敌人
        if (data.summonType === 'warrior') {
          let nearest = null
          let minDist = Infinity
          const bx = body.position.x
          const by = body.position.y
          for (const b of this.balls) {
            const d = b.gameData
            if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
            const dx = b.position.x - bx
            const dy = b.position.y - by
            const dist = dx * dx + dy * dy
            if (dist < minDist) { minDist = dist; nearest = b }
          }
          if (nearest) {
            const dx = nearest.position.x - bx
            const dy = nearest.position.y - by
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist > 1) {
              const spd = data.summonSpeed || 2
              Matter.Body.setVelocity(body, {
                x: (dx / dist) * spd,
                y: (dy / dist) * spd
              })
            }
          }
        }

        // 召唤物：护卫分身 - 跟随玩家
        if (data.summonType === 'follower' && this.playerBall && !this.playerBall.gameData.isDead) {
          const px = this.playerBall.position.x
          const py = this.playerBall.position.y
          const dx = px - body.position.x
          const dy = py - body.position.y
          const dist = Math.sqrt(dx * dx + dy * dy)
          const targetDist = data.summonFollowDist || 40
          if (dist > targetDist + 5) {
            const spd = FOLLOWER_CHASE_SPEED
            Matter.Body.setVelocity(body, {
              x: (dx / dist) * spd,
              y: (dy / dist) * spd
            })
          } else if (dist < targetDist - 5) {
            const spd = FOLLOWER_RETREAT_SPEED
            Matter.Body.setVelocity(body, {
              x: -(dx / dist) * spd,
              y: -(dy / dist) * spd
            })
          } else {
            const vel = body.velocity
            Matter.Body.setVelocity(body, {
              x: vel.x * 0.9,
              y: vel.y * 0.9
            })
          }
        }

        // 召唤物：追击者 - 高速追击最近敌人，碰撞后自毁
        if (data.summonType === 'chaser') {
          let nearest = null
          let minDist = Infinity
          const bx = body.position.x
          const by = body.position.y
          for (const b of this.balls) {
            const d = b.gameData
            if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
            const dx = b.position.x - bx
            const dy = b.position.y - by
            const dist = dx * dx + dy * dy
            if (dist < minDist) { minDist = dist; nearest = b }
          }
          if (nearest) {
            const dx = nearest.position.x - bx
            const dy = nearest.position.y - by
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist > 1) {
              const spd = data.summonSpeed || 4
              Matter.Body.setVelocity(body, {
                x: (dx / dist) * spd,
                y: (dy / dist) * spd
              })
            }
          }
        }

        // 召唤物：陷阱 - 敌人进入触发范围则爆炸
        if (data.summonType === 'trap') {
          const triggerR2 = (data.summonTriggerRange || 50) * (data.summonTriggerRange || 50)
          const bx = body.position.x
          const by = body.position.y
          for (const b of this.balls) {
            const d = b.gameData
            if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
            const dx = b.position.x - bx
            const dy = b.position.y - by
            const dist2 = dx * dx + dy * dy
            if (dist2 < triggerR2) {
              const expR = data.summonExplosionRange || 70
              const expDmg = data.summonExplosionDamage || 25
              const expR2 = expR * expR
              for (const eb of this.balls) {
                const ed = eb.gameData
                if (ed.isDead || ed.isBullet || ed.isClone || ed.isPlayer) continue
                const edx = eb.position.x - bx
                const edy = eb.position.y - by
                const edist2 = edx * edx + edy * edy
                if (edist2 < expR2) {
                  this.applyDamage(eb, expDmg, false, body)
                  this.checkDeath(eb)
                }
              }
              this.effectAreas.push({
                type: 'explosion',
                x: bx,
                y: by,
                radius: expR,
                remaining: 0.3,
                tickAcc: 0
              })
              data.isDead = true
              this.addLog('[TRP] 陷阱爆炸！')
              break
            }
          }
        }

        // 召唤物：成长体 - 每2秒成长，攻击和血量增加
        if (data.summonType === 'growing') {
          data.summonGrowthAcc += dt
          if (data.summonGrowthAcc >= 2) {
            data.summonGrowthAcc -= 2
            const grow = data.summonGrowth || 2
            data.attack += grow
            data.maxHp += grow * 3
            data.hp += grow * 3
            if (body.circleRadius) {
              body.circleRadius = Math.min(GROWING_BODY_MAX_RADIUS, body.circleRadius + 1)
            }
          }
          let nearest = null
          let minDist = Infinity
          const bx = body.position.x
          const by = body.position.y
          for (const b of this.balls) {
            const d = b.gameData
            if (d.isDead || d.isBullet || d.isClone || d.isPlayer) continue
            const dx = b.position.x - bx
            const dy = b.position.y - by
            const dist = dx * dx + dy * dy
            if (dist < minDist) { minDist = dist; nearest = b }
          }
          if (nearest) {
            const dx = nearest.position.x - bx
            const dy = nearest.position.y - by
            const dist = Math.sqrt(dx * dx + dy * dy)
            if (dist > 1) {
              const spd = 1.5 + (data.summonGrowth || 2) * 0.1
              Matter.Body.setVelocity(body, {
                x: (dx / dist) * spd,
                y: (dy / dist) * spd
              })
            }
          }
        }

        // 能量衰减：离开战斗 ENERGY_DECAY_DELAY 秒后开始衰减
        if (data.energy > 0 && data.maxEnergy > 0) {
          const lastCombat = data.lastHitTime || 0
          const timeSinceCombat = Date.now() - lastCombat
          if (timeSinceCombat > ENERGY_DECAY_DELAY * 1000) {
            data.energy = Math.max(0, data.energy - ENERGY_DECAY_RATE * dt)
          }
        }
        // 能量溢出奖励：超过100%时获得短暂加速
        if (data.energy > data.maxEnergy) {
          const overflow = data.energy - data.maxEnergy
          data.energy = data.maxEnergy
          // 每溢出10点能量 = 1秒加速
          const boostDuration = Math.min(5, overflow / 10)
          data.speedOverflowEnd = Date.now() + boostDuration * 1000
        }
      }

      // 能量满触发
      if (this.playerBall && !this.playerBall.gameData.isDead && this.onEnergyFullActions.length > 0) {
        const data = this.playerBall.gameData
        if ((data.energy || 0) >= (data.maxEnergy || 100) && !data._energyFullTriggered) {
          data._energyFullTriggered = true
          for (const action of this.onEnergyFullActions) {
            if (action.actions && action.actions.length > 0) {
              this.executeActions(action.actions, { player: this.playerBall })
            }
          }
          this.addLog('[ENG] 能量满！触发能量满事件')
        }
        if ((data.energy || 0) < (data.maxEnergy || 100)) {
          data._energyFullTriggered = false
        }
      }

      // ⭐ 区域效果物体（痕迹/旋风）
      for (let i = this.effectAreas.length - 1; i >= 0; i--) {
        const area = this.effectAreas[i]
        area.remaining -= dt
        if (area.remaining <= 0) {
          this.effectAreas.splice(i, 1)
          continue
        }
        // 旋风跟随玩家
        if (area.followPlayer && this.playerBall && !this.playerBall.gameData.isDead) {
          area.x = this.playerBall.position.x
          area.y = this.playerBall.position.y
        }
        // 旋转动画
        if (area.rotation !== undefined) {
          area.rotation += dt * 3
        }
        // 每秒伤害检测
        area.tickAcc += dt
        if (area.tickAcc >= 1) {
          area.tickAcc -= 1
          const r2 = area.radius * area.radius
          for (const b of this.balls) {
            const d = b.gameData
            if (d.isDead || d.isBullet || d.isPlayer) continue
            const dx = b.position.x - area.x
            const dy = b.position.y - area.y
            if (dx * dx + dy * dy <= r2) {
              this.applyDamage(b, area.dps)
              this.checkDeath(b)
            }
          }
        }
      }

      // ⭐ 锁链效果
      for (let i = this.chains.length - 1; i >= 0; i--) {
        const chain = this.chains[i]
        if (!chain.target || chain.target.gameData.isDead || !this.playerBall || this.playerBall.gameData.isDead) {
          this.chains.splice(i, 1)
          continue
        }
        chain.remaining -= dt
        if (chain.remaining <= 0) {
          this.chains.splice(i, 1)
          continue
        }
        // 每秒伤害
        chain.tickAcc += dt
        if (chain.tickAcc >= 1) {
          chain.tickAcc -= 1
          this.applyDamage(chain.target, chain.dps)
          this.checkDeath(chain.target)
        }
        // 限制最远距离：超过则拉回
        const dx = chain.target.position.x - this.playerBall.position.x
        const dy = chain.target.position.y - this.playerBall.position.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist > chain.maxDist && dist > 0.01) {
          const excess = dist - chain.maxDist
          const nx = dx / dist
          const ny = dy / dist
          Matter.Body.setPosition(chain.target, {
            x: chain.target.position.x - nx * excess,
            y: chain.target.position.y - ny * excess
          })
        }
      }
    },

    // ⭐ 追踪弹道更新：追踪子弹自动调整方向飞向最近敌人
    updateHomingBullets() {
      for (const b of this.balls) {
        const data = b.gameData
        if (!data || data.isDead || !data.isBullet || data.bulletTrajectory !== 'homing') continue

        let nearest = null
        let minDist = Infinity
        const bx = b.position.x
        const by = b.position.y
        const bulletFaction = data.owner || ''

        for (const target of this.balls) {
          const td = target.gameData
          if (!td || td.isDead || td.isBullet || td.isClone) continue
          // 同阵营不追踪
          const targetFaction = td.isPlayer ? (td.playerId === 2 ? 'player2' : 'player1') : 'enemy'
          if (bulletFaction.startsWith('player') && targetFaction.startsWith('player')) continue
          if (bulletFaction === 'enemy' && targetFaction === 'enemy') continue
          const dx = target.position.x - bx
          const dy = target.position.y - by
          const dist = dx * dx + dy * dy
          if (dist < minDist) { minDist = dist; nearest = target }
        }

        if (nearest) {
          const dx = nearest.position.x - bx
          const dy = nearest.position.y - by
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist > 1) {
            const speed = Math.sqrt(b.velocity.x ** 2 + b.velocity.y ** 2) || 5
            const turnRate = 0.08 // 转向速率
            let nx = dx / dist
            let ny = dy / dist
            // 平滑转向
            const vx = b.velocity.x
            const vy = b.velocity.y
            const curSpeed = Math.sqrt(vx * vx + vy * vy) || 1
            const curNx = vx / curSpeed
            const curNy = vy / curSpeed
            const newNx = curNx + (nx - curNx) * turnRate
            const newNy = curNy + (ny - curNy) * turnRate
            const len = Math.sqrt(newNx * newNx + newNy * newNy) || 1
            Matter.Body.setVelocity(b, {
              x: (newNx / len) * speed,
              y: (newNy / len) * speed
            })
          }
        }
      }
    },

    // ⭐ 粒子拖尾：冲撞中的敌人和高速子弹
    _emitTrailParticles() {
      if (this.particles.length > 200) return
      for (const ball of this.balls) {
        if (!ball || !ball.gameData || ball.gameData.isDead) continue
        const data = ball.gameData
        // 冲撞拖尾
        if (data.dashTimeLeft > 0 && Math.random() < 0.6) {
          this.spawnParticles(ball.position.x, ball.position.y, {
            count: 2, color: '#e74c3c', speed: 0.8, life: 0.25, size: 2
          })
        }
        // 子弹拖尾
        if (data.isBullet && ball.velocity) {
          const speed = Math.sqrt(ball.velocity.x ** 2 + ball.velocity.y ** 2)
          if (speed > 3 && Math.random() < 0.5) {
            this.spawnParticles(ball.position.x, ball.position.y, {
              count: 1, color: data.owner === 'player' ? '#f1c40f' : '#ff4444',
              speed: 0.5, life: 0.2, size: 1.5
            })
          }
        }
      }
    },

    gameLoop() {
      this.updateAI()
      this.cleanDeadEnemies()

      // ⭐ 最小速度保底 - 防止小球被困静止
      this.ensureMinSpeed()

      // ⭐ 冲撞/子弹粒子拖尾
      this._emitTrailParticles()

      // ⭐ 处理持续状态效果（中毒/冰冻）
      this.updateStatusEffects()

      // ⭐ 追踪弹道更新：追踪子弹自动调整方向飞向最近敌人
      this.updateHomingBullets()

      // ⭐ 检查条件触发
      this.checkHpThreshold()
      this.checkNearbyEnemy()

      // ⭐ 斗蛐蛐模式：检查胜负
      this._checkDuelResult()
      // ⭐ 决斗悬念系统：濒死/慢动作/绝地反击/震屏
      this._updateDuelSuspense()
      // ⭐ 毒圈机制：缩小 + 圈外伤害
      this._updatePoisonRing()
      // ⭐ 回血点：碰撞回血 + 存活时间
      this._updatePickups()

      // ⭐ 手动渲染：清屏 + 障碍物 + 小球，彻底避免 Matter.Render 贴图残留
      this.renderFrame()

      // FPS 统计
      this._fpsCounter++
      const now = performance.now()
      if (this._lastFpsTime === 0) this._lastFpsTime = now
      if (now - this._lastFpsTime >= 1000) {
        this.fps = this._fpsCounter
        this._fpsCounter = 0
        this._lastFpsTime = now
      }

      requestAnimationFrame(this.gameLoop)
    },

    renderFrame() {
      const ctx = this.canvasCtx
      if (!ctx) return
      const canvas = this.$refs.canvas
      if (!canvas) return
      const cfg = this.arenaConfig
      const w = canvas.width
      const h = canvas.height
      const dt = 1 / 60

      // 清屏（不使用透明清屏，避免叠加残留）
      ctx.fillStyle = cfg.bgColor || '#0f1a24'
      ctx.fillRect(0, 0, w, h)

      // ⭐ 决斗震屏：对场景内容应用随机偏移
      let shakeX = 0, shakeY = 0
      if (this.duelShake > 0) {
        shakeX = (Math.random() - 0.5) * this.duelShake
        shakeY = (Math.random() - 0.5) * this.duelShake
      }
      ctx.save()
      if (shakeX !== 0 || shakeY !== 0) {
        ctx.translate(shakeX, shakeY)
      }

      // 绘制障碍物
      this.drawObstacles(ctx)

      // 绘制区域效果（痕迹/旋风）
      this.drawEffectAreas(ctx)

      // 绘制锁链
      this.drawChains(ctx)

      // 绘制小球、子弹、分身
      this.drawHealthBars(ctx)

      // 绘制毒圈
      if (this.poisonRing) {
        this._drawPoisonRing(ctx, w, h)
      }

      // 绘制回血点
      if (this.duelPickups && this.duelPickups.length) {
        this._drawPickups(ctx)
      }

      ctx.restore()

      // 召唤物死亡爆炸特效
      for (let i = this.summonDeathEffects.length - 1; i >= 0; i--) {
        const eff = this.summonDeathEffects[i]
        eff.radius += 2
        eff.alpha -= 0.04
        if (eff.alpha <= 0 || eff.radius >= eff.maxRadius) {
          this.summonDeathEffects.splice(i, 1)
          continue
        }
        ctx.beginPath()
        ctx.arc(eff.x, eff.y, eff.radius, 0, Math.PI * 2)
        ctx.strokeStyle = eff.color
        ctx.globalAlpha = eff.alpha
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.globalAlpha = 1
      }

      // ⭐ 击杀爆炸特效（更大，双层，带粒子感）
      for (let i = this.killExplosions.length - 1; i >= 0; i--) {
        const eff = this.killExplosions[i]
        eff.radius += 3
        eff.alpha -= 0.03
        if (eff.alpha <= 0 || eff.radius >= eff.maxRadius) {
          this.killExplosions.splice(i, 1)
          continue
        }
        // 外圈
        ctx.beginPath()
        ctx.arc(eff.x, eff.y, eff.radius, 0, Math.PI * 2)
        ctx.strokeStyle = eff.color
        ctx.globalAlpha = eff.alpha
        ctx.lineWidth = 3
        ctx.stroke()
        // 内圈
        ctx.beginPath()
        ctx.arc(eff.x, eff.y, eff.radius * 0.6, 0, Math.PI * 2)
        ctx.strokeStyle = '#fff'
        ctx.globalAlpha = eff.alpha * 0.6
        ctx.lineWidth = 2
        ctx.stroke()
        // 填充光晕
        const grad = ctx.createRadialGradient(eff.x, eff.y, 0, eff.x, eff.y, eff.radius)
        grad.addColorStop(0, `rgba(255, 200, 80, ${eff.alpha * 0.5})`)
        grad.addColorStop(1, 'rgba(255, 100, 50, 0)')
        ctx.beginPath()
        ctx.arc(eff.x, eff.y, eff.radius, 0, Math.PI * 2)
        ctx.fillStyle = grad
        ctx.globalAlpha = eff.alpha
        ctx.fill()
        ctx.globalAlpha = 1
      }

      // ⭐ 伤害/治疗飘字
      for (let i = this.damageTexts.length - 1; i >= 0; i--) {
        const t = this.damageTexts[i]
        t.y += t.vy
        t.life -= 1 / 60
        t.alpha = Math.max(0, t.life / 0.9)
        if (t.life <= 0) {
          this.damageTexts.splice(i, 1)
          continue
        }
        ctx.globalAlpha = t.alpha
        if (t.isHeal) {
          // 治疗：绿色带+号
          ctx.fillStyle = '#2ecc71'
          ctx.font = 'bold 14px "Courier New"'
          ctx.textAlign = 'center'
          ctx.strokeStyle = '#000'
          ctx.lineWidth = 3
          ctx.strokeText('+' + t.value, t.x, t.y)
          ctx.fillText('+' + t.value, t.x, t.y)
        } else if (t.isCrit) {
          // 暴击：大号红色加粗
          ctx.fillStyle = '#ffeb3b'
          ctx.font = 'bold 18px "Courier New"'
          ctx.textAlign = 'center'
          ctx.strokeStyle = '#c0392b'
          ctx.lineWidth = 4
          ctx.strokeText(t.value + '!', t.x, t.y)
          ctx.fillText(t.value + '!', t.x, t.y)
        } else {
          // 普通伤害：白色
          ctx.fillStyle = '#fff'
          ctx.font = 'bold 12px "Courier New"'
          ctx.textAlign = 'center'
          ctx.strokeStyle = '#000'
          ctx.lineWidth = 3
          ctx.strokeText(t.value, t.x, t.y)
          ctx.fillText(t.value, t.x, t.y)
        }
        ctx.globalAlpha = 1
      }

      // ⭐ 粒子系统：更新并渲染
      this.updateParticles(dt)
      this.drawParticles(ctx)

      // ⭐ 决战时刻：屏幕边缘红色脉冲（不受震屏影响）
      if (this.duelClutch) {
        this._drawClutchOverlay(ctx, w, h)
      }

      // ⭐ 屏幕闪光（暴击/击杀时）
      if (this.screenFlash > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${this.screenFlash})`
        ctx.fillRect(0, 0, w, h)
        this.screenFlash = Math.max(0, this.screenFlash - 0.05)
      }

      // 绘制斗蛐蛐模式 HUD
      if (this.duelMode) {
        this.drawDuelHUD(ctx)
      }
    },

    // ⭐ 决战时刻边缘红色脉冲
    _drawClutchOverlay(ctx, w, h) {
      const pulse = 0.3 + 0.25 * Math.sin(performance.now() * 0.008)
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7)
      grad.addColorStop(0, 'rgba(231, 76, 60, 0)')
      grad.addColorStop(1, 'rgba(231, 76, 60, ' + pulse.toFixed(3) + ')')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)

      // 顶部提示文字
      ctx.fillStyle = 'rgba(231, 76, 60, ' + (0.6 + 0.3 * Math.sin(performance.now() * 0.01)).toFixed(3) + ')'
      ctx.font = 'bold 14px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('⚠ 决战时刻 ⚠', w / 2, h - 16)
    },

    // 绘制毒圈
    _drawPoisonRing(ctx, w, h) {
      const ring = this.poisonRing
      const cx = ring.centerX
      const cy = ring.centerY
      const r = ring.radius

      // 圈外区域：紫色半透明覆盖
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, w, h)
      ctx.arc(cx, cy, r, 0, Math.PI * 2, true)
      ctx.fillStyle = 'rgba(155, 30, 200, 0.18)'
      ctx.fill('evenodd')

      // 圈边界：紫色发光线
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.strokeStyle = 'rgba(200, 80, 255, 0.8)'
      ctx.lineWidth = 2
      ctx.shadowColor = 'rgba(180, 60, 240, 0.8)'
      ctx.shadowBlur = 10
      ctx.stroke()
      ctx.restore()
    },

    // 绘制回血点
    _drawPickups(ctx) {
      if (!this.duelPickups || !this.duelPickups.length) return
      for (const p of this.duelPickups) {
        const fadeIn = Math.min(1, p.age * 3)
        const fadeOut = Math.min(1, (p.life - p.age) * 3)
        const alpha = Math.min(fadeIn, fadeOut)
        const pulse = 1 + Math.sin(p.age * 6) * 0.15

        ctx.save()
        ctx.globalAlpha = alpha

        // 外圈光晕
        const grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 2.5)
        grd.addColorStop(0, 'rgba(46, 213, 115, 0.6)')
        grd.addColorStop(1, 'rgba(46, 213, 115, 0)')
        ctx.fillStyle = grd
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius * 2.5, 0, Math.PI * 2)
        ctx.fill()

        // 中心圆
        ctx.fillStyle = '#2ED573'
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius * pulse, 0, Math.PI * 2)
        ctx.fill()

        // 十字标记
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.moveTo(p.x - 6, p.y)
        ctx.lineTo(p.x + 6, p.y)
        ctx.moveTo(p.x, p.y - 6)
        ctx.lineTo(p.x, p.y + 6)
        ctx.stroke()

        ctx.restore()
      }
    },

    drawEffectAreas(ctx) {
      if (!this.effectAreas || this.effectAreas.length === 0) return
      for (const area of this.effectAreas) {
        const alpha = Math.min(1, area.remaining * 0.4)
        if (area.type === 'trail') {
          // 痕迹：渐变地面圆环
          const grad = ctx.createRadialGradient(area.x, area.y, 0, area.x, area.y, area.radius)
          grad.addColorStop(0, 'rgba(155, 89, 182, ' + (alpha * 0.4) + ')')
          grad.addColorStop(0.7, 'rgba(142, 68, 173, ' + (alpha * 0.25) + ')')
          grad.addColorStop(1, 'rgba(125, 60, 152, 0)')
          ctx.beginPath()
          ctx.arc(area.x, area.y, area.radius, 0, Math.PI * 2)
          ctx.fillStyle = grad
          ctx.fill()
          ctx.beginPath()
          ctx.arc(area.x, area.y, area.radius, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(187, 143, 206, ' + alpha + ')'
          ctx.lineWidth = 1.5
          ctx.setLineDash([4, 4])
          ctx.stroke()
          ctx.setLineDash([])
        } else if (area.type === 'tornado') {
          // 旋风：多层旋转螺旋
          ctx.save()
          ctx.translate(area.x, area.y)
          ctx.rotate(area.rotation || 0)
          for (let i = 0; i < 3; i++) {
            const r = area.radius * (0.4 + i * 0.3)
            ctx.beginPath()
            ctx.arc(0, 0, r, 0, Math.PI * 1.6)
            ctx.strokeStyle = 'rgba(41, 128, 185, ' + (alpha * (0.8 - i * 0.2)) + ')'
            ctx.lineWidth = 3 - i
            ctx.stroke()
          }
          ctx.restore()
          // 外圈
          ctx.beginPath()
          ctx.arc(area.x, area.y, area.radius, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(93, 173, 226, ' + alpha + ')'
          ctx.lineWidth = 2
          ctx.stroke()
        } else if (area.type === 'explosion') {
          // 爆炸：橙色冲击波
          const progress = 1 - area.remaining / 0.3
          const expR = area.radius * (0.3 + progress * 0.7)
          const expGrad = ctx.createRadialGradient(area.x, area.y, 0, area.x, area.y, expR)
          expGrad.addColorStop(0, 'rgba(255, 200, 50, ' + (0.9 * (1 - progress)) + ')')
          expGrad.addColorStop(0.4, 'rgba(255, 120, 20, ' + (0.7 * (1 - progress)) + ')')
          expGrad.addColorStop(1, 'rgba(255, 50, 0, 0)')
          ctx.beginPath()
          ctx.arc(area.x, area.y, expR, 0, Math.PI * 2)
          ctx.fillStyle = expGrad
          ctx.fill()
          // 冲击波环
          ctx.beginPath()
          ctx.arc(area.x, area.y, expR, 0, Math.PI * 2)
          ctx.strokeStyle = 'rgba(255, 180, 30, ' + (0.8 * (1 - progress)) + ')'
          ctx.lineWidth = 4
          ctx.stroke()
        }
      }
    },

    drawChains(ctx) {
      if (!this.chains || this.chains.length === 0) return
      if (!this.playerBall) return
      const px = this.playerBall.position.x
      const py = this.playerBall.position.y
      for (const chain of this.chains) {
        if (!chain.target || chain.target.gameData.isDead) continue
        const tx = chain.target.position.x
        const ty = chain.target.position.y
        // 锁链：多个环
        const dx = tx - px
        const dy = ty - py
        const dist = Math.sqrt(dx * dx + dy * dy)
        const linkCount = Math.max(6, Math.floor(dist / 18))
        ctx.strokeStyle = 'rgba(189, 195, 199, 0.85)'
        ctx.lineWidth = 2
        for (let i = 0; i < linkCount; i++) {
          const t = i / linkCount
          const cx = px + dx * t
          const cy = py + dy * t
          const lr = 6 + (i % 2) * 2
          ctx.beginPath()
          ctx.arc(cx, cy, lr, 0, Math.PI * 2)
          ctx.stroke()
        }
        // 两端固定点
        ctx.beginPath()
        ctx.arc(px, py, 5, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(236, 240, 241, 0.9)'
        ctx.fill()
        ctx.beginPath()
        ctx.arc(tx, ty, 5, 0, Math.PI * 2)
        ctx.fill()
      }
    },

    drawObstacles(ctx) {
      if (!this.engine || !this.engine.world) return
      const bodies = this.engine.world.bodies
      if (!bodies) return
      ctx.save()
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i]
        if (!b.gameData || !b.gameData.isObstacle) continue
        const fill = (b.render && b.render.fillStyle) || '#4a6a7a'
        ctx.fillStyle = fill
        ctx.strokeStyle = '#5a7a8a'
        ctx.lineWidth = 1
        const verts = b.vertices
        if (verts && verts.length > 0) {
          ctx.beginPath()
          ctx.moveTo(verts[0].x, verts[0].y)
          for (let j = 1; j < verts.length; j++) {
            ctx.lineTo(verts[j].x, verts[j].y)
          }
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
        }
      }
      ctx.restore()
    },

    drawDuelHUD(ctx) {
      const w = ctx.canvas.width
      const p1 = this.playerBall
      const p2 = this.player2Ball
      const p1Name = this.duelP1Name || '红方'
      const p2Name = this.duelP2Name || '蓝方'
      
      // 顶部状态栏背景
      const barH = 48
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
      ctx.fillRect(0, 0, w, barH)
      
      // 分隔线
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, barH)
      ctx.lineTo(w, barH)
      ctx.stroke()
      
      // 左侧：P1 信息
      const p1Hp = p1 && !p1.gameData.isDead ? p1.gameData.hp : 0
      const p1MaxHp = p1 ? (p1.gameData.maxHp || p1.gameData.hp || 100) : 100
      const p1HpRatio = Math.max(0, p1Hp / p1MaxHp)
      
      ctx.fillStyle = '#E74C3C'
      ctx.font = 'bold 12px monospace'
      ctx.textAlign = 'left'
      ctx.fillText(p1Name, 16, 18)
      
      // P1 血条背景
      const barY = 26
      const barW = (w - 80) / 2 - 20
      const barHeight = 12
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.fillRect(16, barY, barW, barHeight)
      
      // P1 血条
      const p1Grad = ctx.createLinearGradient(16, barY, 16 + barW, barY)
      p1Grad.addColorStop(0, '#FF6B6B')
      p1Grad.addColorStop(1, '#C0392B')
      ctx.fillStyle = p1Grad
      ctx.fillRect(16, barY, barW * p1HpRatio, barHeight)
      
      // P1 血量文字
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'right'
      ctx.fillText(Math.ceil(p1Hp) + '/' + p1MaxHp, 16 + barW - 4, barY + 9)
      
      // 右侧：P2 信息
      const p2Hp = p2 && !p2.gameData.isDead ? p2.gameData.hp : 0
      const p2MaxHp = p2 ? (p2.gameData.maxHp || p2.gameData.hp || 100) : 100
      const p2HpRatio = Math.max(0, p2Hp / p2MaxHp)
      
      ctx.fillStyle = '#3498DB'
      ctx.font = 'bold 12px monospace'
      ctx.textAlign = 'right'
      ctx.fillText(p2Name, w - 16, 18)
      
      // P2 血条背景
      const p2BarX = w - 16 - barW
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)'
      ctx.fillRect(p2BarX, barY, barW, barHeight)
      
      // P2 血条
      const p2Grad = ctx.createLinearGradient(p2BarX, barY, p2BarX + barW, barY)
      p2Grad.addColorStop(0, '#21618C')
      p2Grad.addColorStop(1, '#3498DB')
      ctx.fillStyle = p2Grad
      ctx.fillRect(p2BarX + barW * (1 - p2HpRatio), barY, barW * p2HpRatio, barHeight)
      
      // P2 血量文字
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 10px monospace'
      ctx.textAlign = 'left'
      ctx.fillText(Math.ceil(p2Hp) + '/' + p2MaxHp, p2BarX + 4, barY + 9)
      
      // 中间 VS
      ctx.fillStyle = '#F1C40F'
      ctx.font = 'bold 14px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('VS', w / 2, 22)
      
      // 战斗结果
      if (this.duelResult) {
        const resultY = barH + 10
        const resultH = 40
        ctx.fillStyle = 'rgba(0, 0, 0, 0.7)'
        ctx.fillRect(w / 2 - 120, resultY, 240, resultH)
        ctx.strokeStyle = this.duelResult.winner === 'draw' ? '#F1C40F' : 
          (this.duelResult.winner === 'p1' ? '#E74C3C' : '#3498DB')
        ctx.lineWidth = 2
        ctx.strokeRect(w / 2 - 120, resultY, 240, resultH)
        
        const winnerText = this.duelResult.winner === 'draw' ? '平局！' :
          ((this.duelResult.winner === 'p1' ? p1Name : p2Name) + ' 获胜！')
        ctx.fillStyle = this.duelResult.winner === 'draw' ? '#F1C40F' :
          (this.duelResult.winner === 'p1' ? '#E74C3C' : '#3498DB')
        ctx.font = 'bold 16px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(winnerText, w / 2, resultY + 26)
      }
    },

    startIntervalActions() {
      this.stopIntervalActions()
      
      if (!this.playerBall || this.playerBall.gameData.isDead) return
      if (!this.everySecondsActions || this.everySecondsActions.length === 0) return
      
      for (const actionConfig of this.everySecondsActions) {
        const baseInterval = (actionConfig.interval || 2) * 1000
        const actions = actionConfig.actions || []
        
        if (actions.length === 0) continue

        const self = this
        const scheduleNext = () => {
          if (!self.playerBall || self.playerBall.gameData.isDead) return
          const cdr = (self.playerBall.gameData.cdr && self.playerBall.gameData.cdr.remaining > 0)
            ? self.playerBall.gameData.cdr.factor : 0
          const actualInterval = Math.max(100, baseInterval * (1 - cdr))
          const timer = setTimeout(() => {
            if (!self.playerBall || self.playerBall.gameData.isDead) return
            self.executeActions(actions, { player: self.playerBall })
            self._removeInterval(timer)
            scheduleNext()
          }, actualInterval)
          self.intervalTimers.push(timer)
        }
        
        scheduleNext()
        this.addLog('[TMR] 定时动作已启动，每 ' + (actionConfig.interval || 2) + ' 秒执行')
      }
    },

    _removeInterval(timer) {
      const idx = this.intervalTimers.indexOf(timer)
      if (idx >= 0) this.intervalTimers.splice(idx, 1)
    },

    stopIntervalActions() {
      for (const timer of this.intervalTimers) {
        clearTimeout(timer)
      }
      this.intervalTimers = []
    },

    _removeTimeout(timer) {
      const idx = this._timeoutTimers.indexOf(timer)
      if (idx > -1) this._timeoutTimers.splice(idx, 1)
    },

    stopAllTimeouts() {
      for (const timer of this._timeoutTimers) {
        clearTimeout(timer)
      }
      this._timeoutTimers = []
    },

    shootBullet(speedX, speedY, attack, hp, fromBall, pierce, trajectory) {
      const shooter = fromBall || this._currentCaster || this.playerBall
      if (!shooter || shooter.gameData.isDead) return

      const container = this.$refs.container
      const w = container.clientWidth || 500
      const h = container.clientHeight || 400
      const pos = shooter.position

      // 子弹颜色：P1黄色 P2红色 敌方红色
      const owner = this._currentOwner || 'player'
      const isPlayerBullet = owner.startsWith('player')
      const bulletColor = owner === 'player2' ? '#4A90D9' : (owner === 'player1' ? '#F1C40F' : '#FF4444')

      const spawnX = Math.min(Math.max(pos.x, 30), w - 30)
      const spawnY = Math.min(Math.max(pos.y, 30), h - 30)

      const bullet = this.createBall(spawnX, spawnY, BULLET_RADIUS, bulletColor, false, {
        hp: hp || 30,
        attack: attack || 5,
        isBullet: true,
        owner: owner,
        bulletPierce: pierce || 0,
        bulletTrajectory: trajectory || 'straight'
      })

      Matter.Body.setVelocity(bullet, {
        x: speedX || 5,
        y: speedY || 0
      })

      this.addLog('[BLT] 发射子弹 | ATK:' + (attack || 5) + ' HP:' + (hp || 30) + ' 穿透:' + (pierce || 0) + ' 弹道:' + (trajectory || 'straight'))
      // ⭐ 子弹发射粒子 + 音效
      this.spawnParticles(spawnX, spawnY, { count: 5, color: bulletColor, speed: 1.5, life: 0.2, size: 2 })
      this.playSound('bullet')

      const timer = setTimeout(() => {
        if (bullet && !bullet.gameData.isDead) {
          bullet.gameData.isDead = true
        }
        this._removeTimeout(timer)
      }, BULLET_LIFETIME)
      this._timeoutTimers.push(timer)
    },

    applySpeed() {
      if (!this.playerBall || this.playerBall.gameData.isDead) {
        this.addLog('[WARN] 玩家已死亡')
        return
      }
      Matter.Body.setVelocity(this.playerBall, {
        x: this.speedX,
        y: this.speedY
      })
      this.isAutoRunning = true
      
      this.startIntervalActions()
      
      this.addLog('[RUN] 速度已应用: X=' + this.speedX + ', Y=' + this.speedY)
    },

    spawnEnemy() {
      if (this.playerBall.gameData.isDead) {
        this.addLog('[WARN] 玩家已死亡，先重置吧')
        return
      }
      const container = this.$refs.container
      const w = container.clientWidth || 500
      const h = container.clientHeight || 400
      let x = 50 + Math.random() * (w - 100)
      let y = 50 + Math.random() * (h - 100)
      if (Math.abs(x - this.playerBall.position.x) < 80 && Math.abs(y - this.playerBall.position.y) < 80) {
        x = (x + 150) % (w - 50) + 25
        y = (y + 150) % (h - 50) + 25
      }
      this.enemyCount++

      // 根据场地配置选择敌人类型与难度
      const cfgType = (this.arenaConfig && this.arenaConfig.enemyType) || 'paladin'
      const difficulty = (this.arenaConfig && this.arenaConfig.enemyDifficulty) || 'normal'
      const actualType = cfgType === 'random'
        ? ['guardian', 'assassin', 'ranger', 'mage', 'berserker', 'paladin'][Math.floor(Math.random() * 6)]
        : cfgType
      const enemyLogic = this.getEnemyLogic(actualType, difficulty)

      const enemy = this.createBall(x, y, ENEMY_DEFAULT_RADIUS, enemyLogic.color, false, {
        hp: enemyLogic.hp,
        attack: enemyLogic.attack,
        isEnemy: true
      })
      enemy.gameData.isEnemy = true
      enemy.gameData.enemyId = actualType
      enemy.gameData.enemyName = enemyLogic.name
      enemy.gameData.enemyStarDifficulty = enemyLogic.difficulty
      enemy.gameData.enemyDifficulty = difficulty
      enemy.gameData.enemySpeedMult = enemyLogic.speedMult || 1
      enemy.gameData.enemyEverySecondsActions = enemyLogic.everySecondsActions || []
      enemy.enemyIndex = this.enemyCount

      Matter.Body.setVelocity(enemy, {
        x: enemyLogic.speedX,
        y: enemyLogic.speedY
      })

      // 启动该敌人的定时动作
      this.startEnemyActions(enemy)

      const diffLabel = difficulty === 'easy' ? '简单' : (difficulty === 'hard' ? '困难' : '普通')
      this.addLog('[FOE] 敌人#' + this.enemyCount + ' ' + enemyLogic.name + ' (' + diffLabel + ') | HP:' + enemy.gameData.hp + ' ATK:' + enemy.gameData.attack)
    },

    // 根据类型与难度生成敌人逻辑
    getEnemyLogic(type, difficulty) {
      const base = STANDARD_ENEMIES[type] || STANDARD_ENEMIES.paladin
      const mult = {
        easy:   { attack: 0.8, hp: 0.8, speed: 0.9 },
        normal: { attack: 1,   hp: 1,   speed: 1 },
        hard:   { attack: 1.3, hp: 1.5, speed: 1.2 }
      }[difficulty] || { attack: 1, hp: 1, speed: 1 }
      return {
        name: base.name,
        difficulty: base.difficulty,
        color: base.color,
        hp: Math.round(base.logic.hp * mult.hp),
        attack: Math.round(base.logic.attack * mult.attack),
        speedX: base.logic.speedX * mult.speed,
        speedY: base.logic.speedY * mult.speed,
        speedMult: mult.speed,
        everySecondsActions: base.logic.everySecondsActions || []
      }
    },

    // 启动单个敌人的定时动作（递归 setTimeout，便于随敌人死亡停止）
    startEnemyActions(enemy) {
      const actions = enemy.gameData.enemyEverySecondsActions
      if (!actions || actions.length === 0) return
      const self = this
      if (!enemy.gameData._enemyTimers) enemy.gameData._enemyTimers = []
      for (const cfg of actions) {
        const baseInterval = (cfg.interval || 2) * 1000
        const scheduleNext = () => {
          if (!enemy || enemy.gameData.isDead || !self.engine) return
          const timer = setTimeout(() => {
            if (!enemy || enemy.gameData.isDead || !self.engine) return
            self.executeEnemyActions(cfg.actions || [], enemy)
            scheduleNext()
          }, baseInterval)
          enemy.gameData._enemyTimers.push(timer)
        }
        scheduleNext()
      }
    },

    // 执行敌人的动作序列（以 enemy 为施法者）
    executeEnemyActions(actions, enemy) {
      if (!actions || !enemy || enemy.gameData.isDead) return
      for (const action of actions) {
        if (!action || !action.type) continue
        switch (action.type) {
          case 'heal': {
            const amt = action.amount || 20
            enemy.gameData.hp = Math.min(enemy.gameData.maxHp, enemy.gameData.hp + amt)
            break
          }
          case 'buff_attack': {
            const amt = action.amount || 10
            const dur = action.duration || 3
            enemy.gameData.attack += amt
            const self = this
            const t = setTimeout(() => {
              if (enemy && !enemy.gameData.isDead) enemy.gameData.attack -= amt
              self._removeTimeout(t)
            }, dur * 1000)
            this._timeoutTimers.push(t)
            break
          }
          case 'buff_speed': {
            const pct = (action.percent || 30) / 100
            const dur = (action.duration || 2) * 1000
            // 用时间戳记录，updateAI 每帧读取并应用
            enemy.gameData.enemySpeedBuffFactor = 1 + pct
            enemy.gameData.enemySpeedBuffEnd = Date.now() + dur
            break
          }
          case 'shoot_bullet': {
            if (!this.playerBall || this.playerBall.gameData.isDead) break
            const dx = this.playerBall.position.x - enemy.position.x
            const dy = this.playerBall.position.y - enemy.position.y
            const dist = Math.sqrt(dx * dx + dy * dy) || 1
            const spd = Math.sqrt((action.speedX || 5) ** 2 + (action.speedY || 0) ** 2) || 5
            const spawnX = enemy.position.x + (dx / dist) * 30
            const spawnY = enemy.position.y + (dy / dist) * 30
            const bullet = this.createBall(spawnX, spawnY, BULLET_RADIUS - 2, '#FF4444', false, {
              hp: action.hp || 20,
              attack: action.attack || 5,
              isBullet: true,
              owner: 'enemy'
            })
            Matter.Body.setVelocity(bullet, { x: (dx / dist) * spd, y: (dy / dist) * spd })
            // 子弹生命周期
            const self = this
            const bt = setTimeout(() => {
              if (bullet && !bullet.gameData.isDead) bullet.gameData.isDead = true
              self._removeTimeout(bt)
            }, BULLET_LIFETIME)
            this._timeoutTimers.push(bt)
            break
          }
          case 'probability': {
            const prob = action.prob || 50
            if (Math.random() * 100 < prob) {
              this.executeEnemyActions(action.nestedActions || [], enemy)
            }
            break
          }
          default:
            // 其余类型（random_int 等）在战斗场地中无实际效果，忽略
            break
        }
      }
    },

    // ===== 斗蛐蛐模式：双玩家配置对战 =====
    startDuel(p1Data, p2Data, p1Name, p2Name) {
      this.resetGame()
      this.duelMode = true
      this.duelWinner = null
      this.duelP1Name = p1Name || '玩家1'
      this.duelP2Name = p2Name || '玩家2'
      this.duelPickups = []
      // ⭐ 保存普通模式配置快照，决斗结束后恢复，避免设置混淆
      this._savedArenaConfig = JSON.parse(JSON.stringify(this.arenaConfig))
      // ⭐ 悬念系统重置
      this.duelClutch = false
      this.duelShake = 0
      if (this.engine && this.engine.timing) {
        this.engine.timing.timeScale = 1
      }

      const container = this.$refs.container
      const w = container.clientWidth || 500
      const h = container.clientHeight || 400

      // 生成随机障碍物（3-5个，避开中心区域）
      const obsCount = 3 + Math.floor(Math.random() * 3)
      this._spawnDuelObstacles(obsCount, w, h)

      // ⭐ 决斗血量加成 ×3，延长战斗增加悬念
      const p1HpBoost = Math.round((p1Data.hp || DEFAULT_PLAYER_HP) * DUEL_HP_BOOST_MULTIPLIER)
      const p2HpBoost = Math.round((p2Data.hp || DEFAULT_PLAYER_HP) * DUEL_HP_BOOST_MULTIPLIER)

      // 重置玩家1（左侧）
      const p1 = this.playerBall
      p1.gameData.hp = p1HpBoost
      p1.gameData.maxHp = p1HpBoost
      p1.gameData.attack = p1Data.attack || DEFAULT_PLAYER_ATTACK
      p1.gameData.baseAttack = p1Data.attack || DEFAULT_PLAYER_ATTACK
      p1.gameData.isDead = false
      p1.gameData.playerId = 1
      p1.gameData.duelName = p1Name || '玩家1'
      p1.gameData.duelDying = 0    // ⭐ 濒死状态计时器（>0 表示濒死中）
      p1.gameData.duelLastStand = false  // ⭐ 绝地反击已触发标记
      p1.gameData.aiTimer = 0
      p1.gameData.everySecondsActions = p1Data.everySecondsActions || []
      p1.gameData.onKillActions = p1Data.onKillActions || []
      p1.gameData.onDamageTakenActions = p1Data.onDamageTakenActions || []
      p1.gameData.whenHpBelowActions = p1Data.whenHpBelowActions || []
      p1.gameData.nearbyEnemyActions = p1Data.nearbyEnemyActions || []
      p1.gameData.onCollisionActions = p1Data.onCollisionActions || []
      p1.gameData.onEnergyFullActions = p1Data.onEnergyFullActions || []
      p1.gameData.energy = 0
      p1.gameData.growthLevel = 0
      p1.gameData.resources = {}
      // 清除状态
      p1.gameData.shield = 0
      p1.gameData.invincible = 0
      p1.gameData.defense = null
      p1.gameData.regen = null
      p1.gameData.critRate = null
      p1.gameData.nextCrit = false
      p1.gameData.cdr = null
      p1.gameData.stun = 0
      p1.gameData.fear = 0
      p1.gameData.berserk = null
      p1.gameData.cruise = null
      p1.gameData.poison = null
      p1.gameData.freeze = null
      p1.gameData.reflect = null
      p1.gameData.mark = null

      Matter.Body.setPosition(p1, { x: w * 0.25, y: h / 2 + 20 })
      Matter.Body.setVelocity(p1, { x: p1Data.speedX || 3, y: p1Data.speedY || 2 })

      // 创建玩家2（右侧）
      const p2 = this.createBall(w * 0.75, h / 2 + 20, DEFAULT_BALL_RADIUS, '#4A90D9', true, {
        hp: p2HpBoost,
        attack: p2Data.attack || DEFAULT_PLAYER_ATTACK
      })
      p2.gameData.hp = p2HpBoost
      p2.gameData.maxHp = p2HpBoost
      p2.gameData.playerId = 2
      p2.gameData.isPlayer2 = true
      p2.gameData.duelName = p2Name || '玩家2'
      p2.gameData.baseAttack = p2Data.attack || DEFAULT_PLAYER_ATTACK
      p2.gameData.duelDying = 0       // ⭐ 濒死计时器
      p2.gameData.duelLastStand = false
      p2.gameData.aiTimer = 0
      p2.gameData.everySecondsActions = p2Data.everySecondsActions || []
      p2.gameData.onKillActions = p2Data.onKillActions || []
      p2.gameData.onDamageTakenActions = p2Data.onDamageTakenActions || []
      p2.gameData.whenHpBelowActions = p2Data.whenHpBelowActions || []
      p2.gameData.nearbyEnemyActions = p2Data.nearbyEnemyActions || []
      p2.gameData.onCollisionActions = p2Data.onCollisionActions || []
      p2.gameData.onEnergyFullActions = p2Data.onEnergyFullActions || []

      Matter.Body.setVelocity(p2, { x: -(p2Data.speedX || 3), y: -(p2Data.speedY || 2) })

      this.player2Ball = p2

      // 启动双方定时技能
      this._startDuelTimers(p1Data, p2Data)

      this.isAutoRunning = true
      this.addLog('[DUEL] 角斗开始！' + this.duelP1Name + ' VS ' + this.duelP2Name)
      this.$emit('duel-start', { p1Name: this.duelP1Name, p2Name: this.duelP2Name })

      // ⭐ 开局热身期间双方无敌 + 互不吸引，给玩家观察开场
      if (this.playerBall) this.playerBall.gameData.invincible = DUEL_WARMUP_DURATION
      if (this.player2Ball) this.player2Ball.gameData.invincible = DUEL_WARMUP_DURATION
      this.duelWarmup = DUEL_WARMUP_DURATION // 秒，AI 在此期间不冲撞

      // ⭐ 毒圈延迟启动，迫使双方靠近交战
      this.poisonRing = null
      const ringTimer = setTimeout(() => {
        if (!this.duelMode || this.duelWinner) return
        this._startPoisonRing(w, h)
      }, DUEL_POISON_RING_DELAY * 1000)
      this._duelTimers.push(ringTimer)

      // 每隔指定时间生成一个回血点
      const pickupTimer = setInterval(() => {
        if (!this.duelMode || this.duelWinner) return
        this._spawnHealPickup(w, h)
      }, DUEL_PICKUP_SPAWN_INTERVAL * 1000)
      this._duelTimers.push(pickupTimer)
      // 立即生成第一个
      this._spawnHealPickup(w, h)
    },

    // 决斗专用障碍物：避开中心区域，生成两侧障碍
    _spawnDuelObstacles(count, w, h) {
      const obstacleOptions = {
        isStatic: true,
        restitution: 0.4,
        friction: 0.15,
        render: { fillStyle: '#3a5a6a' }
      }
      const cx = w / 2
      const cy = h / 2
      const safeR = DUEL_OBSTACLE_SAFE_RADIUS // 中心安全半径，障碍物不能放在这里

      let placed = 0
      let attempts = 0
      while (placed < count && attempts < 50) {
        attempts++
        const x = DUEL_OBSTACLE_MARGIN + Math.random() * (w - DUEL_OBSTACLE_MARGIN * 2)
        const y = DUEL_OBSTACLE_MARGIN + Math.random() * (h - DUEL_OBSTACLE_MARGIN * 2)
        const dx = x - cx
        const dy = y - cy
        if (Math.sqrt(dx * dx + dy * dy) < safeR) continue

        const shapes = ['rect', 'circle', 'triangle']
        const shape = shapes[Math.floor(Math.random() * shapes.length)]
        let body

        if (shape === 'rect') {
          const rw = 30 + Math.random() * 50
          const rh = 15 + Math.random() * 30
          body = Matter.Bodies.rectangle(x, y, rw, rh, obstacleOptions)
        } else if (shape === 'circle') {
          const r = 12 + Math.random() * 20
          body = Matter.Bodies.circle(x, y, r, obstacleOptions)
        } else {
          const size = 18 + Math.random() * 25
          body = Matter.Bodies.polygon(x, y, 3, size, obstacleOptions)
        }
        body.gameData = { isObstacle: true }
        Matter.World.add(this.engine.world, body)
        placed++
      }
    },

    // 生成回血点
    _spawnHealPickup(w, h) {
      const margin = DUEL_BOUNDARY_MARGIN
      const pickups = this.duelPickups || []
      // 场地最多同时存在指定数量回血点
      if (pickups.length >= DUEL_PICKUP_MAX_COUNT) {
        pickups.shift()
      }
      this.duelPickups.push({
        x: margin + Math.random() * (w - margin * 2),
        y: margin + Math.random() * (h - margin * 2),
        radius: DUEL_PICKUP_RADIUS,
        healAmount: DUEL_PICKUP_HEAL_AMOUNT,
        life: DUEL_PICKUP_LIFETIME,
        age: 0
      })
    },

    _startPoisonRing(w, h) {
      const cx = w / 2
      const cy = h / 2 + 20
      const maxR = Math.sqrt(cx * cx + cy * cy)
      this.poisonRing = {
        centerX: cx,
        centerY: cy,
        radius: maxR,
        targetRadius: DUEL_POISON_RING_TARGET_RADIUS,
        shrinkSpeed: DUEL_POISON_RING_SHRINK_SPEED,
        damage: DUEL_POISON_RING_DAMAGE,
        startTime: Date.now()
      }
      this.addLog('[DUEL] 毒圈已启动！处于圈外将持续受到伤害')
    },

    // 每帧更新毒圈：缩小半径 + 圈外扣血
    _updatePoisonRing() {
      if (!this.poisonRing || !this.duelMode) return
      const ring = this.poisonRing
      const dt = DT // 每帧时间步长

      // 缩小半径
      if (ring.radius > ring.targetRadius) {
        ring.radius = Math.max(ring.targetRadius, ring.radius - ring.shrinkSpeed * dt)
      }

      // 圈外伤害（每帧扣一点，累计约 damage/秒）
      const dmgPerFrame = ring.damage * dt
      const checkBall = (ball) => {
        if (!ball || ball.gameData.isDead) return
        const dx = ball.position.x - ring.centerX
        const dy = ball.position.y - ring.centerY
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist > ring.radius) {
          ball.gameData.hp -= dmgPerFrame
          if (ball.gameData.hp <= 0) {
            ball.gameData.hp = 0
            ball.gameData.isDead = true
          }
        }
      }
      checkBall(this.playerBall)
      checkBall(this.player2Ball)
    },

    // 更新回血点：减少存活时间 + 检测碰撞回血
    _updatePickups() {
      if (!this.duelPickups || !this.duelMode) return
      const pickups = this.duelPickups
      const dt = DT

      for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i]
        p.age += dt
        if (p.age >= p.life) {
          pickups.splice(i, 1)
          continue
        }

        // 检测与小球碰撞
        const balls = [this.playerBall, this.player2Ball]
        for (const ball of balls) {
          if (!ball || ball.gameData.isDead) continue
          const dx = ball.position.x - p.x
          const dy = ball.position.y - p.y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < p.radius + DEFAULT_BALL_RADIUS) {
            const beforeHp = ball.gameData.hp
            ball.gameData.hp = Math.min(ball.gameData.maxHp, ball.gameData.hp + p.healAmount)
            const healed = ball.gameData.hp - beforeHp
            if (healed > 0) {
              this.addLog('[DUEL] ' + (ball.gameData.duelName || '小球') + ' 拾取回血点，恢复 ' + Math.round(healed) + ' 血')
              this.playSound('pickup')
              this.spawnParticles(p.x, p.y, { count: 12, color: '#2ecc71', speed: 2.5, life: 0.5, size: 3 })
            }
            pickups.splice(i, 1)
            break
          }
        }
      }
    },

    _startDuelTimers(p1Data, p2Data) {
      this._stopDuelTimers()
      // P1 定时技能（用 playerBall 的 everySecondsActions）
      const startFor = (ball, actions) => {
        if (!actions || actions.length === 0) return
        const self = this
        for (const cfg of actions) {
          const baseInterval = (cfg.interval || 2) * 1000
          const scheduleNext = () => {
            if (!ball || ball.gameData.isDead || !self.duelMode) return
            const cdr = (ball.gameData.cdr && ball.gameData.cdr.remaining > 0)
              ? ball.gameData.cdr.factor : 0
            const actualInterval = Math.max(100, baseInterval * (1 - cdr))
            const timer = setTimeout(() => {
              if (!ball || ball.gameData.isDead || !self.duelMode) return
              self.executeActions(cfg.actions || [], { player: ball })
              self._removeDuelTimer(timer)
              scheduleNext()
            }, actualInterval)
            self._duelTimers.push(timer)
          }
          scheduleNext()
        }
      }
      startFor(this.playerBall, p1Data.everySecondsActions || [])
      startFor(this.player2Ball, p2Data.everySecondsActions || [])
    },

    _stopDuelTimers() {
      if (this._duelTimers) {
        for (const t of this._duelTimers) clearTimeout(t)
      }
      this._duelTimers = []
    },

    _removeDuelTimer(timer) {
      if (!this._duelTimers) return
      const idx = this._duelTimers.indexOf(timer)
      if (idx > -1) this._duelTimers.splice(idx, 1)
    },

    stopDuel() {
      this._stopDuelTimers()
      // ⭐ 恢复决斗前保存的普通模式配置，重建时使用正确的物理参数
      if (this._savedArenaConfig) {
        const saved = this._savedArenaConfig
        this._savedArenaConfig = null
        // 逐字段恢复，确保 rebuildArena 时使用正确的配置
        Object.assign(this.arenaConfig, saved)
      }
      // ⭐ 完整物理引擎重建：清除所有决斗残留（障碍、P2、毒圈、回血点等）
      // rebuildArena 会重建 engine、playerBall、walls、obstacles，并启动游戏循环
      this.duelMode = false
      this.duelClutch = false
      this.duelShake = 0
      this.duelWarmup = 0
      this.duelWinner = null
      this.poisonRing = null
      this.duelPickups = []
      this.addLog('[DUEL] 对战已结束，场地已重置')
      this.rebuildArena()
    },

    // 检查对战胜负（每帧调用）
    _checkDuelResult() {
      if (!this.duelMode || this.duelWinner) return
      const p1Dead = this.playerBall && this.playerBall.gameData.isDead
      const p2Dead = this.player2Ball && this.player2Ball.gameData.isDead
      if (p1Dead && p2Dead) {
        this.duelWinner = 'draw'
        this.addLog('[DUEL] 双方同归于尽！平局！')
        this.playSound('defeat')
        if (this.engine && this.engine.timing) this.engine.timing.timeScale = 1
        this.$emit('duel-end', { winner: 'draw', winnerName: '平局', p1Name: this.duelP1Name, p2Name: this.duelP2Name })
        this._scheduleDuelReset()
      } else if (p1Dead) {
        this.duelWinner = 'p2'
        this.addLog('[DUEL] ' + this.duelP2Name + ' 获胜！')
        this.playSound('defeat')
        if (this.engine && this.engine.timing) this.engine.timing.timeScale = 1
        this.$emit('duel-end', { winner: 'p2', winnerName: this.duelP2Name, p1Name: this.duelP1Name, p2Name: this.duelP2Name })
        this._scheduleDuelReset()
      } else if (p2Dead) {
        this.duelWinner = 'p1'
        this.addLog('[DUEL] ' + this.duelP1Name + ' 获胜！')
        this.playSound('victory')
        if (this.engine && this.engine.timing) this.engine.timing.timeScale = 1
        this.$emit('duel-end', { winner: 'p1', winnerName: this.duelP1Name, p1Name: this.duelP1Name, p2Name: this.duelP2Name })
        this._scheduleDuelReset()
      }
    },

    // ⭐ 决斗结束后延迟重建场地，让玩家看到结果横幅
    _scheduleDuelReset() {
      if (this._duelResetTimer) return
      this._duelResetTimer = setTimeout(() => {
        this._duelResetTimer = null
        // 只有在玩家没有手动点击"停止"的情况下才自动重置
        if (this.duelMode) {
          this.stopDuel()
        }
      }, 2500)
      this._timeoutTimers.push(this._duelResetTimer)
    },

    // ⭐ 决斗悬念系统：濒死倒计时、决战时刻慢动作、绝地反击、震屏衰减
    _updateDuelSuspense() {
      if (!this.duelMode || this.duelWinner) return
      const dt = DT
      // ⭐ 热身倒计时
      if (this.duelWarmup > 0) {
        this.duelWarmup -= dt
        if (this.duelWarmup <= 0) {
          this.duelWarmup = 0
          this.addLog('[DUEL] 热身结束，开战！')
        }
      }
      const balls = [this.playerBall, this.player2Ball]
      let anyLowHp = false

      for (const ball of balls) {
        if (!ball || !ball.gameData) continue
        const data = ball.gameData
        if (data.isDead) continue

        // 濒死倒计时
        if (data.duelDying > 0) {
          data.duelDying -= dt
          // ⭐ 濒死期间保持无敌（每帧刷新，防止 updateStatusEffects 把它扣完）
          data.invincible = 1
          if (data.duelDying <= 0) {
            data.duelDying = 0
            data.invincible = 0  // 清除濒死无敌
            // 真正死亡
            data.isDead = true
            data.hp = 0
            const dname = data.duelName || (data.playerId === 1 ? '红方' : '蓝方')
            this.addLog('[DUEL] ' + dname + ' 倒下了！')
            this.duelShake = Math.max(this.duelShake, DUEL_SHAKE_ON_DEATH)
          }
        }

        // 决战时刻 & 绝地反击判定
        const hpRatio = data.maxHp > 0 ? data.hp / data.maxHp : 1
        if (hpRatio < DUEL_SLOW_MOTION_THRESHOLD) {
          anyLowHp = true
        }
        // ⭐ 绝地反击：血量低于阈值 且未触发过，攻击力提升
        if (hpRatio < DUEL_LAST_STAND_ATK_THRESHOLD && !data.duelLastStand && data.duelDying === 0) {
          data.duelLastStand = true
          const oldAtk = data.attack
          data.attack = Math.round(data.attack * DUEL_LAST_STAND_ATK_MULTIPLIER)
          const dname = data.duelName || (data.playerId === 1 ? '红方' : '蓝方')
          this.addLog('[DUEL] ' + dname + ' 绝地反击！攻击力 ' + oldAtk + ' → ' + data.attack)
          this.duelShake = Math.max(this.duelShake, DUEL_SHAKE_ON_LAST_STAND)
        }
      }

      // 决战时刻：任一方血量低于阈值，物理引擎降速（慢动作）
      if (anyLowHp && !this.duelClutch) {
        this.duelClutch = true
        if (this.engine && this.engine.timing) {
          this.engine.timing.timeScale = DUEL_SLOW_MOTION_TIMESCALE
        }
        this.addLog('[DUEL] 决战时刻！时间减速')
      } else if (!anyLowHp && this.duelClutch) {
        // 恢复正常（例如回血点把血量拉回 25% 以上）
        this.duelClutch = false
        if (this.engine && this.engine.timing) {
          this.engine.timing.timeScale = 1
        }
      }

      // 震屏衰减
      if (this.duelShake > 0) {
        this.duelShake *= this.duelShakeDecay
        if (this.duelShake < DUEL_SHAKE_THRESHOLD) this.duelShake = 0
      }
    },

    resetGame() {
      this.stopIntervalActions()
      this.stopAllTimeouts()
      
      this._lastCollisionTime = {}
      this.killCount = 0
      this.damageTaken = 0
      this.variables = {}

      const toRemove = []
      for (let i = 0; i < this.balls.length; i++) {
        if (!this.balls[i].gameData.isPlayer) {
          toRemove.push(this.balls[i])
        }
      }
      for (let j = 0; j < toRemove.length; j++) {
        // 清理敌人定时器
        if (toRemove[j].gameData._enemyTimers) {
          for (const t of toRemove[j].gameData._enemyTimers) {
            clearTimeout(t)
          }
          toRemove[j].gameData._enemyTimers = []
        }
        Matter.World.remove(this.engine.world, toRemove[j])
      }
      this.balls = this.balls.filter(b => b.gameData.isPlayer)

      const data = this.playerBall.gameData
      data.hp = this.hp
      data.maxHp = this.hp
      data.attack = this.attack
      data.isDead = false

      this.isAutoRunning = false

      const container = this.$refs.container
      const w = container.clientWidth || 500
      const h = container.clientHeight || 400
      Matter.Body.setPosition(this.playerBall, { x: w/2, y: h/2 })
      Matter.Body.setVelocity(this.playerBall, { x: 0, y: 0 })
      this.enemyCount = 0
      this.addLog('[RST] SYSTEM RESET！')
    },

    rebuildArena() {
      this.stopIntervalActions()
      this.stopAllTimeouts()

      if (this.runner) {
        Matter.Runner.stop(this.runner)
        this.runner = null
      }
      if (this.engine) {
        Matter.World.clear(this.engine.world, false)
        Matter.Engine.clear(this.engine)
        this.engine = null
      }

      this.balls = []
      this.playerBall = null
      this.enemyCount = 0
      this._lastCollisionTime = {}
      this.killCount = 0
      this.damageTaken = 0
      this.variables = {}

      this.$nextTick(() => {
        this.initPhysics()
        this.startIntervalActions()
      })
    },

    setupResizeObserver() {
      if (typeof ResizeObserver === 'undefined') return
      const container = this.$refs.container
      if (!container) return

      this._resizeObserver = new ResizeObserver(() => {
        if (this._resizeDebounceTimer) {
          clearTimeout(this._resizeDebounceTimer)
        }
        this._resizeDebounceTimer = setTimeout(() => {
          if (this.engine && this.runner) {
            this.rebuildArena()
          }
        }, RESIZE_DEBOUNCE)
      })

      this._resizeObserver.observe(container)
    }
  },
  watch: {
    arenaConfig: {
      deep: true,
      handler(newCfg) {
        // ⭐ 决斗模式期间不响应配置变更，避免重建干扰战斗
        if (this.duelMode) return
        // 敌人类型/难度变更不需要重建物理场地，仅记录即可
        const physicsKeys = ['bgColor', 'bgPreset', 'gravityX', 'gravityY', 'friction', 'restitution', 'airFriction', 'arenaWidth', 'arenaHeight', 'obstacleCount', 'obstacleShape']
        const snap = JSON.stringify(physicsKeys.map(k => newCfg[k]))
        if (snap === this._lastPhysicsSnap) {
          // 仅敌人配置变化，不重建
          return
        }
        this._lastPhysicsSnap = snap
        // 防抖：避免拖动滑块时频繁重建物理引擎
        if (this._arenaRebuildTimer) {
          clearTimeout(this._arenaRebuildTimer)
        }
        this._arenaRebuildTimer = setTimeout(() => {
          this.rebuildArena()
          this._arenaRebuildTimer = null
        }, ARENA_REBUILD_DEBOUNCE)
      }
    }
  }
}
</script>

<style scoped>
.ark-arena {
  position: relative;
  background: linear-gradient(180deg, #050810 0%, #0a0e14 100%);
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  padding: 1px;
  width: 100%;
  height: 100%;
  display: flex;
}

.ark-arena::before {
  content: '';
  position: absolute;
  top: -1px;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, #00d4aa, transparent);
}

.ark-arena::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, #f7931a, transparent);
}

.physics-container {
  width: 100%;
  height: 100%;
  background: #050810;
  position: relative;
  overflow: hidden;
}

.physics-container canvas {
  width: 100%;
  height: 100%;
  display: block;
}

/* 角标装饰 */
.corner-deco {
  position: absolute;
  width: 16px;
  height: 16px;
  border: 1px solid #00d4aa;
  z-index: 10;
  pointer-events: none;
}

.corner-deco.top-left {
  top: 0;
  left: 0;
  border-right: none;
  border-bottom: none;
}

.corner-deco.top-right {
  top: 0;
  right: 0;
  border-left: none;
  border-bottom: none;
}

.corner-deco.bottom-left {
  bottom: 0;
  left: 0;
  border-right: none;
  border-top: none;
}

.corner-deco.bottom-right {
  bottom: 0;
  right: 0;
  border-left: none;
  border-top: none;
}

/* HUD */
.hud-top, .hud-bottom {
  position: absolute;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  padding: 8px 12px;
  z-index: 15;
  pointer-events: none;
}

.hud-top { top: 0; }
.hud-bottom { bottom: 0; }

.hud-tag {
  background: rgba(10, 14, 20, 0.9);
  border: 1px solid #2a3a4a;
  padding: 3px 8px;
  font-family: 'Courier New', monospace;
  font-size: 10px;
  color: #6a8a9a;
  display: flex;
  align-items: center;
  gap: 6px;
  letter-spacing: 1px;
}

.hud-label {
  color: #00d4aa;
  font-weight: bold;
}

.hud-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #00d4aa;
  box-shadow: 0 0 6px #00d4aa;
  animation: pulse 1.5s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

/* 扫描线效果 */
.scan-line {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(0, 212, 170, 0.25), transparent);
  z-index: 4;
  pointer-events: none;
  animation: scan 6s linear infinite;
}

@keyframes scan {
  0% { top: 0; opacity: 0; }
  10% { opacity: 1; }
  90% { opacity: 1; }
  100% { top: 100%; opacity: 0; }
}

/* 玩家死亡遮罩 */
.death-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(10, 5, 5, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  animation: deathFade 0.3s ease-out;
}

@keyframes deathFade {
  from { opacity: 0; }
  to { opacity: 1; }
}

.death-box {
  text-align: center;
  padding: 20px 40px;
  background: rgba(20, 10, 10, 0.9);
  border: 1px solid #c0392b;
  border-radius: 2px;
  box-shadow: 0 0 20px rgba(192, 57, 43, 0.4);
}

.death-title {
  font-family: 'Courier New', monospace;
  font-size: 24px;
  font-weight: bold;
  color: #e74c3c;
  letter-spacing: 6px;
  text-shadow: 0 0 8px rgba(231, 76, 60, 0.6);
  margin-bottom: 8px;
}

.death-sub {
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 13px;
  color: #c8d4e0;
  margin-bottom: 6px;
}

.death-hint {
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 11px;
  color: #6a8a9a;
  letter-spacing: 1px;
}

/* ⭐ 音效开关按钮 */
.sound-toggle {
  background: transparent;
  border: 1px solid rgba(0, 212, 170, 0.4);
  border-radius: 4px;
  color: #00d4aa;
  font-size: 14px;
  width: 28px;
  height: 22px;
  cursor: pointer;
  margin-left: 8px;
  padding: 0;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.sound-toggle:hover {
  background: rgba(0, 212, 170, 0.15);
  border-color: #00d4aa;
  transform: scale(1.1);
}
</style>