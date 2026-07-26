<template>
  <div class="ark-blockly-wrapper">
    <div ref="blocklyContainer" class="blockly-container"></div>
    <div class="blockly-corner top-left"></div>
    <div class="blockly-corner top-right"></div>
    <div class="blockly-corner bottom-left"></div>
    <div class="blockly-corner bottom-right"></div>
    <div class="blockly-zoom-controls">
      <button class="zoom-btn" @click="zoomIn" title="放大">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
      </button>
      <button class="zoom-btn" @click="zoomReset" title="重置缩放">
        <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="3.5" fill="currentColor"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>
      </button>
      <button class="zoom-btn" @click="zoomOut" title="缩小">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
      </button>
    </div>
    <button class="trash-btn" @click="clearWorkspace" title="清空工作区">
      <svg viewBox="0 0 24 24" width="24" height="24">
        <path d="M9 3h6M4 6h16M6 6l1 14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-14M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <div class="blockly-hud">
      <span class="hud-text">BUILDER.MODE</span>
      <span class="hud-line"></span>
    </div>
  </div>
</template>

<script>
import * as Blockly from 'blockly'
import 'blockly/msg/zh-hans'
import { STANDARD_ENEMIES } from '../utils/standardEnemies.js'

export default {
  name: 'BlocklyEditor',
  data() {
    return {
      toolboxCollapsed: false,
      isDraggingBlock: false
    }
  },
  mounted() {
    this.registerBlocks()
    
    // 先注入深色主题 CSS，确保 Blockly 创建 DOM 时样式已就绪
    this.injectDarkTheme()
    
    // 定义 Blockly 深色主题
    const darkTheme = Blockly.Theme.defineTheme('arknights', {
      base: Blockly.Themes.Classic,
      blockStyles: {
        setup_blocks: { colourPrimary: '#e53935', colourSecondary: '#b71c1c', colourTertiary: '#7f0000' },
        event_blocks: { colourPrimary: '#fb8c00', colourSecondary: '#e65100', colourTertiary: '#bf360c' },
        combat_blocks: { colourPrimary: '#fdd835', colourSecondary: '#f9a825', colourTertiary: '#f57f17' },
        defense_blocks: { colourPrimary: '#43a047', colourSecondary: '#1b5e20', colourTertiary: '#0d3d12' },
        resource_blocks: { colourPrimary: '#00acc1', colourSecondary: '#006064', colourTertiary: '#003d3f' },
        control_blocks: { colourPrimary: '#1e88e5', colourSecondary: '#0d47a1', colourTertiary: '#002171' },
        summon_blocks: { colourPrimary: '#8e24aa', colourSecondary: '#4a148c', colourTertiary: '#2a0a48' },
        logic_blocks: { colourPrimary: '#ec407a', colourSecondary: '#c2185b', colourTertiary: '#880e4f' },
      },
      categoryStyles: {
        setup_category: { colour: '#ef5350' },
        event_category: { colour: '#ff9800' },
        combat_category: { colour: '#fdd835' },
        defense_category: { colour: '#66bb6a' },
        resource_category: { colour: '#26c6da' },
        control_category: { colour: '#42a5f5' },
        summon_category: { colour: '#ab47bc' },
        logic_category: { colour: '#ec407a' },
      },
      componentStyles: {
        workspaceBackgroundColour: '#0d1219',
        toolboxBackgroundColour: '#0a0e14',
        toolboxForegroundColour: '#c8d4e0',
        flyoutBackgroundColour: '#141d28',
        flyoutForegroundColour: '#c8d4e0',
        flyoutOpacity: 1,
        scrollbarColour: '#2a3a4a',
        insertionMarkerColour: '#00d4aa',
        insertionMarkerOpacity: 0.5,
        cursorColour: '#00d4aa',
        selectedGlowColour: '#00d4aa',
        gridColour: '#1a2330',
      },
      fontStyle: {
        family: 'Courier New, monospace',
        size: 12,
      },
    })
    
    this.workspace = Blockly.inject(this.$refs.blocklyContainer, {
      toolbox: this.getToolbox(),
      theme: darkTheme,
      scrollbars: true,
      trashcan: false,
      zoom: { controls: false, wheel: true, maxScale: 3, minScale: 0.3, scaleSpeed: 1.2 },
      grid: { spacing: 24, length: 1, colour: '#1a2330', snap: false },
    })

    // ⭐ 锁定工具箱缩放：覆盖 flyout.getFlyoutScale 使其固定为 1.0
    // 默认实现会跟随工作区缩放，导致工具箱积木一起放大/缩小
    const flyout = this.workspace.getFlyout && this.workspace.getFlyout()
    if (flyout) {
      flyout.getFlyoutScale = function() { return 1 }
    }

    this.addDefaultBlocks()
    // 迁移旧版单槽位存档到多槽位格式
    this.migrateLegacySave()
    // 初始化预设存档（标准敌人配置，用于测试和新手教学）
    this.initPresetSaves()
    this.styleFieldRects()
    this.workspace.addChangeListener((event) => {
      this.emitData()
      setTimeout(() => { this.styleFieldRects() }, 0)
      // 监听积木拖拽事件，记录拖拽状态
      if (event.type === Blockly.Events.BLOCK_DRAG) {
        this.isDraggingBlock = event.isStart
      }
    })
    setTimeout(() => this.emitData(), 100)

    // 拖拽积木到垃圾桶时删除
    this.handleDocPointerUp = (e) => {
      if (!this.isDraggingBlock) return
      this.isDraggingBlock = false
      const trashBtn = this.$el.querySelector('.trash-btn')
      if (!trashBtn) return
      trashBtn.classList.remove('drag-over')
      const rect = trashBtn.getBoundingClientRect()
      if (e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const selected = Blockly.common.getSelected()
        if (selected && selected.type) {
          selected.dispose(false, true)
          this.emitData()
        }
      }
    }
    document.addEventListener('pointerup', this.handleDocPointerUp)

    // 拖拽悬停在垃圾桶上时高亮
    this.handleDocPointerMove = (e) => {
      if (!this.isDraggingBlock) return
      const trashBtn = this.$el.querySelector('.trash-btn')
      if (!trashBtn) return
      const rect = trashBtn.getBoundingClientRect()
      const over = e.clientX >= rect.left && e.clientX <= rect.right &&
          e.clientY >= rect.top && e.clientY <= rect.bottom
      if (over) {
        trashBtn.classList.add('drag-over')
      } else {
        trashBtn.classList.remove('drag-over')
      }
    }
    document.addEventListener('pointermove', this.handleDocPointerMove)
    
    // 确保 Blockly 在容器尺寸确定后正确调整大小
    this.$nextTick(() => {
      if (this.workspace) {
        Blockly.svgResize(this.workspace)
      }
    })
    
    // 监听容器尺寸变化
    if (typeof ResizeObserver !== 'undefined' && this.$refs.blocklyContainer) {
      this.resizeObserver = new ResizeObserver(() => {
        if (this.workspace) {
          Blockly.svgResize(this.workspace)
        }
      })
      this.resizeObserver.observe(this.$refs.blocklyContainer)
    }
  },
  beforeUnmount() {
    if (this.handleDocPointerUp) {
      document.removeEventListener('pointerup', this.handleDocPointerUp)
    }
    if (this.handleDocPointerMove) {
      document.removeEventListener('pointermove', this.handleDocPointerMove)
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
    }
    if (this.workspace) {
      this.workspace.dispose()
    }
  },
  methods: {
    registerBlocks() {
      // ============================================================
      // 1. 初始设置（红色 #E53935）
      // ============================================================

      Blockly.Blocks['set_speed_x'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('初始速度 X')
            .appendField(new Blockly.FieldNumber(3, -20, 20, 1), 'SPEED')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('setup_blocks')
        }
      }

      Blockly.Blocks['set_speed_y'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('初始速度 Y')
            .appendField(new Blockly.FieldNumber(-2, -20, 20, 1), 'SPEED')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('setup_blocks')
        }
      }

      Blockly.Blocks['set_attack'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('初始攻击力')
            .appendField(new Blockly.FieldNumber(10, 0, 50, 1), 'ATTACK')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('setup_blocks')
        }
      }

      Blockly.Blocks['set_hp'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('初始血量')
            .appendField(new Blockly.FieldNumber(100, 10, 500, 10), 'HP')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('setup_blocks')
        }
      }

      Blockly.Blocks['set_bounce_angle'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('碰撞反弹角度')
            .appendField(new Blockly.FieldNumber(0, -180, 180, 1), 'ANGLE')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('setup_blocks')
        }
      }

      Blockly.Blocks['set_bounce_speed'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('反弹速度倍率')
            .appendField(new Blockly.FieldNumber(0.8, 0.1, 2.0, 0.1), 'RATIO')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('setup_blocks')
        }
      }

      // ============================================================
      // 2. 事件触发（橙色 #FB8C00）
      // ============================================================

      Blockly.Blocks['on_kill'] = {
        init: function() {
          this.appendDummyInput().appendField('当击杀敌人时')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      Blockly.Blocks['on_damage_taken'] = {
        init: function() {
          this.appendDummyInput().appendField('当受到伤害时')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      Blockly.Blocks['when_hp_below'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('当血量低于')
            .appendField(new Blockly.FieldNumber(30, 10, 50, 5), 'PERCENT')
            .appendField('% 时')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      Blockly.Blocks['nearby_enemy'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('当附近有敌人（范围')
            .appendField(new Blockly.FieldNumber(100, 50, 200, 10), 'RANGE')
            .appendField('）')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      Blockly.Blocks['on_collision'] = {
        init: function() {
          this.appendDummyInput().appendField('当碰撞敌人时')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      Blockly.Blocks['every_seconds'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('每')
            .appendField(new Blockly.FieldNumber(2, 0.5, 10, 0.5), 'SECONDS')
            .appendField('秒执行')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      Blockly.Blocks['on_energy_full'] = {
        init: function() {
          this.appendDummyInput().appendField('当能量满时')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('event_blocks')
        }
      }

      // ============================================================
      // 3. 战斗攻击（黄色 #F9A825）
      // ============================================================

      Blockly.Blocks['shoot_bullet'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：子弹')
          this.appendDummyInput()
            .appendField('速度 X')
            .appendField(new Blockly.FieldNumber(5, -20, 20, 1), 'BULLET_SPEED_X')
          this.appendDummyInput()
            .appendField('速度 Y')
            .appendField(new Blockly.FieldNumber(0, -20, 20, 1), 'BULLET_SPEED_Y')
          this.appendDummyInput()
            .appendField('攻击力')
            .appendField(new Blockly.FieldNumber(5, 1, 30, 1), 'BULLET_ATTACK')
          this.appendDummyInput()
            .appendField('血量')
            .appendField(new Blockly.FieldNumber(30, 5, 100, 5), 'BULLET_HP')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      Blockly.Blocks['aoe_damage'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('范围伤害：造成')
            .appendField(new Blockly.FieldNumber(15, 1, 50, 1), 'DAMAGE')
            .appendField('点伤害 范围')
            .appendField(new Blockly.FieldNumber(80, 30, 200, 10), 'RANGE')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('combat_blocks')
        }
      }

      Blockly.Blocks['damage_target'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('对目标造成')
            .appendField(new Blockly.FieldNumber(10, 1, 50, 1), 'DAMAGE')
            .appendField('点伤害')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('combat_blocks')
        }
      }

      Blockly.Blocks['true_damage'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('真实伤害：对目标造成')
            .appendField(new Blockly.FieldNumber(15, 1, 50, 1), 'DAMAGE')
            .appendField('点（无视护盾）')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('combat_blocks')
        }
      }

      Blockly.Blocks['execute_kill'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('斩杀：目标血量低于')
            .appendField(new Blockly.FieldNumber(30, 5, 60, 5), 'THRESHOLD')
            .appendField('% 时直接击杀')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('combat_blocks')
        }
      }

      Blockly.Blocks['lifesteal'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('吸血：对目标造成')
            .appendField(new Blockly.FieldNumber(10, 1, 50, 1), 'DAMAGE')
            .appendField('点伤害并恢复')
            .appendField(new Blockly.FieldNumber(50, 5, 100, 5), 'PERCENT')
            .appendField('% 血量')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('combat_blocks')
        }
      }

      Blockly.Blocks['chain_lightning'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('连锁闪电：造成')
            .appendField(new Blockly.FieldNumber(12, 1, 40, 1), 'DAMAGE')
            .appendField('点 连锁')
            .appendField(new Blockly.FieldNumber(3, 2, 6, 1), 'CHAINS')
            .appendField('个 范围')
            .appendField(new Blockly.FieldNumber(120, 50, 250, 10), 'RANGE')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('combat_blocks')
        }
      }

      // ============================================================
      // 4. 防御增益（绿色 #43A047）
      // ============================================================

      Blockly.Blocks['heal'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('恢复血量：+')
            .appendField(new Blockly.FieldNumber(20, 1, 100, 1), 'AMOUNT')
            .appendField('点')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['regen'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('持续治疗：每秒恢复')
            .appendField(new Blockly.FieldNumber(5, 1, 30, 1), 'AMOUNT')
            .appendField('点 持续')
            .appendField(new Blockly.FieldNumber(5, 1, 12, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['shield'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('生成护盾：+')
            .appendField(new Blockly.FieldNumber(30, 5, 100, 5), 'AMOUNT')
            .appendField('点 持续')
            .appendField(new Blockly.FieldNumber(4, 1, 10, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['reflect_damage'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('反伤护体：反弹')
            .appendField(new Blockly.FieldNumber(40, 10, 100, 5), 'PERCENT')
            .appendField('% 伤害 持续')
            .appendField(new Blockly.FieldNumber(3, 1, 8, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['raise_defense'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('强化防御：受到伤害-')
            .appendField(new Blockly.FieldNumber(30, 5, 80, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(4, 1, 10, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['invincible'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('无敌：持续')
            .appendField(new Blockly.FieldNumber(2, 0.5, 6, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['buff_attack'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('攻击强化：攻击力+')
            .appendField(new Blockly.FieldNumber(10, 1, 50, 1), 'AMOUNT')
            .appendField(' 持续')
            .appendField(new Blockly.FieldNumber(3, 1, 10, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['buff_speed'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('速度强化：移速+')
            .appendField(new Blockly.FieldNumber(50, 10, 200, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(2, 1, 10, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['berserk'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('狂暴：攻击+')
            .appendField(new Blockly.FieldNumber(40, 10, 100, 5), 'ATK_PERCENT')
            .appendField('% 速度+')
            .appendField(new Blockly.FieldNumber(25, 5, 60, 5), 'SPD_PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(4, 1, 10, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['crit_rate'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('提高暴击率：+')
            .appendField(new Blockly.FieldNumber(30, 5, 80, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(5, 1, 12, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['guaranteed_crit'] = {
        init: function() {
          this.appendDummyInput().appendField('下次攻击必定暴击')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['cooldown_reduction'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('冷却缩减：技能CD-')
            .appendField(new Blockly.FieldNumber(30, 10, 70, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(5, 1, 12, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['dash'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('冲刺：速度提升')
            .appendField(new Blockly.FieldNumber(150, 50, 300, 10), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(0.8, 0.3, 3, 0.1), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['blink'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('闪现：向前瞬移')
            .appendField(new Blockly.FieldNumber(80, 30, 200, 10), 'DISTANCE')
            .appendField('像素')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      Blockly.Blocks['path_cruise'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('路径巡航：模式')
          this.appendDummyInput()
            .appendField(new Blockly.FieldDropdown([
              ['圆形', 'circle'],
              ['8字形', 'figure8'],
              ['之字形', 'zigzag']
            ]), 'PATTERN')
          this.appendDummyInput()
            .appendField('幅度')
            .appendField(new Blockly.FieldNumber(80, 30, 200, 10), 'AMPLITUDE')
          this.appendDummyInput()
            .appendField('速度')
            .appendField(new Blockly.FieldNumber(2, 0.5, 5, 0.5), 'SPEED')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(5, 1, 15, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('defense_blocks')
        }
      }

      // ============================================================
      // 5. 控制减益（蓝色 #1E88E5）
      // ============================================================

      Blockly.Blocks['poison'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('中毒：每秒造成')
            .appendField(new Blockly.FieldNumber(5, 1, 30, 1), 'DAMAGE')
            .appendField('点伤害 持续')
            .appendField(new Blockly.FieldNumber(3, 1, 10, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['freeze'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('冰冻：减速')
            .appendField(new Blockly.FieldNumber(50, 10, 90, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(2, 1, 8, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['stun_target'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('眩晕目标：持续')
            .appendField(new Blockly.FieldNumber(1.5, 0.5, 4, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['fear_target'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('恐惧目标：使其逃跑 持续')
            .appendField(new Blockly.FieldNumber(2, 0.5, 5, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['knockback'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('击退：推力')
            .appendField(new Blockly.FieldNumber(15, 5, 40, 1), 'FORCE')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['pull_target'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('牵引：拉力')
            .appendField(new Blockly.FieldNumber(12, 3, 30, 1), 'FORCE')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['chain_bind'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('锁链束缚：每秒')
            .appendField(new Blockly.FieldNumber(5, 1, 20, 1), 'DAMAGE')
            .appendField('伤害 持续')
            .appendField(new Blockly.FieldNumber(2.5, 1, 6, 0.5), 'DURATION')
            .appendField('秒 最远距离')
            .appendField(new Blockly.FieldNumber(150, 80, 300, 10), 'MAX_DIST')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['sticky_target'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('粘粘：减速')
            .appendField(new Blockly.FieldNumber(70, 30, 95, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(2, 0.5, 6, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['mark_target'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('标记目标：受到伤害+')
            .appendField(new Blockly.FieldNumber(30, 5, 80, 5), 'PERCENT')
            .appendField('% 持续')
            .appendField(new Blockly.FieldNumber(3, 1, 8, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['tornado'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('召唤旋风：每秒')
            .appendField(new Blockly.FieldNumber(10, 2, 40, 1), 'DAMAGE')
            .appendField('伤害 持续')
            .appendField(new Blockly.FieldNumber(4, 1, 10, 0.5), 'DURATION')
            .appendField('秒 半径')
            .appendField(new Blockly.FieldNumber(60, 30, 150, 10), 'RADIUS')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      Blockly.Blocks['leave_trail'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('留下痕迹：每秒')
            .appendField(new Blockly.FieldNumber(8, 1, 30, 1), 'DAMAGE')
            .appendField('伤害 持续')
            .appendField(new Blockly.FieldNumber(3, 1, 8, 0.5), 'DURATION')
            .appendField('秒 半径')
            .appendField(new Blockly.FieldNumber(40, 20, 100, 5), 'RADIUS')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('control_blocks')
        }
      }

      // ============================================================
      // 6. 召唤单位（紫色 #8E24AA）
      // ============================================================

      Blockly.Blocks['summon_turret'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：固定炮塔')
          this.appendDummyInput()
            .appendField('攻击力')
            .appendField(new Blockly.FieldNumber(8, 2, 30, 1), 'ATTACK')
          this.appendDummyInput()
            .appendField('血量')
            .appendField(new Blockly.FieldNumber(30, 10, 80, 5), 'HP')
          this.appendDummyInput()
            .appendField('攻击范围')
            .appendField(new Blockly.FieldNumber(120, 60, 250, 10), 'RANGE')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(6, 2, 15, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      Blockly.Blocks['summon_warrior'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：独立战士')
          this.appendDummyInput()
            .appendField('攻击力')
            .appendField(new Blockly.FieldNumber(10, 3, 30, 1), 'ATTACK')
          this.appendDummyInput()
            .appendField('血量')
            .appendField(new Blockly.FieldNumber(50, 20, 120, 5), 'HP')
          this.appendDummyInput()
            .appendField('移速')
            .appendField(new Blockly.FieldNumber(2, 1, 5, 0.5), 'SPEED')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(8, 3, 20, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      Blockly.Blocks['summon_follower'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：护卫分身')
          this.appendDummyInput()
            .appendField('攻击力')
            .appendField(new Blockly.FieldNumber(6, 2, 20, 1), 'ATTACK')
          this.appendDummyInput()
            .appendField('血量')
            .appendField(new Blockly.FieldNumber(25, 10, 60, 5), 'HP')
          this.appendDummyInput()
            .appendField('跟随距离')
            .appendField(new Blockly.FieldNumber(40, 20, 100, 5), 'FOLLOW_DIST')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(7, 2, 15, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      Blockly.Blocks['summon_chaser'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：追击者')
          this.appendDummyInput()
            .appendField('攻击力')
            .appendField(new Blockly.FieldNumber(12, 4, 35, 1), 'ATTACK')
          this.appendDummyInput()
            .appendField('血量')
            .appendField(new Blockly.FieldNumber(20, 10, 50, 5), 'HP')
          this.appendDummyInput()
            .appendField('追击速度')
            .appendField(new Blockly.FieldNumber(4, 2, 8, 0.5), 'SPEED')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(5, 2, 12, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      Blockly.Blocks['summon_trap'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：陷阱')
          this.appendDummyInput()
            .appendField('爆炸伤害')
            .appendField(new Blockly.FieldNumber(25, 10, 60, 5), 'DAMAGE')
          this.appendDummyInput()
            .appendField('触发范围')
            .appendField(new Blockly.FieldNumber(50, 30, 100, 5), 'TRIGGER_RANGE')
          this.appendDummyInput()
            .appendField('爆炸范围')
            .appendField(new Blockly.FieldNumber(70, 40, 150, 10), 'EXPLOSION_RANGE')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(10, 3, 20, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      Blockly.Blocks['summon_growing'] = {
        init: function() {
          this.appendDummyInput().appendField('召唤：成长体')
          this.appendDummyInput()
            .appendField('初始攻击')
            .appendField(new Blockly.FieldNumber(3, 1, 10, 1), 'BASE_ATK')
          this.appendDummyInput()
            .appendField('初始血量')
            .appendField(new Blockly.FieldNumber(15, 5, 40, 5), 'BASE_HP')
          this.appendDummyInput()
            .appendField('每2秒增长')
            .appendField(new Blockly.FieldNumber(2, 1, 8, 1), 'GROWTH')
          this.appendDummyInput()
            .appendField('持续')
            .appendField(new Blockly.FieldNumber(10, 4, 20, 0.5), 'DURATION')
            .appendField('秒')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('summon_blocks')
        }
      }

      // ============================================================
      // 7. 资源成长（青色 #00ACC1）
      // ============================================================

      Blockly.Blocks['gain_energy'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('获得能量：+')
            .appendField(new Blockly.FieldNumber(20, 5, 50, 5), 'AMOUNT')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('resource_blocks')
        }
      }

      Blockly.Blocks['reset_skills'] = {
        init: function() {
          this.appendDummyInput().appendField('重置技能冷却')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('resource_blocks')
        }
      }

      Blockly.Blocks['permanent_growth'] = {
        init: function() {
          this.appendDummyInput().appendField('永久成长')
          this.appendDummyInput()
            .appendField('攻击 +')
            .appendField(new Blockly.FieldNumber(3, 1, 15, 1), 'ATK_GAIN')
          this.appendDummyInput()
            .appendField('最大血量 +')
            .appendField(new Blockly.FieldNumber(10, 5, 50, 5), 'HP_GAIN')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('resource_blocks')
        }
      }

      Blockly.Blocks['gain_resource'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('获得资源：')
            .appendField(new Blockly.FieldTextInput('金币'), 'NAME')
            .appendField('+')
            .appendField(new Blockly.FieldNumber(10, 1, 100, 1), 'AMOUNT')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('resource_blocks')
        }
      }

      Blockly.Blocks['spend_energy'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('消耗能量：')
            .appendField(new Blockly.FieldNumber(30, 10, 100, 5), 'COST')
            .appendField('点 执行')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('resource_blocks')
        }
      }

      // ============================================================
      // 8. 逻辑变量（粉色 #D81B60）
      // ============================================================

      Blockly.Blocks['probability'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('随机')
            .appendField(new Blockly.FieldNumber(50, 1, 99, 1), 'PROB')
            .appendField('% 概率执行')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }

      Blockly.Blocks['repeat'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('重复')
            .appendField(new Blockly.FieldNumber(3, 1, 10, 1), 'COUNT')
            .appendField('次')
          this.appendStatementInput('DO').setCheck(null)
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }

      Blockly.Blocks['set_variable'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('设置变量')
            .appendField(new Blockly.FieldDropdown([
              ['攻击力加成', 'atk_bonus'],
              ['速度加成', 'speed_bonus'],
              ['随机伤害', 'random_dmg'],
              ['自定义变量1', 'var1'],
              ['自定义变量2', 'var2']
            ]), 'VAR_NAME')
            .appendField('为')
            .appendField(new Blockly.FieldNumber(0, -100, 100, 1), 'VALUE')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }

      Blockly.Blocks['modify_variable'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('改变变量')
            .appendField(new Blockly.FieldDropdown([
              ['攻击力加成', 'atk_bonus'],
              ['速度加成', 'speed_bonus'],
              ['随机伤害', 'random_dmg'],
              ['自定义变量1', 'var1'],
              ['自定义变量2', 'var2']
            ]), 'VAR_NAME')
            .appendField('加/减')
            .appendField(new Blockly.FieldNumber(1, -50, 50, 1), 'DELTA')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }

      Blockly.Blocks['random_int'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('随机整数 从')
            .appendField(new Blockly.FieldNumber(1, -100, 100, 1), 'MIN')
            .appendField('到')
            .appendField(new Blockly.FieldNumber(10, -100, 100, 1), 'MAX')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }

      Blockly.Blocks['random_float'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('随机小数 从')
            .appendField(new Blockly.FieldNumber(0, -100, 100, 0.1), 'MIN')
            .appendField('到')
            .appendField(new Blockly.FieldNumber(1, -100, 100, 0.1), 'MAX')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }

      Blockly.Blocks['use_random_as_value'] = {
        init: function() {
          this.appendDummyInput()
            .appendField('用随机值设置变量')
            .appendField(new Blockly.FieldDropdown([
              ['攻击力加成', 'atk_bonus'],
              ['速度加成', 'speed_bonus'],
              ['随机伤害', 'random_dmg'],
              ['自定义变量1', 'var1'],
              ['自定义变量2', 'var2']
            ]), 'VAR_NAME')
          this.appendDummyInput()
            .appendField('最小值')
            .appendField(new Blockly.FieldNumber(1, -100, 100, 1), 'MIN')
          this.appendDummyInput()
            .appendField('最大值')
            .appendField(new Blockly.FieldNumber(20, 0, 100, 1), 'MAX')
          this.setPreviousStatement(true, null)
          this.setNextStatement(true, null)
          this.setStyle('logic_blocks')
        }
      }
    },

    getToolbox() {
      return `
        <xml>
          <category name="初始设置" categorystyle="setup_category">
            <block type="set_speed_x"></block>
            <block type="set_speed_y"></block>
            <block type="set_attack"></block>
            <block type="set_hp"></block>
            <block type="set_bounce_angle"></block>
            <block type="set_bounce_speed"></block>
          </category>
          
          <category name="事件触发" categorystyle="event_category">
            <block type="on_kill"></block>
            <block type="on_damage_taken"></block>
            <block type="when_hp_below"></block>
            <block type="nearby_enemy"></block>
            <block type="on_collision"></block>
            <block type="every_seconds"></block>
            <block type="on_energy_full"></block>
          </category>
          
          <category name="战斗攻击" categorystyle="combat_category">
            <block type="aoe_damage"></block>
            <block type="damage_target"></block>
            <block type="true_damage"></block>
            <block type="execute_kill"></block>
            <block type="lifesteal"></block>
            <block type="chain_lightning"></block>
          </category>
          
          <category name="防御增益" categorystyle="defense_category">
            <block type="heal"></block>
            <block type="regen"></block>
            <block type="shield"></block>
            <block type="reflect_damage"></block>
            <block type="raise_defense"></block>
            <block type="invincible"></block>
            <block type="buff_attack"></block>
            <block type="buff_speed"></block>
            <block type="berserk"></block>
            <block type="crit_rate"></block>
            <block type="guaranteed_crit"></block>
            <block type="cooldown_reduction"></block>
            <block type="dash"></block>
            <block type="blink"></block>
            <block type="path_cruise"></block>
          </category>
          
          <category name="资源成长" categorystyle="resource_category">
            <block type="gain_energy"></block>
            <block type="spend_energy"></block>
            <block type="reset_skills"></block>
            <block type="permanent_growth"></block>
            <block type="gain_resource"></block>
          </category>
          
          <category name="控制减益" categorystyle="control_category">
            <block type="poison"></block>
            <block type="freeze"></block>
            <block type="stun_target"></block>
            <block type="fear_target"></block>
            <block type="knockback"></block>
            <block type="pull_target"></block>
            <block type="chain_bind"></block>
            <block type="sticky_target"></block>
            <block type="mark_target"></block>
            <block type="tornado"></block>
            <block type="leave_trail"></block>
          </category>
          
          <category name="召唤单位" categorystyle="summon_category">
            <block type="shoot_bullet"></block>
            <block type="summon_turret"></block>
            <block type="summon_warrior"></block>
            <block type="summon_follower"></block>
            <block type="summon_chaser"></block>
            <block type="summon_trap"></block>
            <block type="summon_growing"></block>
          </category>
          
          <category name="逻辑变量" categorystyle="logic_category">
            <block type="probability"></block>
            <block type="repeat"></block>
            <block type="set_variable"></block>
            <block type="modify_variable"></block>
            <block type="random_int"></block>
            <block type="random_float"></block>
            <block type="use_random_as_value"></block>
          </category>
        </xml>
      `
    },

    addDefaultBlocks() {
      try {
        // 初始设置默认块
        const bx = this.workspace.newBlock('set_speed_x')
        bx.setFieldValue(3, 'SPEED')
        bx.initSvg()
        bx.render()
        bx.moveBy(30, 30)

        const by = this.workspace.newBlock('set_speed_y')
        by.setFieldValue(-2, 'SPEED')
        by.initSvg()
        by.render()
        by.moveBy(30, 100)

        const ba = this.workspace.newBlock('set_attack')
        ba.setFieldValue(10, 'ATTACK')
        ba.initSvg()
        ba.render()
        ba.moveBy(30, 170)

        const bh = this.workspace.newBlock('set_hp')
        bh.setFieldValue(100, 'HP')
        bh.initSvg()
        bh.render()
        bh.moveBy(30, 240)

        const bang = this.workspace.newBlock('set_bounce_angle')
        bang.setFieldValue(0, 'ANGLE')
        bang.initSvg()
        bang.render()
        bang.moveBy(30, 310)

        const bs = this.workspace.newBlock('set_bounce_speed')
        bs.setFieldValue(0.8, 'RATIO')
        bs.initSvg()
        bs.render()
        bs.moveBy(30, 380)

      } catch(e) {
        console.warn('添加默认积木时出错:', e)
      }
    },

    getBlockValue(type, field, def) {
      const blocks = this.workspace.getAllBlocks(false)
      let result = def
      for (let i = 0; i < blocks.length; i++) {
        if (blocks[i].type === type) {
          try {
            const val = blocks[i].getFieldValue(field)
            const parsed = parseFloat(val)
            if (!isNaN(parsed)) {
              result = parsed
            }
          } catch(e) {
            console.warn('getBlockValue 解析错误:', e)
          }
        }
      }
      return result
    },

    // 获取指定类型的所有积木块
    getBlocks(type) {
      const blocks = this.workspace.getAllBlocks(false)
      const result = []
      for (let i = 0; i < blocks.length; i++) {
        if (blocks[i].type === type) {
          result.push(blocks[i])
        }
      }
      return result
    },

    getNestedBlocks(block, fieldName) {
      const input = block.getInput(fieldName)
      if (!input) return []
      const connection = input.connection
      if (!connection) return []
      const target = connection.targetBlock()
      if (!target) return []
      
      const result = []
      let current = target
      while (current) {
        const actionData = this.getActionData(current)
        
        if (current.type === 'probability' || current.type === 'repeat' || current.type === 'spend_energy') {
          const nestedActions = this.getNestedBlocks(current, 'DO')
          actionData.nestedActions = nestedActions
        }
        
        result.push(actionData)
        const next = current.nextConnection
        if (next) {
          current = next.targetBlock()
        } else {
          current = null
        }
      }
      return result
    },

    emitData() {
      try {
        const data = this._extractPlayerData()
        this.$emit('update-data', data)
      } catch (e) {
        console.error('emitData 错误:', e)
      }
    },

    // 从当前 workspace 提取玩家数据
    _extractPlayerData() {
      return {
        speedX: this.getBlockValue('set_speed_x', 'SPEED', 0),
        speedY: this.getBlockValue('set_speed_y', 'SPEED', 0),
        attack: this.getBlockValue('set_attack', 'ATTACK', 10),
        hp: this.getBlockValue('set_hp', 'HP', 100),
        bounceAngle: this.getBlockValue('set_bounce_angle', 'ANGLE', 0),
        bounceSpeed: this.getBlockValue('set_bounce_speed', 'RATIO', 0.8),
        
        everySecondsActions: this.getBlocks('every_seconds').map(b => ({
          interval: this.getBlockValueFromBlock(b, 'SECONDS', 2),
          actions: this.getNestedBlocks(b, 'DO')
        })),
        
        onKillActions: this.getBlocks('on_kill').map(b => ({
          actions: this.getNestedBlocks(b, 'DO')
        })),
        onDamageTakenActions: this.getBlocks('on_damage_taken').map(b => ({
          actions: this.getNestedBlocks(b, 'DO')
        })),
        whenHpBelowActions: this.getBlocks('when_hp_below').map(b => ({
          percent: this.getBlockValueFromBlock(b, 'PERCENT', 30),
          actions: this.getNestedBlocks(b, 'DO')
        })),
        nearbyEnemyActions: this.getBlocks('nearby_enemy').map(b => ({
          range: this.getBlockValueFromBlock(b, 'RANGE', 100),
          actions: this.getNestedBlocks(b, 'DO')
        })),
        onCollisionActions: this.getBlocks('on_collision').map(b => ({
          actions: this.getNestedBlocks(b, 'DO')
        })),
        onEnergyFullActions: this.getBlocks('on_energy_full').map(b => ({
          actions: this.getNestedBlocks(b, 'DO')
        }))
      }
    },

    // 从指定积木获取值
    getBlockValueFromBlock(block, field, def) {
      try {
        const val = block.getFieldValue(field)
        return parseFloat(val) || def
      } catch(e) {
        return def
      }
    },

    // 获取动作积木的类型和参数
    getActionData(block) {
      const type = block.type
      const data = { type }
      
      switch(type) {
        case 'heal':
          data.amount = this.getBlockValueFromBlock(block, 'AMOUNT', 20)
          break
        case 'buff_attack':
          data.amount = this.getBlockValueFromBlock(block, 'AMOUNT', 10)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 3)
          break
        case 'buff_speed':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 50)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 2)
          break
        case 'aoe_damage':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 15)
          data.range = this.getBlockValueFromBlock(block, 'RANGE', 80)
          break
        case 'damage_target':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 10)
          break
        case 'lifesteal':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 10)
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 50)
          break
        case 'poison':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 5)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 3)
          break
        case 'freeze':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 50)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 2)
          break
        case 'true_damage':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 15)
          break
        case 'shield':
          data.amount = this.getBlockValueFromBlock(block, 'AMOUNT', 30)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 4)
          break
        case 'reflect_damage':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 40)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 3)
          break
        case 'dash':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 150)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 0.8)
          break
        case 'blink':
          data.distance = this.getBlockValueFromBlock(block, 'DISTANCE', 80)
          break
        case 'leave_trail':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 8)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 3)
          data.radius = this.getBlockValueFromBlock(block, 'RADIUS', 40)
          break
        case 'sticky_target':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 70)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 2)
          break
        case 'knockback':
          data.force = this.getBlockValueFromBlock(block, 'FORCE', 15)
          break
        case 'pull_target':
          data.force = this.getBlockValueFromBlock(block, 'FORCE', 12)
          break
        case 'chain_bind':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 5)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 2.5)
          data.maxDist = this.getBlockValueFromBlock(block, 'MAX_DIST', 150)
          break
        case 'tornado':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 10)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 4)
          data.radius = this.getBlockValueFromBlock(block, 'RADIUS', 60)
          break
        case 'invincible':
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 2)
          break
        case 'berserk':
          data.atkPercent = this.getBlockValueFromBlock(block, 'ATK_PERCENT', 40)
          data.spdPercent = this.getBlockValueFromBlock(block, 'SPD_PERCENT', 25)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 4)
          break
        case 'raise_defense':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 30)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 4)
          break
        case 'regen':
          data.amount = this.getBlockValueFromBlock(block, 'AMOUNT', 5)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 5)
          break
        case 'crit_rate':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 30)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 5)
          break
        case 'guaranteed_crit':
          break
        case 'cooldown_reduction':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 30)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 5)
          break
        case 'stun_target':
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 1.5)
          break
        case 'fear_target':
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 2)
          break
        case 'path_cruise':
          data.pattern = this.getBlockValueFromBlock(block, 'PATTERN', 'circle')
          data.amplitude = this.getBlockValueFromBlock(block, 'AMPLITUDE', 80)
          data.speed = this.getBlockValueFromBlock(block, 'SPEED', 2)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 5)
          break
        case 'summon_turret':
          data.attack = this.getBlockValueFromBlock(block, 'ATTACK', 8)
          data.hp = this.getBlockValueFromBlock(block, 'HP', 30)
          data.range = this.getBlockValueFromBlock(block, 'RANGE', 120)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 6)
          break
        case 'summon_warrior':
          data.attack = this.getBlockValueFromBlock(block, 'ATTACK', 10)
          data.hp = this.getBlockValueFromBlock(block, 'HP', 50)
          data.speed = this.getBlockValueFromBlock(block, 'SPEED', 2)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 8)
          break
        case 'summon_follower':
          data.attack = this.getBlockValueFromBlock(block, 'ATTACK', 6)
          data.hp = this.getBlockValueFromBlock(block, 'HP', 25)
          data.followDist = this.getBlockValueFromBlock(block, 'FOLLOW_DIST', 40)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 7)
          break
        case 'summon_chaser':
          data.attack = this.getBlockValueFromBlock(block, 'ATTACK', 12)
          data.hp = this.getBlockValueFromBlock(block, 'HP', 20)
          data.speed = this.getBlockValueFromBlock(block, 'SPEED', 4)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 5)
          break
        case 'summon_trap':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 25)
          data.triggerRange = this.getBlockValueFromBlock(block, 'TRIGGER_RANGE', 50)
          data.explosionRange = this.getBlockValueFromBlock(block, 'EXPLOSION_RANGE', 70)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 10)
          break
        case 'summon_growing':
          data.baseAtk = this.getBlockValueFromBlock(block, 'BASE_ATK', 3)
          data.baseHp = this.getBlockValueFromBlock(block, 'BASE_HP', 15)
          data.growth = this.getBlockValueFromBlock(block, 'GROWTH', 2)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 10)
          break
        case 'gain_energy':
          data.amount = this.getBlockValueFromBlock(block, 'AMOUNT', 20)
          break
        case 'reset_skills':
          break
        case 'permanent_growth':
          data.atkGain = this.getBlockValueFromBlock(block, 'ATK_GAIN', 3)
          data.hpGain = this.getBlockValueFromBlock(block, 'HP_GAIN', 10)
          break
        case 'gain_resource':
          try { data.name = block.getFieldValue('NAME') || '金币' } catch(e) { data.name = '金币' }
          data.amount = this.getBlockValueFromBlock(block, 'AMOUNT', 10)
          break
        case 'spend_energy':
          data.cost = this.getBlockValueFromBlock(block, 'COST', 30)
          break
        case 'execute_kill':
          data.threshold = this.getBlockValueFromBlock(block, 'THRESHOLD', 30)
          break
        case 'chain_lightning':
          data.damage = this.getBlockValueFromBlock(block, 'DAMAGE', 12)
          data.chains = this.getBlockValueFromBlock(block, 'CHAINS', 3)
          data.range = this.getBlockValueFromBlock(block, 'RANGE', 120)
          break
        case 'mark_target':
          data.percent = this.getBlockValueFromBlock(block, 'PERCENT', 30)
          data.duration = this.getBlockValueFromBlock(block, 'DURATION', 3)
          break
        case 'probability':
          data.prob = this.getBlockValueFromBlock(block, 'PROB', 50)
          break
        case 'repeat':
          data.count = this.getBlockValueFromBlock(block, 'COUNT', 3)
          break
        case 'shoot_bullet':
          data.speedX = this.getBlockValueFromBlock(block, 'BULLET_SPEED_X', 5)
          data.speedY = this.getBlockValueFromBlock(block, 'BULLET_SPEED_Y', 0)
          data.attack = this.getBlockValueFromBlock(block, 'BULLET_ATTACK', 5)
          data.hp = this.getBlockValueFromBlock(block, 'BULLET_HP', 30)
          break
        case 'set_variable':
          data.varName = block.getFieldValue('VAR_NAME')
          data.value = this.getBlockValueFromBlock(block, 'VALUE', 0)
          break
        case 'modify_variable':
          data.varName = block.getFieldValue('VAR_NAME')
          data.delta = this.getBlockValueFromBlock(block, 'DELTA', 1)
          break
        case 'random_int':
          data.min = this.getBlockValueFromBlock(block, 'MIN', 1)
          data.max = this.getBlockValueFromBlock(block, 'MAX', 10)
          break
        case 'random_float':
          data.min = this.getBlockValueFromBlock(block, 'MIN', 0)
          data.max = this.getBlockValueFromBlock(block, 'MAX', 1)
          break
        case 'use_random_as_value':
          data.target = block.getFieldValue('TARGET')
          data.min = this.getBlockValueFromBlock(block, 'MIN', 5)
          data.max = this.getBlockValueFromBlock(block, 'MAX', 20)
          break
      }
      
      return data
    },

    injectDarkTheme() {
      if (document.getElementById('blockly-dark-theme')) return
      const style = document.createElement('style')
      style.id = 'blockly-dark-theme'
      style.textContent = `
        /* Blockly v13 工具箱深色主题 */
        .blocklyToolboxDiv {
          background-color: #0a0e14 !important;
          color: #c8d4e0 !important;
          border-right: 1px solid #2a3a4a !important;
          font-family: 'Courier New', monospace !important;
          position: relative !important;
          transition: transform 0.25s ease, opacity 0.25s ease !important;
          transform-origin: left center !important;
        }
        .blocklyToolboxDiv.ark-collapsed {
          transform: translateX(-100%) !important;
          opacity: 0 !important;
          pointer-events: none !important;
          width: 0 !important;
          min-width: 0 !important;
          border-right: none !important;
        }
        /* 工具箱分类 - 与色环呼应的文字颜色 */
        .blocklyToolboxDiv .blocklyTreeRow {
          color: #c8d4e0 !important;
          font-family: 'Courier New', monospace !important;
          font-size: 12px !important;
          letter-spacing: 1px !important;
          padding: 6px 12px !important;
          margin: 0 !important;
          border-left: 3px solid transparent !important;
          transition: all 0.2s ease !important;
        }
        .blocklyToolboxDiv .blocklyTreeRow:hover {
          background-color: #141d28 !important;
        }
        .blocklyToolboxDiv .blocklyTreeSelected {
          background-color: rgba(0, 212, 170, 0.08) !important;
          border-left-color: currentColor !important;
          font-weight: bold !important;
        }
        /* 每一行分类用彩虹色 - 按从上到下顺序 */
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(1) { color: #ef5350 !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(2) { color: #fb8c00 !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(3) { color: #ffb300 !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(4) { color: #66bb6a !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(5) { color: #26c6da !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(6) { color: #42a5f5 !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(7) { color: #ab47bc !important; }
        .blocklyToolboxDiv .blocklyTreeRow:nth-child(8) { color: #ec407a !important; }
        .blocklyToolboxDiv .blocklyTreeIcon { opacity: 0.6 !important; }
        
        /* Flyout 面板 */
        .blocklyFlyoutBackground {
          fill: #141d28 !important;
          fill-opacity: 1 !important;
        }
        
        /* 工作区背景 */
        .blocklyMainBackground {
          fill: #0d1219 !important;
          stroke: #2a3a4a !important;
          stroke-width: 1 !important;
        }
        .blocklySvg {
          background-color: #0d1219 !important;
        }
        
        /* 滚动条 */
        .blocklyScrollbarHandle {
          fill: #3a4a5a !important;
        }
        .blocklyScrollbarBackground {
          fill: #0a0e14 !important;
          fill-opacity: 0.5 !important;
        }
        
        /* 缩放控件 - 科技风深色背景 */
        .blocklyZoom > g > rect, .blocklyZoom > rect {
          fill: #0d1219 !important;
          stroke: #2a3a4a !important;
          stroke-width: 1 !important;
          transition: all 0.2s !important;
        }
        .blocklyZoom > g:hover > rect, .blocklyZoom > rect:hover {
          fill: #141d28 !important;
          stroke: #00d4aa !important;
          filter: drop-shadow(0 0 4px rgba(0, 212, 170, 0.4)) !important;
        }

        /* 积木文字 */
        .blocklyText {
          font-family: 'Courier New', monospace !important;
          font-size: 12px !important;
          fill: #ffffff !important;
        }
        .blocklyNonEditableText text, .blocklyEditableText text {
          fill: #ffffff !important;
        }
        
        /* 字段输入框 - 完全透明透出积木色 */
        .blocklyEditableText > rect,
        .blocklyNonEditableText > rect,
        .blocklyFieldRect,
        .blocklyFieldRectDark,
        .blocklyFieldInput > rect,
        .blocklyFieldNumber > rect,
        .blocklyEditableRect,
        rect.blocklyFieldRect,
        g.blocklyEditableText rect,
        g.blocklyNonEditableText rect {
          fill: rgba(255, 255, 255, 0.08) !important;
          fill-opacity: 1 !important;
          stroke: rgba(255, 255, 255, 0.25) !important;
          stroke-width: 1px !important;
          stroke-opacity: 1 !important;
          rx: 3px !important;
          ry: 3px !important;
        }
        /* 字段文字 - 白色清晰 */
        .blocklyFieldRect + text,
        .blocklyFieldInput text,
        .blocklyFieldNumber text,
        .blocklyEditableText text,
        .blocklyNonEditableText text,
        .blocklyText {
          fill: #ffffff !important;
          font-family: 'Courier New', monospace !important;
          font-weight: 600 !important;
        }
        
        /* 网格 */
        .blocklyBlockCanvas {
          fill: none !important;
        }
      `
      document.head.appendChild(style)
    },

    styleFieldRects() {
      const svgRoot = this.$refs.blocklyContainer.querySelector('svg.blocklySvg')
      if (!svgRoot) return
      const blocks = svgRoot.querySelectorAll('.blocklyRenderedBlock')
      blocks.forEach(block => {
        const texts = block.querySelectorAll('text')
        texts.forEach(text => {
          const prev = text.previousElementSibling
          if (prev && prev.tagName === 'rect') {
            prev.setAttribute('fill', 'rgba(255, 255, 255, 0.1)')
            prev.setAttribute('stroke', 'rgba(255, 255, 255, 0.2)')
            prev.setAttribute('stroke-width', '1')
            prev.setAttribute('rx', '3')
            prev.setAttribute('ry', '3')
          }
        })
      })
    },

    toggleToolbox() {
      this.toolboxCollapsed = !this.toolboxCollapsed
      const container = this.$refs.blocklyContainer

      if (this.toolboxCollapsed) {
        container.classList.add('ark-toolbox-collapsed')
      } else {
        container.classList.remove('ark-toolbox-collapsed')
      }

      setTimeout(() => {
        if (this.workspace) {
          Blockly.svgResize(this.workspace)
        }
      }, 50)
    },

    zoomIn() {
      if (this.workspace) this.workspace.zoomCenter(1)
    },
    zoomOut() {
      if (this.workspace) this.workspace.zoomCenter(-1)
    },
    zoomReset() {
      if (this.workspace) {
        this.workspace.setScale(1)
        this.workspace.scrollCenter()
      }
    },

    clearWorkspace() {
      if (this.workspace && this.workspace.getAllBlocks(false).length > 0) {
        this.workspace.clear()
        this.emitData()
      }
    },

    // ⭐ 多槽位存储：所有命名配置统一存于 ballBrawlSaves（JSON: { name: xmlText }）
    _getSavesMap() {
      try {
        const raw = localStorage.getItem('ballBrawlSaves')
        if (!raw) return {}
        const parsed = JSON.parse(raw)
        return (parsed && typeof parsed === 'object') ? parsed : {}
      } catch (e) {
        console.error('读取存档列表失败:', e)
        return {}
      }
    },
    _setSavesMap(map) {
      try {
        localStorage.setItem('ballBrawlSaves', JSON.stringify(map))
        return true
      } catch (e) {
        console.error('写入存档失败:', e)
        return false
      }
    },

    // 返回 [{ name, savedAt }] 列表，按时间倒序
    getSavedList() {
      const map = this._getSavesMap()
      return Object.keys(map)
        .map(name => {
          const entry = map[name]
          // 兼容两种存储格式：纯字符串 xml 或 { xml, savedAt }
          const xml = typeof entry === 'string' ? entry : (entry && entry.xml)
          const savedAt = (entry && entry.savedAt) || ''
          return { name, xml, savedAt }
        })
        .filter(item => item.xml)
        .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
    },

    // 保存当前工作区到命名槽位（重名则覆盖）
    saveToLocal(name) {
      name = (name || '').trim()
      if (!name) {
        return { ok: false, msg: '请输入配置名称' }
      }
      try {
        const xml = Blockly.Xml.workspaceToDom(this.workspace)
        const xmlText = Blockly.Xml.domToText(xml)
        const playerData = this._extractPlayerData()
        const map = this._getSavesMap()
        map[name] = { xml: xmlText, playerData, savedAt: new Date().toISOString() }
        const ok = this._setSavesMap(map)
        return ok
          ? { ok: true, msg: '已保存配置：' + name }
          : { ok: false, msg: '保存失败：写入本地存储出错' }
      } catch (e) {
        console.error('保存失败:', e)
        return { ok: false, msg: '保存失败：' + (e.message || '未知错误') }
      }
    },

    // 加载指定名称的配置
    loadFromLocal(name) {
      name = (name || '').trim()
      if (!name) {
        return { ok: false, msg: '请选择要加载的配置' }
      }
      const map = this._getSavesMap()
      const entry = map[name]
      if (!entry) {
        return { ok: false, msg: '未找到配置：' + name }
      }
      const xmlText = typeof entry === 'string' ? entry : entry.xml
      if (!xmlText) {
        return { ok: false, msg: '配置内容为空：' + name }
      }
      try {
        this.workspace.clear()
        const xml = Blockly.utils.xml.textToDom(xmlText)
        Blockly.Xml.domToWorkspace(xml, this.workspace)
        setTimeout(() => { this.emitData() }, 100)
        return { ok: true, msg: '已加载配置：' + name }
      } catch (e) {
        console.error('加载失败:', e)
        return { ok: false, msg: '加载失败：' + (e.message || '未知错误') }
      }
    },

    // 删除指定名称的配置
    deleteSaved(name) {
      name = (name || '').trim()
      if (!name) return { ok: false, msg: '无效的配置名' }
      const map = this._getSavesMap()
      if (!map[name]) return { ok: false, msg: '未找到配置：' + name }
      delete map[name]
      this._setSavesMap(map)
      return { ok: true, msg: '已删除配置：' + name }
    },

    // 获取指定保存配置的解析数据
    getSavedData(name) {
      name = (name || '').trim()
      if (!name) return null
      const map = this._getSavesMap()
      const entry = map[name]
      if (!entry) return null
      // 新版格式：保存时已存 playerData
      if (entry.playerData) {
        return JSON.parse(JSON.stringify(entry.playerData))
      }
      // 旧版格式：只有 xml，加载到临时 workspace 解析
      const xmlText = typeof entry === 'string' ? entry : entry.xml
      if (!xmlText) return null
      try {
        const currentXml = Blockly.Xml.workspaceToDom(this.workspace)
        const currentXmlText = Blockly.Xml.domToText(currentXml)
        this.workspace.clear()
        const xml = Blockly.utils.xml.textToDom(xmlText)
        Blockly.Xml.domToWorkspace(xml, this.workspace)
        const data = this._extractPlayerData()
        this.workspace.clear()
        const restoreXml = Blockly.utils.xml.textToDom(currentXmlText)
        Blockly.Xml.domToWorkspace(restoreXml, this.workspace)
        setTimeout(() => { this.emitData() }, 50)
        return data
      } catch (e) {
        console.error('getSavedData 错误:', e)
        return null
      }
    },

    // 一次性迁移旧的 savedBlocks（单槽位）到新格式，避免老用户数据丢失
    migrateLegacySave() {
      try {
        const legacy = localStorage.getItem('savedBlocks')
        if (!legacy) return
        const map = this._getSavesMap()
        // 仅在没有任何新存档时迁移，避免覆盖
        if (Object.keys(map).length === 0) {
          map['旧存档'] = { xml: legacy, savedAt: new Date().toISOString() }
          this._setSavesMap(map)
        }
        localStorage.removeItem('savedBlocks')
      } catch (e) {
        // 迁移失败静默处理
      }
    },

    // 初始化预设存档（六个标准敌人配置，用于测试和新手教学）
    initPresetSaves() {
      try {
        const initialized = localStorage.getItem('presetSavesV3')
        if (initialized) return

        const map = this._getSavesMap()
        const currentXml = Blockly.Xml.workspaceToDom(this.workspace)
        const currentXmlText = Blockly.Xml.domToText(currentXml)

        const enemyList = Object.values(STANDARD_ENEMIES)
        let yOffset = 0

        for (const enemy of enemyList) {
          this.workspace.clear()
          const logic = enemy.logic

          const blocks = []

          const bx = this.workspace.newBlock('set_speed_x')
          bx.setFieldValue(logic.speedX || 0, 'SPEED')
          bx.initSvg(); bx.render(); bx.moveBy(30, 30 + yOffset)
          blocks.push(bx)

          const by = this.workspace.newBlock('set_speed_y')
          by.setFieldValue(logic.speedY || 0, 'SPEED')
          by.initSvg(); by.render(); by.moveBy(30, 100 + yOffset)
          blocks.push(by)

          const ba = this.workspace.newBlock('set_attack')
          ba.setFieldValue(logic.attack || 10, 'ATTACK')
          ba.initSvg(); ba.render(); ba.moveBy(30, 170 + yOffset)
          blocks.push(ba)

          const bh = this.workspace.newBlock('set_hp')
          bh.setFieldValue(logic.hp || 100, 'HP')
          bh.initSvg(); bh.render(); bh.moveBy(30, 240 + yOffset)
          blocks.push(bh)

          const bang = this.workspace.newBlock('set_bounce_angle')
          bang.setFieldValue(logic.bounceAngle || 0, 'ANGLE')
          bang.initSvg(); bang.render(); bang.moveBy(30, 310 + yOffset)
          blocks.push(bang)

          const bs = this.workspace.newBlock('set_bounce_speed')
          bs.setFieldValue(logic.bounceSpeed || 0.8, 'RATIO')
          bs.initSvg(); bs.render(); bs.moveBy(30, 380 + yOffset)
          blocks.push(bs)

          let eventY = 30
          const eventX = 350

          if (logic.everySecondsActions && logic.everySecondsActions.length > 0) {
            for (const cfg of logic.everySecondsActions) {
              const everyBlock = this.workspace.newBlock('every_seconds')
              everyBlock.setFieldValue(cfg.interval || 2, 'SECONDS')
              everyBlock.initSvg(); everyBlock.render(); everyBlock.moveBy(eventX, eventY + yOffset)
              blocks.push(everyBlock)

              if (cfg.actions && cfg.actions.length > 0) {
                let prevBlock = everyBlock
                let inputName = 'DO'
                for (const action of cfg.actions) {
                  const actionBlock = this._createActionBlock(action.type, action)
                  if (actionBlock) {
                    actionBlock.initSvg(); actionBlock.render()
                    const conn = prevBlock.getInput(inputName)?.connection || prevBlock.nextConnection
                    const childConn = actionBlock.previousConnection
                    if (conn && childConn) conn.connect(childConn)
                    prevBlock = actionBlock
                    inputName = 'DO'
                  }
                }
              }
              eventY += 120
            }
          }

          if (logic.whenHpBelowActions && logic.whenHpBelowActions.length > 0) {
            for (const cfg of logic.whenHpBelowActions) {
              const hpBlock = this.workspace.newBlock('when_hp_below')
              hpBlock.setFieldValue(cfg.percent || 30, 'PERCENT')
              hpBlock.initSvg(); hpBlock.render(); hpBlock.moveBy(eventX, eventY + yOffset)
              blocks.push(hpBlock)

              if (cfg.actions && cfg.actions.length > 0) {
                let prevBlock = hpBlock
                for (const action of cfg.actions) {
                  const actionBlock = this._createActionBlock(action.type, action)
                  if (actionBlock) {
                    actionBlock.initSvg(); actionBlock.render()
                    const conn = prevBlock.getInput('DO')?.connection || prevBlock.nextConnection
                    const childConn = actionBlock.previousConnection
                    if (conn && childConn) conn.connect(childConn)
                    prevBlock = actionBlock
                  }
                }
              }
              eventY += 120
            }
          }

          const xml = Blockly.Xml.workspaceToDom(this.workspace)
          const xmlText = Blockly.Xml.domToText(xml)
          const playerData = this._extractPlayerData()
          const saveName = `【标准】${enemy.name}`
          map[saveName] = {
            xml: xmlText,
            playerData,
            savedAt: new Date().toISOString(),
            isPreset: true
          }
        }

        this.workspace.clear()
        const restoreXml = Blockly.utils.xml.textToDom(currentXmlText)
        Blockly.Xml.domToWorkspace(restoreXml, this.workspace)

        this._setSavesMap(map)
        localStorage.setItem('presetSavesV3', '1')
      } catch (e) {
        console.error('初始化预设存档失败:', e)
      }
    },

    // 根据动作类型创建积木块
    _createActionBlock(type, action) {
      try {
        const block = this.workspace.newBlock(type)
        switch (type) {
          case 'heal':
            block.setFieldValue(action.amount || 20, 'AMOUNT')
            break
          case 'shield':
            block.setFieldValue(action.amount || 30, 'AMOUNT')
            block.setFieldValue(action.duration || 4, 'DURATION')
            break
          case 'guaranteed_crit':
            break
          case 'shoot_bullet':
            block.setFieldValue(action.speedX || 5, 'SPEEDX')
            block.setFieldValue(action.speedY || 0, 'SPEEDY')
            block.setFieldValue(action.attack || 5, 'ATTACK')
            block.setFieldValue(action.hp || 30, 'HP')
            break
          case 'poison':
            block.setFieldValue(action.damage || 5, 'DAMAGE')
            block.setFieldValue(action.duration || 3, 'DURATION')
            break
          case 'aoe_damage':
            block.setFieldValue(action.damage || 15, 'DAMAGE')
            block.setFieldValue(action.range || 80, 'RANGE')
            break
          case 'freeze':
            block.setFieldValue(action.percent || 40, 'PERCENT')
            block.setFieldValue(action.duration || 2, 'DURATION')
            break
          case 'lifesteal':
            block.setFieldValue(action.amount || 10, 'AMOUNT')
            break
          case 'berserk':
            block.setFieldValue(action.percent || 50, 'PERCENT')
            block.setFieldValue(action.duration || 5, 'DURATION')
            break
          case 'raise_defense':
            block.setFieldValue(action.percent || 30, 'PERCENT')
            block.setFieldValue(action.duration || 4, 'DURATION')
            break
          case 'damage_target':
            block.setFieldValue(action.damage || 10, 'DAMAGE')
            break
          case 'true_damage':
            block.setFieldValue(action.damage || 15, 'DAMAGE')
            break
          case 'buff_attack':
            block.setFieldValue(action.amount || 10, 'AMOUNT')
            block.setFieldValue(action.duration || 3, 'DURATION')
            break
          case 'crit_rate':
            block.setFieldValue(action.percent || 30, 'PERCENT')
            block.setFieldValue(action.duration || 5, 'DURATION')
            break
          case 'cooldown_reduction':
            block.setFieldValue(action.percent || 30, 'PERCENT')
            block.setFieldValue(action.duration || 5, 'DURATION')
            break
          case 'stun_target':
            block.setFieldValue(action.duration || 1.5, 'DURATION')
            break
          case 'fear_target':
            block.setFieldValue(action.duration || 2, 'DURATION')
            break
          case 'mark_target':
            block.setFieldValue(action.percent || 20, 'PERCENT')
            block.setFieldValue(action.duration || 4, 'DURATION')
            break
          case 'reflect_damage':
            block.setFieldValue(action.percent || 40, 'PERCENT')
            block.setFieldValue(action.duration || 3, 'DURATION')
            break
          case 'gain_energy':
            block.setFieldValue(action.amount || 20, 'AMOUNT')
            break
          case 'permanent_growth':
            block.setFieldValue(action.atkGain || 3, 'ATKGAIN')
            block.setFieldValue(action.hpGain || 10, 'HPGAIN')
            break
          case 'invincible':
            block.setFieldValue(action.duration || 2, 'DURATION')
            break
        }
        return block
      } catch (e) {
        console.warn('创建动作积木失败:', type, e)
        return null
      }
    },
  }
}
</script>

<style scoped>
.ark-blockly-wrapper {
      position: relative;
      background: #050810;
      border: 1px solid #2a3a4a;
      border-radius: 2px;
      padding: 1px;
      width: 100%;
      height: 100%;
      min-height: 420px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

.ark-blockly-wrapper::before {
  content: '';
  position: absolute;
  top: -1px;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, #00d4aa, transparent);
  z-index: 1;
}

.ark-blockly-wrapper::after {
  content: '';
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, #f7931a, transparent);
  z-index: 1;
}

.blockly-container {
  width: 100%;
  flex: 1;
  min-height: 400px;
  background: #0d1219;
  position: relative;
}

/* 工具箱折叠 - 见下方全局 style */

/* 角标 */
.blockly-corner {
  position: absolute;
  width: 12px;
  height: 12px;
  z-index: 10;
  pointer-events: none;
}

.blockly-corner::before,
.blockly-corner::after {
  content: '';
  position: absolute;
  background: #00d4aa;
}

.blockly-corner.top-left { top: 0; left: 0; }
.blockly-corner.top-left::before { top: 0; left: 0; width: 12px; height: 1px; }
.blockly-corner.top-left::after { top: 0; left: 0; width: 1px; height: 12px; }

.blockly-corner.top-right { top: 0; right: 0; }
.blockly-corner.top-right::before { top: 0; right: 0; width: 12px; height: 1px; }
.blockly-corner.top-right::after { top: 0; right: 0; width: 1px; height: 12px; }

.blockly-corner.bottom-left { bottom: 0; left: 0; }
.blockly-corner.bottom-left::before { bottom: 0; left: 0; width: 12px; height: 1px; }
.blockly-corner.bottom-left::after { bottom: 0; left: 0; width: 1px; height: 12px; }

.blockly-corner.bottom-right { bottom: 0; right: 0; }
.blockly-corner.bottom-right::before { bottom: 0; right: 0; width: 12px; height: 1px; }
.blockly-corner.bottom-right::after { bottom: 0; right: 0; width: 1px; height: 12px; }

/* 缩放控件 - 右上角自定义 */
.blockly-zoom-controls {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  z-index: 20;
}

.zoom-btn {
  width: 28px;
  height: 28px;
  background: #0d1219;
  border: 1px solid #2a3a4a;
  color: #00d4aa;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  padding: 0;
}

.zoom-btn:hover {
  background: #141d28;
  border-color: #00d4aa;
  box-shadow: 0 0 6px rgba(0, 212, 170, 0.4);
}

.zoom-btn:active {
  transform: scale(0.92);
}

/* 垃圾桶按钮 - 右下角 */
.trash-btn {
  position: absolute;
  bottom: 10px;
  right: 10px;
  width: 44px;
  height: 44px;
  background: #0d1219;
  border: 1px solid #2a3a4a;
  color: #e74c3c;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
  padding: 0;
  z-index: 20;
}

.trash-btn:hover {
  background: #1a0f0f;
  border-color: #e74c3c;
  box-shadow: 0 0 6px rgba(231, 76, 60, 0.4);
}

.trash-btn.drag-over {
  background: #2a1a1a;
  border-color: #e74c3c;
  border-width: 2px;
  box-shadow: 0 0 12px rgba(231, 76, 60, 0.6);
  transform: scale(1.1);
}

.trash-btn:active {
  transform: scale(0.92);
}

/* HUD */
.blockly-hud {
  position: absolute;
  bottom: 6px;
  left: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  z-index: 5;
  pointer-events: none;
  font-family: 'Courier New', monospace;
}

.hud-text {
  font-size: 10px;
  color: #00d4aa;
  letter-spacing: 2px;
  font-weight: bold;
}

.hud-line {
  width: 30px;
  height: 1px;
  background: linear-gradient(90deg, #00d4aa, transparent);
}
</style>

<style>
/* 工具箱折叠 - 全局样式，作用于 Blockly 动态生成的 DOM */
.blockly-container.ark-toolbox-collapsed .blocklyToolbox {
  display: none !important;
  width: 0 !important;
  opacity: 0 !important;
  visibility: hidden !important;
}

.blockly-container.ark-toolbox-collapsed .blocklyFlyout {
  display: none !important;
  visibility: hidden !important;
}
</style>