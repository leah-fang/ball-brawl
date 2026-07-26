<template>
  <div class="ark-arena-editor">
    <div class="editor-header" @click="expanded = !expanded">
      <span class="panel-icon">◇</span>
      <span class="panel-title">场地配置</span>
      <span class="panel-sub">ARENA CONFIG</span>
      <span class="toggle-icon">{{ expanded ? '▼' : '▶' }}</span>
    </div>

    <div v-if="expanded" class="editor-body">
      <!-- 背景颜色 -->
      <div class="field-row">
        <label class="field-label">背景颜色</label>
        <div class="field-inputs">
          <input type="color" v-model="config.bgColor" @input="emitChange" class="color-picker" />
          <select v-model="config.bgPreset" @change="applyBgPreset" class="ark-select">
            <option value="">自定义</option>
            <option value="#0a0e14">暗夜</option>
            <option value="#1a1a2e">深紫</option>
            <option value="#0d4f3c">森林</option>
            <option value="#1e3a5f">海洋</option>
            <option value="#0a0a0a">虚空</option>
          </select>
        </div>
      </div>

      <!-- 重力 -->
      <div class="field-row">
        <label class="field-label">垂直重力</label>
        <div class="field-inputs">
          <input type="range" min="-1" max="1" step="0.05" v-model.number="config.gravityY" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.gravityY.toFixed(2) }}</span>
        </div>
      </div>

      <div class="field-row">
        <label class="field-label">水平风力</label>
        <div class="field-inputs">
          <input type="range" min="-1" max="1" step="0.05" v-model.number="config.gravityX" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.gravityX.toFixed(2) }}</span>
        </div>
      </div>

      <!-- 摩擦力 -->
      <div class="field-row">
        <label class="field-label">地面摩擦</label>
        <div class="field-inputs">
          <input type="range" min="0" max="0.5" step="0.01" v-model.number="config.friction" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.friction.toFixed(2) }}</span>
        </div>
      </div>

      <!-- 弹性 -->
      <div class="field-row">
        <label class="field-label">墙壁弹性</label>
        <div class="field-inputs">
          <input type="range" min="0" max="1.5" step="0.05" v-model.number="config.restitution" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.restitution.toFixed(2) }}</span>
        </div>
      </div>

      <!-- 空气阻力 -->
      <div class="field-row">
        <label class="field-label">空气阻力</label>
        <div class="field-inputs">
          <input type="range" min="0" max="0.05" step="0.001" v-model.number="config.airFriction" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.airFriction.toFixed(3) }}</span>
        </div>
      </div>

      <!-- 场地尺寸 -->
      <div class="field-row">
        <label class="field-label">场地宽度</label>
        <div class="field-inputs">
          <input type="range" min="400" max="1200" step="20" v-model.number="config.arenaWidth" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.arenaWidth }}px</span>
        </div>
      </div>

      <div class="field-row">
        <label class="field-label">场地高度</label>
        <div class="field-inputs">
          <input type="range" min="300" max="900" step="20" v-model.number="config.arenaHeight" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.arenaHeight }}px</span>
        </div>
      </div>

      <!-- 障碍物 -->
      <div class="field-row">
        <label class="field-label">障碍物数</label>
        <div class="field-inputs">
          <input type="range" min="0" max="8" step="1" v-model.number="config.obstacleCount" @input="emitChange" class="ark-range" />
          <span class="field-value">{{ config.obstacleCount }}</span>
        </div>
      </div>

      <div class="field-row" v-if="config.obstacleCount > 0">
        <label class="field-label">障碍形状</label>
        <select v-model="config.obstacleShape" @change="emitChange" class="ark-select">
          <option value="rect">矩形</option>
          <option value="circle">圆形</option>
          <option value="triangle">三角形</option>
          <option value="mixed">混合</option>
        </select>
      </div>

      <!-- 敌人配置 -->
      <div class="enemy-section">
        <label class="field-label section-label">敌人配置</label>
        <div class="field-row">
          <label class="field-label">敌人类型</label>
          <select v-model="config.enemyType" @change="emitChange" class="ark-select">
            <option value="guardian">{{ enemyOptionLabel('guardian') }}</option>
            <option value="assassin">{{ enemyOptionLabel('assassin') }}</option>
            <option value="ranger">{{ enemyOptionLabel('ranger') }}</option>
            <option value="mage">{{ enemyOptionLabel('mage') }}</option>
            <option value="berserker">{{ enemyOptionLabel('berserker') }}</option>
            <option value="paladin">{{ enemyOptionLabel('paladin') }}</option>
            <option value="random">随机</option>
          </select>
        </div>
        <div class="field-row">
          <label class="field-label">敌人难度</label>
          <select v-model="config.enemyDifficulty" @change="emitChange" class="ark-select">
            <option value="easy">简单</option>
            <option value="normal">普通</option>
            <option value="hard">困难</option>
          </select>
        </div>
        <div class="enemy-hint">{{ enemyHintText }}</div>
      </div>

      <!-- 预设场景 -->
      <div class="preset-section">
        <label class="field-label">预设场景</label>
        <div class="preset-grid">
          <button class="preset-btn" :class="{ active: currentPreset === 'default' }" @click="applyPreset('default')">标准</button>
          <button class="preset-btn" :class="{ active: currentPreset === 'space' }" @click="applyPreset('space')">太空</button>
          <button class="preset-btn" :class="{ active: currentPreset === 'ice' }" @click="applyPreset('ice')">冰面</button>
          <button class="preset-btn" :class="{ active: currentPreset === 'bouncy' }" @click="applyPreset('bouncy')">弹珠</button>
          <button class="preset-btn" :class="{ active: currentPreset === 'maze' }" @click="applyPreset('maze')">迷宫</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { STANDARD_ENEMIES } from '../utils/standardEnemies.js'

export default {
  name: 'ArenaEditor',
  emits: ['update-arena'],
  data() {
    return {
      expanded: true,
      currentPreset: '',
      config: {
        bgColor: '#0a0e14',
        bgPreset: '',
        gravityX: 0,
        gravityY: 0,
        friction: 0.02,
        restitution: 0.85,
        airFriction: 0.001,
        arenaWidth: 800,
        arenaHeight: 600,
        obstacleCount: 0,
        obstacleShape: 'rect',
        enemyType: 'paladin',
        enemyDifficulty: 'normal'
      }
    }
  },
  methods: {
    enemyOptionLabel(id) {
      const e = STANDARD_ENEMIES[id]
      if (!e) return id
      return e.name + ' ' + e.difficulty
    },
    emitChange() {
      this.currentPreset = ''
      this.$emit('update-arena', { ...this.config })
    },
    applyBgPreset() {
      if (this.config.bgPreset) {
        this.config.bgColor = this.config.bgPreset
        this.currentPreset = ''
        this.$emit('update-arena', { ...this.config })
      }
    },
    applyPreset(name) {
      const presets = {
        default: {
          bgColor: '#0a0e14', bgPreset: '',
          gravityX: 0, gravityY: 0,
          friction: 0.1, restitution: 0.6,
          airFriction: 0.005,
          arenaWidth: 800, arenaHeight: 600,
          obstacleCount: 0, obstacleShape: 'rect'
        },
        space: {
          bgColor: '#0a0a0a', bgPreset: '',
          gravityX: 0, gravityY: 0,
          friction: 0, restitution: 0.8,
          airFriction: 0.001,
          arenaWidth: 900, arenaHeight: 700,
          obstacleCount: 3, obstacleShape: 'circle'
        },
        ice: {
          bgColor: '#1e3a5f', bgPreset: '',
          gravityX: 0, gravityY: 0.3,
          friction: 0.001, restitution: 0.4,
          airFriction: 0.002,
          arenaWidth: 800, arenaHeight: 600,
          obstacleCount: 0, obstacleShape: 'rect'
        },
        bouncy: {
          bgColor: '#1a1a2a', bgPreset: '',
          gravityX: 0, gravityY: 0,
          friction: 0.05, restitution: 1.3,
          airFriction: 0.001,
          arenaWidth: 800, arenaHeight: 600,
          obstacleCount: 2, obstacleShape: 'circle'
        },
        maze: {
          bgColor: '#0d1219', bgPreset: '',
          gravityX: 0, gravityY: 0,
          friction: 0.1, restitution: 0.5,
          airFriction: 0.005,
          arenaWidth: 1000, arenaHeight: 700,
          obstacleCount: 6, obstacleShape: 'rect'
        }
      }
      const preset = presets[name]
      if (preset) {
        // 保留敌人配置，仅应用场地物理预设
        this.config = {
          enemyType: this.config.enemyType,
          enemyDifficulty: this.config.enemyDifficulty,
          ...preset
        }
        this.currentPreset = name
        this.$emit('update-arena', { ...this.config })
      }
    }
  },
  computed: {
    enemyHintText() {
      const type = this.config.enemyType
      const e = STANDARD_ENEMIES[type]
      const descMap = {
        guardian: '高血反伤护盾，坚韧不屈，测试破盾能力',
        assassin: '低血高爆发，必暴突袭，测试生存能力',
        ranger: '远程射击+毒素，游击牵制，测试远程对抗',
        mage: 'AOE+冰冻+能量大招，控场大师',
        berserker: '吸血+狂暴+击杀成长，越战越勇',
        paladin: '治疗+护盾+真伤+无敌大招，攻守兼备',
        random: '每次生成随机类型敌人'
      }
      const diffMap = {
        easy: '简单：敌人攻防血量削弱',
        normal: '普通：敌人标准属性',
        hard: '困难：敌人攻防血量强化'
      }
      const prefix = e ? `${e.name} ${e.difficulty}：` : ''
      const d = descMap[type] || ''
      const f = diffMap[this.config.enemyDifficulty] || ''
      return prefix + d + ' | ' + f
    }
  },
  mounted() {
    this.emitChange()
  }
}
</script>

<style scoped>
.ark-arena-editor {
  background: #0d1219;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  overflow: hidden;
}

.editor-header {
  background: #0a0e14;
  border-bottom: 1px solid #2a3a4a;
  padding: 10px 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: background 0.2s;
}

.editor-header:hover {
  background: #141d28;
}

.panel-icon {
  color: #00d4aa;
  font-size: 14px;
}

.panel-title {
  font-size: 13px;
  font-weight: bold;
  color: #e8f0f8;
  letter-spacing: 1px;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
}

.panel-divider {
  color: #3a5a6a;
}

.panel-sub {
  font-size: 10px;
  color: #6a8a9a;
  letter-spacing: 1px;
  font-family: 'Courier New', monospace;
}

.toggle-icon {
  margin-left: auto;
  color: #6a8a9a;
  font-size: 10px;
}

.editor-body {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.field-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.field-label {
  width: 72px;
  font-size: 11px;
  color: #6a8a9a;
  letter-spacing: 0;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  flex-shrink: 0;
}

.field-inputs {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-value {
  font-size: 11px;
  color: #00d4aa;
  font-family: 'Courier New', monospace;
  min-width: 50px;
  text-align: right;
}

.color-picker {
  width: 32px;
  height: 24px;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  cursor: pointer;
  background: none;
  padding: 2px;
}

.ark-select {
  flex: 1;
  background: #050810;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  padding: 6px 10px;
  color: #c8d4e0;
  font-size: 11px;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
}

.ark-range {
  flex: 1;
  height: 4px;
  -webkit-appearance: none;
  appearance: none;
  background: #050810;
  border-radius: 2px;
  outline: none;
}

.ark-range::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #00d4aa;
  cursor: pointer;
}

.ark-range::-moz-range-thumb {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #00d4aa;
  cursor: pointer;
  border: none;
}

.preset-section {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #1a2a3a;
}

.enemy-section {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid #1a2a3a;
}

.section-label {
  width: auto;
  color: #00d4aa;
  font-weight: bold;
  margin-bottom: 4px;
}

.enemy-hint {
  font-size: 10px;
  color: #6a8a9a;
  line-height: 1.5;
  padding: 6px 8px;
  background: #050810;
  border-left: 2px solid #00d4aa;
  margin-top: 4px;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
}

.preset-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}

.preset-btn {
  background: #050810;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  padding: 6px 14px;
  color: #6a8a9a;
  font-size: 11px;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  cursor: pointer;
  transition: all 0.2s;
}

.preset-btn:hover {
  background: #141d28;
  border-color: #00d4aa;
  color: #00d4aa;
}

.preset-btn.active {
  background: rgba(0, 212, 170, 0.15);
  border-color: #00d4aa;
  color: #00d4aa;
  box-shadow: 0 0 6px rgba(0, 212, 170, 0.3);
}
</style>