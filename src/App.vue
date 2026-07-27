<template>
  <div class="ark-container">
    <!-- 顶部导航栏 -->
    <header class="ark-header">
      <div class="header-left">
        <div class="logo-box">
          <span class="logo-text">BALL BRAWL</span>
          <span class="logo-sub">// 碰撞工坊</span>
        </div>
      </div>
      <div class="header-right">
        <button class="header-tutorial-btn" @click="startTutorial" title="新手教程">
          <span class="tutorial-icon">?</span>
          <span class="tutorial-text">教程</span>
        </button>
        <span class="header-status">SYSTEM ONLINE</span>
      </div>
    </header>

    <!-- 主内容区：三栏布局 -->
    <main class="ark-main">
      <!-- ========== 左栏：积木/场地/评测切换 ========== -->
      <section class="ark-panel panel-left">
        <!-- 左栏顶部 Tab 切换 -->
        <div class="left-tabs">
          <button class="left-tab" :class="{ active: leftTab === 'blocks' }" @click="leftTab = 'blocks'">
            <span class="tab-icon">◆</span> 积木编辑
          </button>
          <button class="left-tab" :class="{ active: leftTab === 'arena' }" @click="leftTab = 'arena'">
            <span class="tab-icon">◆</span> 场地设置
          </button>
          <button class="left-tab" :class="{ active: leftTab === 'eval' }" @click="leftTab = 'eval'">
            <span class="tab-icon">◆</span> 强度评测
          </button>
          <button class="left-tab" :class="{ active: leftTab === 'duel' }" @click="leftTab = 'duel'">
            <span class="tab-icon">◆</span> 角斗场
          </button>
        </div>

        <!-- 积木编辑器 -->
        <div v-show="leftTab === 'blocks'" class="left-content">
          <div class="action-bar">
            <button class="ark-btn btn-save" @click="openSaveModal">
              <span class="btn-icon">◆</span> 保存
            </button>
            <button class="ark-btn btn-load" @click="openLoadModal">
              <span class="btn-icon">◆</span> 读取
            </button>
            <button class="ark-btn btn-toggle-toolbox" @click="toggleToolbox">
              <span class="btn-icon">◆</span> {{ toolboxCollapsed ? '展开工具箱' : '收起工具箱' }}
            </button>
          </div>
          <div class="editor-wrapper">
            <BlocklyEditor ref="blocklyEditor" @update-data="handleBlocklyData" />
          </div>
        </div>

        <!-- 场地编辑器 -->
        <div v-show="leftTab === 'arena'" class="left-content">
          <ArenaEditor @update-arena="handleArenaUpdate" />
        </div>

        <!-- 评测系统 -->
        <div v-show="leftTab === 'eval'" class="left-content">
          <div class="eval-panel">
            <div class="eval-actions">
              <button class="ark-btn btn-eval" @click="handleEvaluate" :disabled="isEvaluating">
                <span v-if="!isEvaluating">⬥ 完整模拟</span>
                <span v-else>模拟中...</span>
              </button>
              <button class="ark-btn btn-quick" @click="handleQuickEvaluate" :disabled="isEvaluating">
                ⚡ 六维评分
              </button>
            </div>

            <div v-if="evaluationResult" class="eval-result">
              <div class="result-top">
                <div class="win-rate-display" :class="winRateClass">
                  <span class="rate-value">{{ displayScore }}</span>
                  <span class="rate-unit">{{ evaluationResult.isQuick ? '' : '%' }}</span>
                </div>
                <div class="debuff-info">
                  <span class="debuff-label" :class="debuffClass">
                    {{ evaluationResult.debuffInfo.label }}
                  </span>
                  <span class="debuff-effect">{{ evaluationResult.debuffInfo.displayDebuff }}</span>
                  <span v-if="evaluationResult.debuffInfo.bonus" class="bonus-effect">
                    +{{ evaluationResult.debuffInfo.bonus }}%
                  </span>
                </div>
              </div>

              <!-- ANALYZE 模式：敌人对战列表 -->
              <div v-if="!evaluationResult.isQuick" class="result-list">
                <div v-for="item in evaluationResult.results" :key="item.enemyId" class="result-row">
                  <span class="enemy-label">
                    {{ item.enemyName }}
                    <span class="enemy-diff">{{ item.enemyDifficulty }}</span>
                  </span>
                  <div class="progress-track">
                    <div class="progress-fill" :style="{ width: (resultReady ? item.winRate : 0) + '%' }" :class="getWinRateClass(item.winRate)"></div>
                  </div>
                  <span class="progress-num">{{ item.winRate }}%</span>
                </div>
              </div>

              <!-- QUICK 模式：六维评分 -->
              <div v-else class="dimension-list">
                <div v-for="dim in dimensionList" :key="dim.key" class="dimension-row">
                  <span class="dim-label" :style="{ color: dim.color }">{{ dim.label }}</span>
                  <div class="progress-track">
                    <div class="progress-fill" :style="{ width: (resultReady ? dim.value : 0) + '%', background: dim.color }"></div>
                  </div>
                  <span class="progress-num">{{ dim.value }}</span>
                </div>
              </div>

              <div class="warning-banner" v-if="evaluationResult.debuffInfo.block">
                [WARN] BLOCK UPLOAD - STRENGTH EXCEEDS LIMIT
              </div>
            </div>

            <div v-if="isEvaluating" class="eval-loading">
              <div class="loading-bar"></div>
              <span>{{ evaluationProgress }}</span>
            </div>

            <div v-if="evaluationError" class="eval-error">
              <span class="error-icon">⚠</span>
              <span class="error-text">{{ evaluationError }}</span>
              <button class="error-dismiss" @click="evaluationError = ''">×</button>
            </div>

            <!-- 评测原理说明 -->
            <div class="eval-principle">
              <button class="principle-toggle" @click="showPrinciple = !showPrinciple">
                <span class="principle-icon">{{ showPrinciple ? '▼' : '▶' }}</span>
                <span>评测原理说明</span>
              </button>
              <div v-show="showPrinciple" class="principle-content">
                <div v-for="(section, idx) in principleSections" :key="idx" class="principle-section">
                  <div class="principle-title">{{ section.title }}</div>
                  <div class="principle-text">{{ section.content }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 斗蛐蛐模式 -->
        <div v-show="leftTab === 'duel'" class="left-content">
          <div class="duel-panel">
            <div class="duel-title">
              <span class="duel-icon">◆</span>
              <span>角斗场对战</span>
              <span class="duel-sub">// 选择双方配置，猜胜负</span>
            </div>
            <div class="duel-fighters">
              <div class="fighter-card fighter-p1">
                <div class="fighter-label">红方</div>
                <div class="fighter-name">{{ duelP1 || '未选择' }}</div>
                <button class="ark-btn btn-select-fighter" @click="openDuelSelect('p1')">
                  选择配置
                </button>
              </div>
              <div class="fighter-vs">VS</div>
              <div class="fighter-card fighter-p2">
                <div class="fighter-label">蓝方</div>
                <div class="fighter-name">{{ duelP2 || '未选择' }}</div>
                <button class="ark-btn btn-select-fighter" @click="openDuelSelect('p2')">
                  选择配置
                </button>
              </div>
            </div>

            <!-- 竞猜 -->
            <div class="duel-bet">
              <div class="bet-label">你猜谁赢？</div>
              <div class="bet-buttons">
                <button class="bet-btn" :class="{ active: duelBet === 'p1', 'bet-p1': true }" @click="duelBet = 'p1'">
                  {{ duelP1 || '红方' }}
                </button>
                <button class="bet-btn" :class="{ active: duelBet === 'draw', 'bet-draw': true }" @click="duelBet = 'draw'">
                  平局
                </button>
                <button class="bet-btn" :class="{ active: duelBet === 'p2', 'bet-p2': true }" @click="duelBet = 'p2'">
                  {{ duelP2 || '蓝方' }}
                </button>
              </div>
            </div>

            <!-- 开始按钮 -->
            <div class="duel-actions">
              <button class="ark-btn btn-duel-start" @click="startDuel" :disabled="!duelP1 || !duelP2 || duelRunning">
                <span v-if="!duelRunning">开始对战</span>
                <span v-else>战斗中...</span>
              </button>
              <button class="ark-btn btn-duel-stop" @click="stopDuel" v-if="duelRunning">
                停止
              </button>
              <button class="ark-btn btn-duel-reset" @click="resetDuel" :disabled="duelRunning" title="重置双方选择与战绩">
                重置
              </button>
            </div>

            <!-- 对战结果 -->
            <div v-if="duelResult" class="duel-result" :class="{ 'result-win': duelResult.correct, 'result-lose': !duelResult.correct }">
              <div class="result-title">
                {{ duelResult.winner === 'draw' ? '平局！' : (duelResult.winnerName + ' 获胜！') }}
              </div>
              <div class="result-bet">
                <span v-if="duelResult.correct">猜对了！</span>
                <span v-else>猜错了</span>
              </div>
              <div class="result-stats">
                <span>战绩：{{ duelStats.wins }}胜 {{ duelStats.losses }}负 {{ duelStats.draws }}平</span>
              </div>
            </div>

            <!-- 提示（可折叠） -->
            <div class="duel-hint-toggle">
              <button class="hint-toggle-btn" @click="duelHintExpanded = !duelHintExpanded">
                <span class="hint-toggle-icon">{{ duelHintExpanded ? '▼' : '▶' }}</span>
                <span>玩法说明</span>
              </button>
              <div v-show="duelHintExpanded" class="duel-hint">
                从已保存的配置中选择双方，点击开始后两只小球会在角斗场中自由游走、随机冲撞。
                开局2秒热身（双方无敌），12秒后毒圈启动缩小战场迫使交战。血量低于30%触发绝地反击（攻击+40%），低于25%进入决战时刻（慢动作），血量归零后有0.9秒濒死倒计时——对手在此期间倒下则平局！
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ========== 中栏：战斗场地 ========== -->
      <section class="ark-panel panel-center">
        <div class="panel-header">
          <span class="panel-icon">◆</span>
          <span class="panel-title">BATTLE ARENA</span>
          <span class="panel-divider">//</span>
          <span class="panel-sub">战斗场地</span>
        </div>
        <div class="panel-body">
          <div class="arena-wrapper">
            <PhysicsArena 
              ref="arena"
              :speedX="playerData.speedX"
              :speedY="playerData.speedY"
              :attack="playerData.attack"
              :hp="playerData.hp"
              :bounceAngle="playerData.bounceAngle"
              :bounceSpeed="playerData.bounceSpeed"
              :everySecondsActions="playerData.everySecondsActions || []"
              :onKillActions="playerData.onKillActions || []"
              :onDamageTakenActions="playerData.onDamageTakenActions || []"
              :whenHpBelowActions="playerData.whenHpBelowActions || []"
              :nearbyEnemyActions="playerData.nearbyEnemyActions || []"
              :onCollisionActions="playerData.onCollisionActions || []"
              :onEnergyFullActions="playerData.onEnergyFullActions || []"
              :arenaConfig="arenaConfig"
              @log="handleLog"
              @duel-start="handleDuelStart"
              @duel-end="handleDuelEnd"
            />
          </div>
          
          <div class="control-bar">
            <button class="ark-btn btn-action" @click="handleRun" title="应用速度并开始">运行</button>
            <button class="ark-btn btn-enemy" @click="handleSpawnEnemy" title="生成 1 个敌人">敌人</button>
            <button class="ark-btn btn-reset" @click="handleReset" title="重置战斗">重置</button>
          </div>
        </div>
      </section>

      <!-- ========== 右栏：日志 ========== -->
      <section class="ark-panel panel-right">
        <div class="panel-header">
          <span class="panel-icon">▪</span>
          <span class="panel-title">SYSTEM LOG</span>
          <span class="panel-divider">//</span>
          <span class="panel-sub">系统日志</span>
        </div>
        <div class="log-body" @wheel="onLogWheel" ref="logBody">
          <div class="log-content">
            <div v-if="logMessages.length === 0" class="log-empty">暂无日志</div>
            <div v-for="(msg, idx) in logMessages" :key="idx" class="log-item" :class="getLogClass(msg)">{{ msg }}</div>
          </div>
          <div v-if="logMessages.length >= 50" class="log-overflow-hint">日志已达上限，旧日志将被丢弃</div>
        </div>
      </section>
    </main>

    <!-- 底部状态栏 -->
    <footer class="ark-footer">
      <span class="footer-text">BALL BRAWL // v2.0</span>
      <span class="footer-divider">|</span>
      <span class="footer-text">RHODES ISLAND WORKSHOP</span>
    </footer>

    <!-- ========== 存档管理弹窗 ========== -->
    <div v-if="saveModalVisible" class="save-modal-mask" @click.self="closeSaveModal">
      <div class="save-modal">
        <div class="save-modal-header">
          <span class="save-modal-title">
            <span class="panel-icon">◆</span>
            {{ saveModalMode === 'save' ? 'SAVE CONFIG' : 'LOAD CONFIG' }}
          </span>
          <span class="save-modal-sub">// {{ saveModalMode === 'save' ? '保存小球配置' : '读取小球配置' }}</span>
          <button class="save-modal-close" @click="closeSaveModal" title="关闭">×</button>
        </div>

        <div class="save-modal-body">
          <!-- 保存模式：输入名称 -->
          <div v-if="saveModalMode === 'save'" class="save-input-row">
            <input
              ref="saveNameInput"
              v-model="saveName"
              class="save-name-input"
              placeholder="输入配置名称（如：吸血流、暴击流）"
              maxlength="20"
              @keyup.enter="confirmSave"
            />
            <button class="ark-btn btn-confirm-save" @click="confirmSave">保存</button>
            <div v-if="saveHint" class="save-hint" :class="{ 'hint-warn': saveHintWarn }">{{ saveHint }}</div>
          </div>

          <!-- 读取模式：搜索框 -->
          <div v-if="saveModalMode === 'load' && savedList.length > 0" class="save-input-row">
            <input
              v-model="searchKeyword"
              class="save-name-input"
              placeholder="搜索配置名称..."
              maxlength="20"
            />
          </div>

          <!-- 已保存配置列表 -->
          <div v-if="filteredSavedList.length > 0" class="saved-list">
            <div
              v-for="item in filteredSavedList"
              :key="item.name"
              class="saved-item"
            >
              <div class="saved-item-info">
                <span class="saved-item-name">{{ item.name }}</span>
                <span class="saved-item-time">{{ formatTime(item.savedAt) }}</span>
              </div>
              <div class="saved-item-actions">
                <button
                  v-if="saveModalMode === 'load'"
                  class="ark-btn btn-mini btn-load-item"
                  @click="confirmLoad(item.name)"
                >加载</button>
                <button
                  v-if="saveModalMode === 'save'"
                  class="ark-btn btn-mini btn-overwrite-item"
                  @click="confirmOverwrite(item.name)"
                >覆盖</button>
                <button
                  class="ark-btn btn-mini btn-delete-item"
                  @click="confirmDelete(item.name)"
                >删除</button>
              </div>
            </div>
          </div>

          <!-- 空状态 -->
          <div v-else-if="saveModalMode === 'load'" class="save-empty">
            <span class="empty-icon">◇</span>
            <span class="empty-text">暂无已保存的配置</span>
          </div>
          <div v-else-if="saveModalMode === 'save' && savedList.length === 0" class="save-empty">
            <span class="empty-text">输入名称后点击「保存」即可创建第一个配置</span>
          </div>
        </div>

        <div class="save-modal-footer">
          <span class="save-count">共 {{ savedList.length }} 个配置</span>
          <button class="ark-btn btn-cancel" @click="closeSaveModal">关闭</button>
        </div>
      </div>
    </div>

    <!-- ========== 斗蛐蛐选择配置弹窗 ========== -->
    <div v-if="duelSelectVisible" class="save-modal-mask" @click.self="closeDuelSelect">
      <div class="save-modal duel-modal">
        <div class="save-modal-header">
          <span class="save-modal-title">
            <span class="panel-icon">◆</span>
            选择对战配置
          </span>
          <span class="save-modal-sub">// {{ duelSelectTarget === 'p1' ? '红方' : '蓝方' }}选手</span>
          <button class="save-modal-close" @click="closeDuelSelect" title="关闭">×</button>
        </div>

        <div class="save-modal-body">
          <div class="save-input-row">
            <input
              v-model="duelSearchKeyword"
              class="save-name-input"
              placeholder="搜索配置名称..."
              maxlength="20"
            />
          </div>

          <div v-if="duelFilteredList.length > 0" class="saved-list">
            <div
              v-for="item in duelFilteredList"
              :key="item.name"
              class="saved-item"
              :class="{ 'selected-item': (duelSelectTarget === 'p1' && duelP1 === item.name) || (duelSelectTarget === 'p2' && duelP2 === item.name) }"
            >
              <div class="saved-item-info">
                <span class="saved-item-name">{{ item.name }}</span>
                <span class="saved-item-time">{{ formatTime(item.savedAt) }}</span>
              </div>
              <div class="saved-item-actions">
                <button
                  class="ark-btn btn-mini btn-load-item"
                  @click="selectDuelFighter(item.name)"
                >选它</button>
              </div>
            </div>
          </div>

          <div v-else class="save-empty">
            <span class="empty-icon">◇</span>
            <span class="empty-text">暂无已保存的配置</span>
            <span class="empty-sub">先去积木编辑页保存一些配置吧</span>
          </div>
        </div>

        <div class="save-modal-footer">
          <span class="save-count">共 {{ duelFilteredList.length }} 个配置</span>
          <button class="ark-btn btn-cancel" @click="closeDuelSelect">取消</button>
        </div>
      </div>
    </div>

    <!-- ========== 新手教程引导 ========== -->
    <div v-if="tutorialVisible" class="tutorial-overlay">
      <!-- 全屏遮罩：无高亮目标时显示，点击跳过 -->
      <div v-if="!tutorialHighlightStyle" class="tutorial-mask" @click="skipTutorial"></div>

      <!-- 高亮聚光灯：通过 box-shadow 制造四周遮罩，高亮区域不被遮挡，可交互 -->
      <div v-if="tutorialHighlightStyle" class="tutorial-spotlight" :style="tutorialHighlightStyle"></div>

      <!-- 教程卡片 -->
      <div class="tutorial-card" :style="tutorialCardStyle">
        <div class="tutorial-card-header">
          <span class="tutorial-step-badge">第 {{ currentTutorialStep + 1 }} / {{ tutorialSteps.length }} 步</span>
          <button class="tutorial-skip-btn" @click="skipTutorial" title="跳过教程">跳过 ›</button>
        </div>

        <div class="tutorial-card-body">
          <div class="tutorial-title">{{ currentTutorialStepData.title }}</div>
          <div v-if="currentTutorialStepData.svg" class="tutorial-svg" v-html="currentTutorialStepData.svg"></div>
          <div class="tutorial-content">{{ currentTutorialStepData.content }}</div>
          <div v-if="currentTutorialStepData.hint" class="tutorial-hint">
            <span class="hint-icon">◆</span>{{ currentTutorialStepData.hint }}
          </div>
        </div>

        <div class="tutorial-card-footer">
          <button class="tutorial-btn tutorial-btn-prev" @click="prevTutorialStep" :disabled="currentTutorialStep === 0">
            ‹ 上一步
          </button>
          <div class="tutorial-dots">
            <span
              v-for="(step, idx) in tutorialSteps"
              :key="idx"
              class="tutorial-dot"
              :class="{ active: idx === currentTutorialStep, done: idx < currentTutorialStep }"
              @click="jumpTutorialStep(idx)"
            ></span>
          </div>
          <button class="tutorial-btn tutorial-btn-next" @click="nextTutorialStep">
            {{ currentTutorialStep === tutorialSteps.length - 1 ? '完成 ✓' : '下一步 ›' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import BlocklyEditor from './components/BlocklyEditor.vue'
import PhysicsArena from './components/PhysicsArena.vue'
import ArenaEditor from './components/ArenaEditor.vue'
import { evaluatePlayer, quickEvaluate, EVALUATION_PRINCIPLE } from './utils/evaluator.js'

export default {
  name: 'App',
  components: {
    BlocklyEditor,
    PhysicsArena,
    ArenaEditor
  },
  data() {
    return {
      playerData: {
        speedX: 3,
        speedY: -2,
        attack: 10,
        hp: 100,
        bounceAngle: 0,
        bounceSpeed: 0.8,
        everySecondsActions: [],
        onKillActions: [],
        onDamageTakenActions: [],
        whenHpBelowActions: [],
        nearbyEnemyActions: [],
        onCollisionActions: []
      },
      isEvaluating: false,
      evaluationResult: null,
      evaluationProgress: '',
      evaluationError: '',
      resultReady: false, // ⭐ 控制进度条入场动画
      leftTab: 'blocks',
      toolboxCollapsed: false,
      logMessages: ['[SYS] SYSTEM READY'],
      // ⭐ 存档管理弹窗状态
      saveModalVisible: false,
      saveModalMode: 'save', // 'save' | 'load'
      saveName: '',
      saveHint: '',
      saveHintWarn: false,
      searchKeyword: '',
      savedList: [],
      // ⭐ 评测面板
      showPrinciple: false,
      arenaConfig: {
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
        obstacleShape: 'rect'
      },
      // ⭐ 斗蛐蛐模式
      duelP1: '',
      duelP2: '',
      duelBet: 'p1',
      duelRunning: false,
      duelResult: null,
      duelSelectVisible: false,
      duelSelectTarget: 'p1',
      duelSearchKeyword: '',
      duelStats: {
        wins: 0,
        losses: 0,
        draws: 0
      },
      duelHintExpanded: false,  // ⭐ 玩法说明折叠状态
      // ⭐ 新手教程
      tutorialVisible: false,
      currentTutorialStep: 0,
      tutorialHighlightStyle: null,
      tutorialCardStyle: null,
      tutorialSteps: [
        {
          title: '欢迎来到碰撞工坊',
          content: '这是一个用积木编程控制小球战斗的游戏。你将设计小球的属性、技能和AI行为，让它在战场上击败敌人。跟着教程走一遍，快速上手核心玩法。',
          hint: '点击「下一步」继续，或「跳过」稍后查看',
          target: null,
          svg: "<svg width='100' height='60' viewBox='0 0 100 60'><circle cx='25' cy='30' r='14' fill='#4A90D9'/><circle cx='55' cy='30' r='14' fill='#E74C3C'/><circle cx='80' cy='30' r='14' fill='#2ECC71'/><line x1='39' y1='30' x2='41' y2='30' stroke='#fff' stroke-width='2'/><line x1='69' y1='30' x2='71' y2='30' stroke='#fff' stroke-width='2'/></svg>"
        },
        {
          title: '认识界面布局',
          content: '界面分为三栏：左栏是功能切换区（积木编辑、场地设置、强度评测、角斗场），中栏是战斗场地，右栏是系统日志。顶部 Tab 可在不同功能间切换。',
          hint: '试试点击左栏不同的 Tab 标签',
          target: '.left-tabs',
          svg: "<svg width='120' height='50' viewBox='0 0 120 50'><rect x='2' y='5' width='28' height='40' fill='#1a2a3a' stroke='#00d4aa'/><rect x='32' y='5' width='28' height='40' fill='#0d1219' stroke='#2a3a4a'/><rect x='62' y='5' width='28' height='40' fill='#0d1219' stroke='#2a3a4a'/><rect x='92' y='5' width='26' height='40' fill='#0d1219' stroke='#2a3a4a'/><text x='16' y='28' fill='#00d4aa' font-size='8' text-anchor='middle'>积木</text></svg>"
        },
        {
          title: '积木编辑 - 初始设置',
          content: '在「积木编辑」页，从左侧工具箱拖拽积木到工作区。先用「初始设置」类积木设置小球的血量、攻击、速度等基础属性。默认是血量100、攻击10的空状态。',
          hint: '红色分类是初始设置类积木',
          target: '.left-tabs',
          svg: "<svg width='100' height='60' viewBox='0 0 100 60'><rect x='5' y='10' width='90' height='14' rx='3' fill='#E74C3C'/><text x='50' y='20' fill='#fff' font-size='8' text-anchor='middle'>初始血量: 100</text><rect x='5' y='28' width='90' height='14' rx='3' fill='#E74C3C'/><text x='50' y='38' fill='#fff' font-size='8' text-anchor='middle'>初始攻击: 10</text></svg>"
        },
        {
          title: '积木编辑 - 事件与技能',
          content: '「事件触发」类积木（橙色）定义何时执行动作，如「每秒」「碰撞时」「血量低于」。然后在其下拼接「战斗攻击」「控制减益」「召唤单位」等动作积木，组合出技能连招。',
          hint: '事件积木是触发器，动作积木拼在事件下方',
          target: '.left-tabs',
          svg: "<svg width='110' height='70' viewBox='0 0 110 70'><rect x='5' y='5' width='100' height='16' rx='3' fill='#F39C12'/><text x='55' y='16' fill='#fff' font-size='8' text-anchor='middle'>每 2 秒时</text><rect x='15' y='25' width='90' height='16' rx='3' fill='#F1C40F'/><text x='60' y='36' fill='#333' font-size='8' text-anchor='middle'>发射子弹</text><rect x='15' y='45' width='90' height='16' rx='3' fill='#9B59B6'/><text x='60' y='56' fill='#fff' font-size='8' text-anchor='middle'>召唤分身</text></svg>"
        },
        {
          title: '战斗场地 - 运行测试',
          content: '在中栏战斗场地，点击「运行」应用积木配置，小球会按你设置的速度移动。点击「敌人」生成对手，碰撞会造成伤害。点击「重置」清空场地重新开始。',
          hint: '运行→敌人→重置，是测试小球的三步循环',
          target: '.control-bar',
          svg: "<svg width='120' height='40' viewBox='0 0 120 40'><rect x='5' y='8' width='30' height='24' rx='3' fill='#00d4aa'/><text x='20' y='24' fill='#0a0e14' font-size='8' text-anchor='middle'>运行</text><rect x='45' y='8' width='30' height='24' rx='3' fill='#E74C3C'/><text x='60' y='24' fill='#fff' font-size='8' text-anchor='middle'>敌人</text><rect x='85' y='8' width='30' height='24' rx='3' fill='#6a8a9a'/><text x='100' y='24' fill='#fff' font-size='8' text-anchor='middle'>重置</text></svg>"
        },
        {
          title: '场地设置 - 自定义战场',
          content: '切换到「场地设置」Tab，可以调整场地大小、摩擦力、弹性、背景色，以及敌人类型和难度。难度越高，敌人血量攻击越强。从简单敌人开始练手吧。',
          hint: '推荐先用「游侠」敌人，难度「简单」',
          target: '.left-tabs',
          svg: "<svg width='100' height='60' viewBox='0 0 100 60'><rect x='5' y='10' width='90' height='12' fill='#1a2a3a' stroke='#3498db'/><text x='50' y='19' fill='#3498db' font-size='7' text-anchor='middle'>场地宽度: 800</text><rect x='5' y='26' width='90' height='12' fill='#1a2a3a' stroke='#3498db'/><text x='50' y='35' fill='#3498db' font-size='7' text-anchor='middle'>敌人类型: 游侠</text><rect x='5' y='42' width='90' height='12' fill='#1a2a3a' stroke='#3498db'/><text x='50' y='51' fill='#3498db' font-size='7' text-anchor='middle'>难度: 简单</text></svg>"
        },
        {
          title: '强度评测 - 检验实力',
          content: '切换到「强度评测」Tab，「完整模拟」会模拟你对战6种标准敌人的10场战斗，给出平均胜率，并根据胜率给予强化或削弱Debuff。「六维评分」则从攻击/防御/生存/速度/暴击/功能6个维度评估你的配置。',
          hint: '胜率≥80%会获得强化加成，胜率<35%会被削弱',
          target: '.left-tabs',
          svg: "<svg width='110' height='60' viewBox='0 0 110 60'><rect x='5' y='10' width='50' height='20' rx='3' fill='#9B59B6'/><text x='30' y='23' fill='#fff' font-size='7' text-anchor='middle'>完整模拟</text><rect x='60' y='10' width='45' height='20' rx='3' fill='#F39C12'/><text x='82' y='23' fill='#fff' font-size='7' text-anchor='middle'>六维评分</text><rect x='5' y='35' width='100' height='8' fill='#1a2a3a'/><rect x='5' y='35' width='65' height='8' fill='#2ECC71'/><text x='108' y='42' fill='#2ECC71' font-size='7'>65%</text></svg>"
        },
        {
          title: '保存与角斗场',
          content: '在积木编辑页点「保存」可命名存档（如「吸血流」「暴击流」）。系统已预置6个标准兵存档供参考。然后到「角斗场」Tab，选择两个存档对战，猜胜负赢取战绩！',
          hint: '完成教程后，可随时点右上角「?」按钮重新查看',
          target: '.left-tabs',
          svg: "<svg width='120' height='50' viewBox='0 0 120 50'><rect x='5' y='15' width='25' height='20' rx='3' fill='#E74C3C'/><text x='17' y='28' fill='#fff' font-size='8' text-anchor='middle'>红</text><text x='40' y='30' fill='#fff' font-size='10' text-anchor='middle'>VS</text><rect x='55' y='15' width='25' height='20' rx='3' fill='#3498db'/><text x='67' y='28' fill='#fff' font-size='8' text-anchor='middle'>蓝</text><rect x='90' y='18' width='25' height='14' rx='3' fill='#00d4aa'/><text x='102' y='28' fill='#0a0e14' font-size='7' text-anchor='middle'>对战</text></svg>"
        }
      ]
    }
  },
  computed: {
    // 显示分数：ANALYZE 显示 avgWinRate，QUICK 显示 avgScore
    displayScore() {
      if (!this.evaluationResult) return 0
      return this.evaluationResult.isQuick
        ? (this.evaluationResult.avgScore || 0)
        : (this.evaluationResult.avgWinRate || 0)
    },
    winRateClass() {
      const rate = this.displayScore
      if (rate >= 80) return 'rate-high'
      if (rate >= 60) return 'rate-medium'
      if (rate >= 40) return 'rate-normal'
      return 'rate-low'
    },
    debuffClass() {
      const info = this.evaluationResult?.debuffInfo
      if (!info) return ''
      if (info.block) return 'label-block'
      if (info.debuff >= 60) return 'label-extreme'
      if (info.debuff >= 35) return 'label-high'
      if (info.debuff >= 15) return 'label-medium'
      if (info.bonus) return 'label-bonus'
      return 'label-normal'
    },
    // 六维评分列表（QUICK 模式）
    dimensionList() {
      const dims = this.evaluationResult?.dimensions
      if (!dims) return []
      return [
        { key: 'attack',  label: '攻击', color: '#e74c3c', value: dims.attack || 0 },
        { key: 'defense', label: '防御', color: '#3498db', value: dims.defense || 0 },
        { key: 'survival',label: '生存', color: '#2ecc71', value: dims.survival || 0 },
        { key: 'speed',   label: '速度', color: '#f39c12', value: dims.speed || 0 },
        { key: 'crit',    label: '暴击', color: '#9b59b6', value: dims.crit || 0 },
        { key: 'utility', label: '功能', color: '#1abc9c', value: dims.utility || 0 }
      ]
    },
    // 过滤后的存档列表（按搜索关键词）
    filteredSavedList() {
      const kw = (this.searchKeyword || '').trim().toLowerCase()
      if (!kw) return this.savedList
      return this.savedList.filter(item => item.name.toLowerCase().includes(kw))
    },
    // 评测原理章节
    principleSections() {
      return EVALUATION_PRINCIPLE.sections
    },
    // 斗蛐蛐：过滤后的配置列表
    duelFilteredList() {
      const kw = (this.duelSearchKeyword || '').trim().toLowerCase()
      if (!kw) return this.savedList
      return this.savedList.filter(item => item.name.toLowerCase().includes(kw))
    },
    // ⭐ 教程：当前步骤数据
    currentTutorialStepData() {
      return this.tutorialSteps[this.currentTutorialStep] || {}
    }
  },
  mounted() {
    // 初始数据已通过响应式绑定自动显示，无需手动更新
    // ⭐ 首次访问自动触发教程
    if (!localStorage.getItem('tutorialCompleted')) {
      this.$nextTick(() => {
        setTimeout(() => this.startTutorial(), 300)
      })
    }
    // ⭐ 窗口大小变化时重新定位教程高亮
    window.addEventListener('resize', this._tutorialResizeHandler)
  },
  beforeDestroy() {
    window.removeEventListener('resize', this._tutorialResizeHandler)
  },
  methods: {
    getWinRateClass(rate) {
      if (rate >= 80) return 'fill-high'
      if (rate >= 60) return 'fill-medium'
      if (rate >= 40) return 'fill-normal'
      return 'fill-low'
    },
    handleBlocklyData(data) {
      this.playerData = data
    },
    toggleToolbox() {
      this.toolboxCollapsed = !this.toolboxCollapsed
      if (this.$refs.blocklyEditor && this.$refs.blocklyEditor.toggleToolbox) {
        this.$refs.blocklyEditor.toggleToolbox()
      }
    },
    handleLog(msg) {
      this.logMessages.push(msg)
      if (this.logMessages.length > 50) {
        this.logMessages.shift()
      }
      this.$nextTick(() => {
        const logBody = this.$refs.logBody
        if (logBody) logBody.scrollTop = logBody.scrollHeight
      })
    },
    getLogClass(msg) {
      if (!msg) return 'log-info'
      const s = msg.toUpperCase()
      if (s.includes('[ERR]') || s.includes('ERROR') || s.includes('DEFEATED')) return 'log-error'
      if (s.includes('[WARN]') || s.includes('WARNING')) return 'log-warn'
      if (s.includes('[DIE]') || s.includes('击败')) return 'log-die'
      if (s.includes('[HIT]') || s.includes('伤害')) return 'log-hit'
      if (s.includes('[SYS]') || s.includes('SYSTEM')) return 'log-sys'
      if (s.includes('EVAL') || s.includes('COMPLETE')) return 'log-eval'
      if (s.includes('[INFO]') || s.includes('INFO')) return 'log-info'
      if (s.includes('[BUFF]') || s.includes('BUFF')) return 'log-buff'
      if (s.includes('[HEAL]') || s.includes('治疗')) return 'log-heal'
      return 'log-info'
    },
    onLogWheel(e) {
      const el = e.currentTarget
      const atTop = el.scrollTop <= 0
      const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight
      if ((e.deltaY < 0 && atTop) || (e.deltaY > 0 && atBottom)) {
        e.preventDefault()
      }
    },
    handleRun() {
      if (this.$refs.arena) this.$refs.arena.applySpeed()
    },
    handleSpawnEnemy() {
      if (this.$refs.arena) this.$refs.arena.spawnEnemy()
    },
    handleReset() {
      if (this.$refs.arena) this.$refs.arena.resetGame()
    },
    // ⭐ 斗蛐蛐：打开选择配置弹窗
    openDuelSelect(target) {
      this.duelSelectTarget = target
      this.duelSearchKeyword = ''
      this.refreshSavedList()
      this.duelSelectVisible = true
    },
    closeDuelSelect() {
      this.duelSelectVisible = false
    },
    selectDuelFighter(name) {
      if (this.duelSelectTarget === 'p1') {
        this.duelP1 = name
      } else {
        this.duelP2 = name
      }
      this.duelSelectVisible = false
      this.duelResult = null
      this.handleLog('[DUEL] ' + (this.duelSelectTarget === 'p1' ? '红方' : '蓝方') + '选择了：' + name)
    },
    // 开始斗蛐蛐
    startDuel() {
      if (!this.duelP1 || !this.duelP2) {
        alert('请先选择双方配置')
        return
      }
      if (this.duelP1 === this.duelP2) {
        if (!confirm('双方是同一个配置，确定要开始吗？')) return
      }
      // 从本地存储加载双方配置
      const p1Data = this.$refs.blocklyEditor.getSavedData(this.duelP1)
      const p2Data = this.$refs.blocklyEditor.getSavedData(this.duelP2)
      if (!p1Data || !p2Data) {
        alert('配置加载失败，请重新选择')
        return
      }
      this.duelRunning = true
      this.duelResult = null
      if (this.$refs.arena) {
        this.$refs.arena.startDuel(p1Data, p2Data, this.duelP1, this.duelP2)
      }
    },
    stopDuel() {
      this.duelRunning = false
      if (this.$refs.arena) {
        this.$refs.arena.stopDuel()
      }
    },
    resetDuel() {
      if (this.duelRunning) return
      if (!confirm('确定要重置角斗场吗？将清空双方选择、竞猜和战绩。')) return
      this.duelP1 = null
      this.duelP2 = null
      this.duelBet = 'p1'
      this.duelResult = null
      this.duelStats = { wins: 0, losses: 0, draws: 0 }
      if (this.$refs.arena) {
        this.$refs.arena.stopDuel()
      }
      this.handleLog('[SYS] 角斗场已重置')
    },
    handleDuelStart() {
      this.handleLog('[DUEL] 战斗开始！')
    },
    handleDuelEnd(result) {
      this.duelRunning = false
      const winner = result.winner // 'p1' | 'p2' | 'draw'
      const winnerName = result.winnerName
      let correct = false
      if (this.duelBet === winner) {
        correct = true
        this.duelStats.wins++
      } else if (winner === 'draw') {
        this.duelStats.draws++
      } else {
        this.duelStats.losses++
      }
      this.duelResult = {
        winner,
        winnerName,
        correct
      }
      this.handleLog('[DUEL] 战斗结束！' + (winner === 'draw' ? '平局' : (winnerName + '获胜')) + (correct ? '（猜对了）' : '（猜错了）'))
    },
    handleSave() {
      // 兼容旧调用，转至弹窗流程
      this.openSaveModal()
    },
    handleLoad() {
      // 兼容旧调用，转至弹窗流程
      this.openLoadModal()
    },
    // ⭐ 存档管理：打开保存弹窗
    openSaveModal() {
      this.saveModalMode = 'save'
      this.saveName = ''
      this.saveHint = ''
      this.saveHintWarn = false
      this.searchKeyword = ''
      this.refreshSavedList()
      this.saveModalVisible = true
      this.$nextTick(() => {
        if (this.$refs.saveNameInput) this.$refs.saveNameInput.focus()
      })
    },
    // ⭐ 存档管理：打开读取弹窗
    openLoadModal() {
      this.saveModalMode = 'load'
      this.saveName = ''
      this.saveHint = ''
      this.saveHintWarn = false
      this.searchKeyword = ''
      this.refreshSavedList()
      this.saveModalVisible = true
    },
    closeSaveModal() {
      this.saveModalVisible = false
      this.saveHint = ''
    },
    refreshSavedList() {
      if (this.$refs.blocklyEditor && this.$refs.blocklyEditor.getSavedList) {
        this.savedList = this.$refs.blocklyEditor.getSavedList()
      } else {
        this.savedList = []
      }
    },
    // 执行保存（新建槽位）
    confirmSave() {
      const name = (this.saveName || '').trim()
      if (!name) {
        this.saveHint = '请输入配置名称'
        this.saveHintWarn = true
        return
      }
      // 检查重名
      const exists = this.savedList.some(item => item.name === name)
      if (exists) {
        this.saveHint = '已存在同名配置，请点击列表中的「覆盖」按钮'
        this.saveHintWarn = true
        return
      }
      const result = this.$refs.blocklyEditor.saveToLocal(name)
      this.saveHint = result.msg
      this.saveHintWarn = !result.ok
      if (result.ok) {
        this.refreshSavedList()
        this.saveName = ''
        this.handleLog('[SYS] ' + result.msg)
      }
    },
    // 覆盖已存在的配置
    confirmOverwrite(name) {
      if (!confirm('确定要覆盖配置「' + name + '」吗？')) return
      const result = this.$refs.blocklyEditor.saveToLocal(name)
      this.saveHint = result.msg
      this.saveHintWarn = !result.ok
      if (result.ok) {
        this.refreshSavedList()
        this.handleLog('[SYS] ' + result.msg)
      }
    },
    // 加载指定配置
    confirmLoad(name) {
      const result = this.$refs.blocklyEditor.loadFromLocal(name)
      this.saveHint = result.msg
      this.saveHintWarn = !result.ok
      if (result.ok) {
        this.handleLog('[SYS] ' + result.msg)
        this.closeSaveModal()
      }
    },
    // 删除指定配置
    confirmDelete(name) {
      if (!confirm('确定要删除配置「' + name + '」吗？此操作不可撤销。')) return
      const result = this.$refs.blocklyEditor.deleteSaved(name)
      this.saveHint = result.msg
      this.saveHintWarn = !result.ok
      if (result.ok) {
        this.refreshSavedList()
        this.handleLog('[SYS] ' + result.msg)
      }
    },
    // 格式化时间
    formatTime(iso) {
      if (!iso) return ''
      try {
        const d = new Date(iso)
        const pad = (n) => String(n).padStart(2, '0')
        return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
          ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
      } catch (e) {
        return ''
      }
    },
    handleArenaUpdate(config) {
      this.arenaConfig = config
    },
    handleEvaluate() {
      this.isEvaluating = true
      this.evaluationProgress = '模拟中...'
      this.evaluationError = ''
      this.resultReady = false
      setTimeout(() => {
        try {
          const result = evaluatePlayer(this.playerData, null, (progress) => {
            this.evaluationProgress = progress.message
          })
          this.evaluationResult = result
          this.isEvaluating = false
          this.handleLog('评测完成: 平均胜率 ' + result.avgWinRate + '%')
          // ⭐ 触发进度条入场动画：先以 0 宽度渲染，下一帧再过渡到真实值
          this.$nextTick(() => {
            setTimeout(() => { this.resultReady = true }, 20)
          })
        } catch (e) {
          console.error('评测失败:', e)
          this.isEvaluating = false
          this.evaluationError = '评测失败: ' + (e && e.message ? e.message : '未知错误')
          this.handleLog('[ERR] 评测失败')
        }
      }, 100)
    },
    handleQuickEvaluate() {
      this.isEvaluating = true
      this.evaluationProgress = '六维评分中...'
      this.evaluationError = ''
      this.resultReady = false
      setTimeout(() => {
        try {
          const result = quickEvaluate(this.playerData)
          this.evaluationResult = result
          this.isEvaluating = false
          this.handleLog('六维评分完成: 综合分 ' + result.avgScore)
          // ⭐ 触发进度条入场动画
          this.$nextTick(() => {
            setTimeout(() => { this.resultReady = true }, 20)
          })
        } catch (e) {
          console.error('快速评测失败:', e)
          this.isEvaluating = false
          this.evaluationError = '快速评测失败: ' + (e && e.message ? e.message : '未知错误')
          this.handleLog('[ERR] 快速评测失败')
        }
      }, 100)
    },
    // ========== 新手教程 ==========
    _tutorialResizeHandler() {
      if (this.tutorialVisible) {
        this.updateTutorialHighlight()
      }
    },
    startTutorial() {
      this.tutorialVisible = true
      this.currentTutorialStep = 0
      this.$nextTick(() => this.updateTutorialHighlight())
    },
    nextTutorialStep() {
      if (this.currentTutorialStep < this.tutorialSteps.length - 1) {
        this.currentTutorialStep++
        this.updateTutorialHighlight()
      } else {
        this.completeTutorial()
      }
    },
    prevTutorialStep() {
      if (this.currentTutorialStep > 0) {
        this.currentTutorialStep--
        this.updateTutorialHighlight()
      }
    },
    jumpTutorialStep(idx) {
      if (idx >= 0 && idx < this.tutorialSteps.length) {
        this.currentTutorialStep = idx
        this.updateTutorialHighlight()
      }
    },
    skipTutorial() {
      this.tutorialVisible = false
      this.tutorialHighlightStyle = null
      this.tutorialCardStyle = null
      this.handleLog('[SYS] 已跳过新手教程，可随时点右上角「?」重新查看')
    },
    completeTutorial() {
      this.tutorialVisible = false
      this.tutorialHighlightStyle = null
      this.tutorialCardStyle = null
      localStorage.setItem('tutorialCompleted', 'true')
      this.handleLog('[SYS] 新手教程已完成！开始设计你的战斗小球吧')
    },
    updateTutorialHighlight() {
      const step = this.tutorialSteps[this.currentTutorialStep]
      if (!step) return
      const targetSelector = step.target
      if (!targetSelector) {
        // 无目标，居中显示卡片，不高亮
        this.tutorialHighlightStyle = null
        this.tutorialCardStyle = {
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)'
        }
        return
      }
      const el = document.querySelector(targetSelector)
      if (!el) {
        this.tutorialHighlightStyle = null
        this.tutorialCardStyle = {
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)'
        }
        return
      }
      const rect = el.getBoundingClientRect()
      const padding = 6
      // 高亮框：用 box-shadow 制造四周遮罩效果
      this.tutorialHighlightStyle = {
        position: 'fixed',
        left: (rect.left - padding) + 'px',
        top: (rect.top - padding) + 'px',
        width: (rect.width + padding * 2) + 'px',
        height: (rect.height + padding * 2) + 'px'
      }
      // ⭐ 智能卡片定位：计算四个方向可用空间，选最大方向
      const cardWidth = 360
      const cardHeight = 300
      const gap = 16
      const margin = 12
      const viewportW = window.innerWidth
      const viewportH = window.innerHeight

      const spaceRight = viewportW - rect.right - gap - margin
      const spaceLeft = rect.left - gap - margin
      const spaceBottom = viewportH - rect.bottom - gap - margin
      const spaceTop = rect.top - gap - margin

      // 找出能完整放下卡片的方向
      const fitsRight = spaceRight >= cardWidth && viewportH - margin * 2 >= cardHeight
      const fitsLeft = spaceLeft >= cardWidth && viewportH - margin * 2 >= cardHeight
      const fitsBottom = spaceBottom >= cardHeight
      const fitsTop = spaceTop >= cardHeight

      let cardLeft, cardTop
      if (fitsBottom && spaceBottom >= Math.max(spaceTop, spaceRight, spaceLeft)) {
        // 下方空间最大且能放下
        cardLeft = Math.max(margin, Math.min(rect.left, viewportW - cardWidth - margin))
        cardTop = rect.bottom + gap
      } else if (fitsTop && spaceTop >= Math.max(spaceBottom, spaceRight, spaceLeft)) {
        // 上方空间最大且能放下
        cardLeft = Math.max(margin, Math.min(rect.left, viewportW - cardWidth - margin))
        cardTop = rect.top - gap - cardHeight
      } else if (fitsRight) {
        cardLeft = rect.right + gap
        cardTop = Math.max(margin, Math.min(rect.top, viewportH - cardHeight - margin))
      } else if (fitsLeft) {
        cardLeft = rect.left - gap - cardWidth
        cardTop = Math.max(margin, Math.min(rect.top, viewportH - cardHeight - margin))
      } else if (fitsBottom) {
        cardLeft = Math.max(margin, Math.min(rect.left, viewportW - cardWidth - margin))
        cardTop = rect.bottom + gap
      } else if (fitsTop) {
        cardLeft = Math.max(margin, Math.min(rect.left, viewportW - cardWidth - margin))
        cardTop = Math.max(margin, rect.top - gap - cardHeight)
      } else {
        // 都放不下：选空间最大的方向，强制 clamp
        const maxSpace = Math.max(spaceRight, spaceLeft, spaceBottom, spaceTop)
        if (maxSpace === spaceRight && spaceRight > 0) {
          cardLeft = Math.min(rect.right + gap, viewportW - cardWidth - margin)
          cardTop = Math.max(margin, Math.min(rect.top, viewportH - cardHeight - margin))
        } else if (maxSpace === spaceLeft && spaceLeft > 0) {
          cardLeft = Math.max(margin, rect.left - gap - cardWidth)
          cardTop = Math.max(margin, Math.min(rect.top, viewportH - cardHeight - margin))
        } else if (maxSpace === spaceBottom && spaceBottom > 0) {
          cardLeft = Math.max(margin, Math.min(rect.left, viewportW - cardWidth - margin))
          cardTop = Math.min(rect.bottom + gap, viewportH - cardHeight - margin)
        } else {
          // 最后兜底：垂直居中
          cardLeft = Math.max(margin, (viewportW - cardWidth) / 2)
          cardTop = Math.max(margin, (viewportH - cardHeight) / 2)
        }
      }
      this.tutorialCardStyle = {
        left: cardLeft + 'px',
        top: cardTop + 'px',
        transform: 'none'
      }
    }
  }
}
</script>

<style>
/* 全局 reset - 锁定视口高度，防止页面被撑开 */
html, body, #app {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #0a0e14;
}
* { box-sizing: border-box; }
</style>

<style scoped>
.ark-container {
  width: 100%;
  height: 100%;
  background: #0a0e14;
  font-family: 'Courier New', 'Consolas', monospace;
  color: #c8d4e0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ========== 顶部导航 ========== */
.ark-header {
  background: linear-gradient(135deg, #0d1219 0%, #141d28 100%);
  border-bottom: 1px solid #2a3a4a;
  padding: 10px 20px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.logo-box {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.logo-text {
  font-size: 20px;
  font-weight: bold;
  color: #00d4aa;
  letter-spacing: 4px;
}

.logo-sub {
  font-size: 11px;
  color: #6a8a9a;
  letter-spacing: 2px;
}

.header-status {
  font-size: 11px;
  color: #00d4aa;
  letter-spacing: 2px;
  padding: 4px 10px;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  background: rgba(0, 212, 170, 0.08);
}

/* ========== 主内容区：三栏 ========== */
.ark-main {
  flex: 1;
  display: flex;
  gap: 12px;
  padding: 12px;
  min-height: 0;
}

/* ========== 面板通用样式 ========== */
.ark-panel {
  background: linear-gradient(180deg, #0d1219 0%, #0a0e14 100%);
  border: 1px solid #2a3a4a;
  border-radius: 4px;
  overflow: hidden;
  position: relative;
  display: flex;
  flex-direction: column;
}

.ark-panel::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  width: 3px;
  height: 100%;
  background: linear-gradient(180deg, #00d4aa, #f7931a);
  z-index: 0;
  pointer-events: none;
}

.panel-header {
  position: relative;
  z-index: 1;
  background: #0d1219;
  border-bottom: 1px solid #2a3a4a;
  padding: 10px 14px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.panel-icon { color: #00d4aa; font-size: 13px; }
.panel-title { font-size: 12px; font-weight: bold; color: #e8f0f8; letter-spacing: 2px; }
.panel-divider { color: #3a5a6a; margin-left: 4px; }
.panel-sub { font-size: 11px; color: #6a8a9a; }

.panel-body {
  position: relative;
  z-index: 1;
  padding: 12px;
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

/* ========== 左栏 ========== */
.panel-left {
  flex: 0 0 400px;
  min-height: 0;
}

.left-tabs {
  position: relative;
  z-index: 1;
  display: flex;
  background: #0a0e14;
  border-bottom: 1px solid #2a3a4a;
  flex-shrink: 0;
}

.left-tab {
  flex: 1;
  background: transparent;
  border: none;
  border-right: 1px solid #2a3a4a;
  padding: 10px 8px;
  color: #5a7080;
  font-family: 'Microsoft YaHei', 'PingFang SC', sans-serif;
  font-size: 12px;
  font-weight: bold;
  letter-spacing: 1px;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
}

.left-tab:last-child { border-right: none; }

.left-tab:hover {
  background: #141d28;
  color: #c8d4e0;
}

.left-tab.active {
  background: linear-gradient(180deg, rgba(0, 212, 170, 0.12) 0%, transparent 100%);
  color: #00d4aa;
  position: relative;
}

.left-tab.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 20%;
  right: 20%;
  height: 2px;
  background: #00d4aa;
  box-shadow: 0 0 6px #00d4aa;
}

.tab-icon { font-size: 10px; }

.left-content {
  position: relative;
  z-index: 1;
  flex: 1;
  padding: 12px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.action-bar {
  display: flex;
  gap: 6px;
  margin-bottom: 10px;
  flex-shrink: 0;
}

.editor-wrapper {
  flex: 1;
  min-height: 400px;
  background: #050810;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.stats-panel {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  flex-shrink: 0;
}

.stat-box {
  flex: 1;
  background: #0d1219;
  border: 1px solid #2a3a4a;
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
}

.stat-label { font-size: 9px; color: #6a8a9a; letter-spacing: 1px; }
.stat-value {
  font-size: 12px;
  font-weight: bold;
  color: #e8f0f8;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.stat-atk { color: #f7931a; }
.stat-hp { color: #00d4aa; }

/* ========== 中栏 ========== */
.panel-center {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.arena-wrapper {
  background: #050810;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  overflow: hidden;
  flex: 1;
  min-height: 0;
  display: flex;
}

.control-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
  flex-shrink: 0;
}

/* ========== 右栏 ========== */
.panel-right {
  flex: 0 0 280px;
  min-height: 0;
}

.log-body {
  flex: 1;
  padding: 8px;
  overflow-y: auto;
  min-height: 0;
  overscroll-behavior: contain;
}

.log-content {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.log-item {
  font-size: 11px;
  color: #4a9eff;
  padding: 3px 6px;
  border-bottom: 1px solid #1a2a3a;
  word-break: break-all;
  line-height: 1.4;
  font-family: 'Courier New', monospace;
}
.log-info { color: #4a9eff; }
.log-sys { color: #00d4aa; font-weight: 600; }
.log-warn { color: #f7931a; }
.log-error { color: #e74c3c; font-weight: 600; }
.log-die { color: #c0392b; }
.log-hit { color: #e67e22; }
.log-eval { color: #9b59b6; }
.log-buff { color: #3498db; }
.log-heal { color: #2ecc71; }

.log-empty {
  font-size: 11px;
  color: #3a5a6a;
  padding: 12px 6px;
  text-align: center;
  font-style: italic;
}

.log-overflow-hint {
  margin-top: 4px;
  padding: 4px 6px;
  font-size: 10px;
  color: #f7931a;
  text-align: center;
  background: rgba(247, 147, 26, 0.08);
  border-top: 1px solid rgba(247, 147, 26, 0.3);
  letter-spacing: 0.5px;
}

/* ========== 按钮样式 ========== */
.ark-btn {
  background: #0d1219;
  border: 1px solid #3a5a6a;
  color: #c8d4e0;
  padding: 7px 14px;
  font-family: inherit;
  font-size: 11px;
  font-weight: bold;
  letter-spacing: 1px;
  cursor: pointer;
  transition: all 0.2s;
}

.ark-btn:hover {
  background: #141d28;
  border-color: #00d4aa;
  color: #00d4aa;
}

.ark-btn:disabled { opacity: 0.5; cursor: not-allowed; }

.btn-icon { color: #8090a0; margin-right: 3px; }

.btn-save { border-color: #6a8a9a; color: #b0c0d0; }
.btn-load { border-color: #6a8a9a; color: #b0c0d0; }
.btn-toggle-toolbox { border-color: #6a8a9a; color: #b0c0d0; margin-left: auto; }
.btn-action { border-color: #4a9eff; color: #4a9eff; }
.btn-enemy { border-color: #e74c3c; color: #e74c3c; }
.btn-multi { border-color: #9b59b6; color: #9b59b6; }
.btn-escape { border-color: #f7931a; color: #f7931a; }
.btn-reset { border-color: #6a8a9a; }

/* ========== 评测面板 ========== */
.eval-panel {
  background: #0d1219;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  padding: 12px;
}

.eval-actions { display: flex; gap: 8px; margin-bottom: 12px; }
.btn-eval { border-color: #00d4aa; color: #00d4aa; flex: 1; }
.btn-quick { border-color: #f7931a; color: #f7931a; }

.eval-result { margin-top: 8px; }

.result-top {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 12px;
}

.win-rate-display {
  font-size: 26px;
  font-weight: bold;
  padding: 4px 10px;
  background: #050810;
  border-radius: 2px;
}

.win-rate-display.rate-low { color: #e74c3c; }
.win-rate-display.rate-normal { color: #f7931a; }
.win-rate-display.rate-medium { color: #4a9eff; }
.win-rate-display.rate-high { color: #00d4aa; }

.rate-unit { font-size: 13px; color: #6a8a9a; margin-left: 2px; }

.debuff-info { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }

.debuff-label {
  font-size: 10px;
  padding: 3px 8px;
  border-radius: 2px;
  letter-spacing: 1px;
}

.debuff-label.label-normal { background: #1a3a2a; color: #00d4aa; }
.debuff-label.label-bonus { background: #3a2a1a; color: #f7931a; }
.debuff-label.label-medium { background: #3a2a1a; color: #f7931a; }
.debuff-label.label-high { background: #3a1a1a; color: #e67e22; }
.debuff-label.label-extreme { background: #2a1a1a; color: #c0392b; }
.debuff-label.label-block { background: #2a1a2a; color: #8e44ad; }

.debuff-effect { font-size: 11px; color: #6a8a9a; }
.bonus-effect { color: #f7931a; font-size: 11px; }

.result-list { display: flex; flex-direction: column; gap: 5px; }
.result-row { display: flex; align-items: center; gap: 8px; }
.enemy-label { width: 90px; font-size: 10px; color: #8aa0b0; display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.enemy-diff { color: #F1C40F; font-size: 9px; letter-spacing: -1px; }

/* 六维评分列表 */
.dimension-list { display: flex; flex-direction: column; gap: 7px; margin-top: 4px; }
.dimension-row { display: flex; align-items: center; gap: 8px; }
.dim-label {
  width: 70px;
  font-size: 11px;
  font-weight: bold;
  letter-spacing: 1px;
}

.progress-track {
  flex: 1;
  height: 7px;
  background: #0a0e14;
  border-radius: 1px;
  overflow: hidden;
}

.progress-fill { height: 100%; transition: width 0.6s cubic-bezier(0.4, 0, 0.2, 1); }
.progress-fill.fill-low { background: #e74c3c; }
.progress-fill.fill-normal { background: #f7931a; }
.progress-fill.fill-medium { background: #4a9eff; }
.progress-fill.fill-high { background: #00d4aa; }

.progress-num { width: 36px; font-size: 10px; color: #c8d4e0; text-align: right; }

.warning-banner {
  margin-top: 8px;
  background: #2a1a2a;
  color: #e74c3c;
  padding: 6px;
  font-size: 10px;
  text-align: center;
  border-radius: 2px;
  letter-spacing: 1px;
}

/* 评测原理说明 */
.eval-principle {
  margin-top: 12px;
  border-top: 1px solid #2a3a4a;
  padding-top: 10px;
}

.principle-toggle {
  width: 100%;
  background: transparent;
  border: 1px solid #2a3a4a;
  color: #6a8a9a;
  padding: 6px 10px;
  font-family: inherit;
  font-size: 11px;
  font-weight: bold;
  letter-spacing: 1px;
  cursor: pointer;
  border-radius: 2px;
  display: flex;
  align-items: center;
  gap: 6px;
  transition: all 0.2s;
}

.principle-toggle:hover {
  border-color: #00d4aa;
  color: #00d4aa;
}

.principle-icon {
  font-size: 9px;
  transition: transform 0.2s;
}

.principle-content {
  margin-top: 8px;
  max-height: 300px;
  overflow-y: auto;
  padding-right: 4px;
}

.principle-section {
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid #1a2a3a;
}

.principle-section:last-child {
  border-bottom: none;
  margin-bottom: 0;
}

.principle-title {
  color: #00d4aa;
  font-size: 11px;
  font-weight: bold;
  margin-bottom: 4px;
  letter-spacing: 1px;
}

.principle-text {
  color: #8aa0b0;
  font-size: 10px;
  line-height: 1.6;
}

.eval-loading {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #6a8a9a;
  font-size: 11px;
}

.loading-bar {
  width: 50px;
  height: 3px;
  background: #2a3a4a;
  border-radius: 2px;
  overflow: hidden;
  animation: loading 1s infinite;
}

@keyframes loading {
  0% { background: linear-gradient(90deg, #00d4aa 0%, transparent 100%); }
  50% { background: linear-gradient(90deg, #f7931a 0%, transparent 100%); }
  100% { background: linear-gradient(90deg, #00d4aa 0%, transparent 100%); }
}

/* 评测错误提示 */
.eval-error {
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: #2a1a1a;
  border: 1px solid #c0392b;
  border-radius: 2px;
  padding: 8px 10px;
  color: #e74c3c;
  font-size: 11px;
  letter-spacing: 0.5px;
}

.error-icon { font-size: 14px; flex-shrink: 0; }
.error-text { flex: 1; word-break: break-all; }
.error-dismiss {
  background: transparent;
  border: none;
  color: #e74c3c;
  font-size: 16px;
  cursor: pointer;
  padding: 0 4px;
  line-height: 1;
}
.error-dismiss:hover { color: #ff7675; }

/* ========== 底部状态栏 ========== */
.ark-footer {
  background: #0d1219;
  border-top: 1px solid #2a3a4a;
  padding: 6px 20px;
  display: flex;
  gap: 12px;
}

.footer-text { font-size: 10px; color: #6a8a9a; letter-spacing: 1px; }
.footer-divider { color: #3a5a6a; }

/* ========== 响应式 ========== */
/* 中等屏幕：左栏收窄，避免中栏物理场地被压缩 */
@media (max-width: 1400px) {
  .panel-left { flex: 0 0 340px; }
  .panel-right { flex: 0 0 240px; }
}

/* 小屏幕：三栏改为单栏堆叠 */
@media (max-width: 1100px) {
  .ark-main { flex-direction: column; }
  .panel-left, .panel-right, .panel-center { flex: none; min-height: 300px; }
}

/* 极小屏幕：进一步压缩 */
@media (max-width: 700px) {
  .ark-header { padding: 8px 12px; }
  .logo-text { font-size: 16px; letter-spacing: 2px; }
  .ark-main { padding: 8px; gap: 8px; }
  .panel-left, .panel-right, .panel-center { flex: none; min-height: 250px; }
}

/* ========== 存档管理弹窗 ========== */
.save-modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  backdrop-filter: blur(2px);
}

.save-modal {
  width: 420px;
  max-width: 92vw;
  max-height: 80vh;
  background: #0a0e14;
  border: 1px solid #3a5a6a;
  border-radius: 2px;
  display: flex;
  flex-direction: column;
  box-shadow: 0 8px 40px rgba(0, 0, 0, 0.6);
}

.save-modal-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid #2a3a4a;
  background: #0d1219;
}

.save-modal-title {
  color: #00d4aa;
  font-size: 13px;
  font-weight: bold;
  letter-spacing: 2px;
}

.save-modal-sub {
  color: #6a8a9a;
  font-size: 11px;
  flex: 1;
}

.save-modal-close {
  background: transparent;
  border: 1px solid #3a5a6a;
  color: #c8d4e0;
  width: 24px;
  height: 24px;
  border-radius: 2px;
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  transition: all 0.2s;
}

.save-modal-close:hover {
  border-color: #e74c3c;
  color: #e74c3c;
}

.save-modal-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 16px;
}

.save-input-row {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}

.save-name-input {
  flex: 1;
  min-width: 180px;
  background: #050810;
  border: 1px solid #2a3a4a;
  color: #c8d4e0;
  padding: 8px 10px;
  font-family: inherit;
  font-size: 12px;
  border-radius: 2px;
  outline: none;
  transition: border-color 0.2s;
}

.save-name-input:focus {
  border-color: #00d4aa;
}

.save-name-input::placeholder {
  color: #4a5a6a;
}

.btn-confirm-save {
  border-color: #00d4aa;
  color: #00d4aa;
}

.save-hint {
  width: 100%;
  font-size: 11px;
  color: #00d4aa;
  padding: 4px 0;
}

.save-hint.hint-warn {
  color: #f7931a;
}

.saved-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.saved-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  background: #0d1219;
  border: 1px solid #2a3a4a;
  border-radius: 2px;
  transition: border-color 0.2s;
}

.saved-item:hover {
  border-color: #3a5a6a;
}

.saved-item-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
  min-width: 0;
}

.saved-item-name {
  color: #c8d4e0;
  font-size: 12px;
  font-weight: bold;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.saved-item-time {
  color: #5a6a7a;
  font-size: 10px;
}

.saved-item-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.btn-mini {
  padding: 4px 8px;
  font-size: 10px;
  border-radius: 2px;
}

.btn-load-item {
  border-color: #00d4aa;
  color: #00d4aa;
}

.btn-overwrite-item {
  border-color: #f7931a;
  color: #f7931a;
}

.btn-delete-item {
  border-color: #e74c3c;
  color: #e74c3c;
}

.save-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 30px 10px;
  color: #5a6a7a;
  font-size: 12px;
}

.empty-icon {
  font-size: 24px;
  color: #3a4a5a;
}

.save-modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  border-top: 1px solid #2a3a4a;
  background: #0d1219;
}

.save-count {
  color: #6a8a9a;
  font-size: 10px;
  letter-spacing: 1px;
}

.btn-cancel {
  border-color: #6a8a9a;
  color: #b0c0d0;
}

/* ========== 斗蛐蛐面板 ========== */
.duel-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 0;
}

.duel-title {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 10px;
  border-bottom: 1px solid #2a3a4a;
  font-size: 16px;
  font-weight: bold;
  color: #e0f0ff;
  letter-spacing: 1px;
}

.duel-icon {
  color: #00d4aa;
  font-size: 14px;
}

.duel-sub {
  margin-left: auto;
  font-size: 11px;
  font-weight: normal;
  color: #6a8a9a;
  letter-spacing: 0;
}

.duel-fighters {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fighter-card {
  flex: 1;
  background: #0d1520;
  border: 2px solid #2a3a4a;
  border-radius: 4px;
  padding: 12px 8px;
  text-align: center;
  transition: all 0.2s;
}

.fighter-p1 {
  border-color: #E74C3C;
}

.fighter-p2 {
  border-color: #3498DB;
}

.fighter-label {
  font-size: 11px;
  font-weight: bold;
  letter-spacing: 2px;
  margin-bottom: 6px;
}

.fighter-p1 .fighter-label {
  color: #E74C3C;
}

.fighter-p2 .fighter-label {
  color: #3498DB;
}

.fighter-name {
  font-size: 13px;
  color: #e0f0ff;
  font-weight: bold;
  margin-bottom: 10px;
  min-height: 18px;
  word-break: break-all;
}

.btn-select-fighter {
  font-size: 11px;
  padding: 4px 8px;
}

.fighter-vs {
  font-size: 14px;
  font-weight: bold;
  color: #F1C40F;
  letter-spacing: 1px;
  text-shadow: 0 0 8px rgba(241, 196, 15, 0.5);
}

.duel-bet {
  background: #0d1520;
  border: 1px solid #2a3a4a;
  border-radius: 4px;
  padding: 12px;
}

.bet-label {
  font-size: 12px;
  color: #8ab0c0;
  margin-bottom: 10px;
  font-weight: bold;
  letter-spacing: 1px;
}

.bet-buttons {
  display: flex;
  gap: 6px;
}

.bet-btn {
  flex: 1;
  padding: 8px 4px;
  border: 2px solid #2a3a4a;
  background: transparent;
  color: #6a8a9a;
  font-family: inherit;
  font-size: 11px;
  font-weight: bold;
  cursor: pointer;
  border-radius: 3px;
  transition: all 0.2s;
  word-break: break-all;
}

.bet-btn:hover {
  border-color: #4a6a8a;
  color: #a0c0d0;
}

.bet-btn.active.bet-p1 {
  border-color: #E74C3C;
  color: #E74C3C;
  background: rgba(231, 76, 60, 0.1);
}

.bet-btn.active.bet-p2 {
  border-color: #3498DB;
  color: #3498DB;
  background: rgba(52, 152, 219, 0.1);
}

.bet-btn.active.bet-draw {
  border-color: #F1C40F;
  color: #F1C40F;
  background: rgba(241, 196, 15, 0.1);
}

.duel-actions {
  display: flex;
  gap: 8px;
}

.btn-duel-start {
  flex: 1;
  font-size: 14px;
  padding: 12px;
  background: linear-gradient(135deg, #E74C3C, #9B59B6);
  border-color: transparent;
  color: #fff;
  letter-spacing: 2px;
  font-weight: bold;
}

.btn-duel-start:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 20px rgba(231, 76, 60, 0.4);
}

.btn-duel-start:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-duel-stop {
  padding: 12px 16px;
  flex-shrink: 0;
}

.btn-duel-reset {
  padding: 12px 16px;
  background: rgba(106, 138, 154, 0.15);
  border: 1px solid #6a8a9a;
  color: #c8d4e0;
  font-family: inherit;
  font-size: 12px;
  letter-spacing: 1px;
  border-radius: 3px;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-duel-reset:hover:not(:disabled) {
  background: rgba(106, 138, 154, 0.3);
  border-color: #8aa8b8;
  color: #e0f0ff;
}

.btn-duel-reset:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 玩法说明折叠 */
.duel-hint-toggle {
  margin-top: 12px;
}

.hint-toggle-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  background: transparent;
  border: none;
  color: #6a8a9a;
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  letter-spacing: 1px;
  padding: 4px 0;
  transition: color 0.2s;
}

.hint-toggle-btn:hover {
  color: #00d4aa;
}

.hint-toggle-icon {
  font-size: 9px;
  transition: transform 0.2s;
}

.duel-hint {
  margin-top: 6px;
  font-size: 11px;
  color: #6a8a9a;
  line-height: 1.6;
  padding: 8px;
  background: #0a1018;
  border-radius: 3px;
  border-left: 3px solid #2a3a4a;
  animation: hintExpand 0.25s ease-out;
}

@keyframes hintExpand {
  0% { opacity: 0; transform: translateY(-4px); }
  100% { opacity: 1; transform: translateY(0); }
}

.duel-result {
  background: #0d1520;
  border: 2px solid;
  border-radius: 4px;
  padding: 16px;
  text-align: center;
  animation: duelResultPop 0.5s ease-out;
}

@keyframes duelResultPop {
  0% { transform: scale(0.8); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}

.duel-result.result-win {
  border-color: #2ECC71;
  box-shadow: 0 0 20px rgba(46, 204, 113, 0.3);
}

.duel-result.result-lose {
  border-color: #E74C3C;
}

.result-title {
  font-size: 18px;
  font-weight: bold;
  color: #e0f0ff;
  margin-bottom: 8px;
  letter-spacing: 1px;
}

.result-bet {
  font-size: 14px;
  margin-bottom: 8px;
}

.result-win .result-bet {
  color: #2ECC71;
}

.result-lose .result-bet {
  color: #E74C3C;
}

.result-stats {
  font-size: 11px;
  color: #6a8a9a;
  letter-spacing: 1px;
}

.duel-hint {
  font-size: 11px;
  color: #6a8a9a;
  line-height: 1.6;
  padding: 8px;
  background: #0a1018;
  border-radius: 3px;
  border-left: 3px solid #2a3a4a;
}

.selected-item {
  background: rgba(52, 152, 219, 0.08);
  border-color: #3498DB;
}

.duel-modal .save-modal-body {
  max-height: 400px;
}

/* ========== 顶部教程按钮 ========== */
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.header-tutorial-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: rgba(0, 212, 170, 0.1);
  border: 1px solid #00d4aa;
  border-radius: 3px;
  color: #00d4aa;
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  letter-spacing: 1px;
  transition: all 0.2s;
}

.header-tutorial-btn:hover {
  background: rgba(0, 212, 170, 0.2);
  box-shadow: 0 0 12px rgba(0, 212, 170, 0.4);
}

.tutorial-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  background: #00d4aa;
  color: #0a0e14;
  border-radius: 50%;
  font-weight: bold;
  font-size: 11px;
}

.tutorial-text {
  letter-spacing: 2px;
}

/* ========== 新手教程遮罩与高亮 ========== */
.tutorial-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  z-index: 9999;
  pointer-events: none; /* 容器不拦截事件，子元素按需开启 */
}

.tutorial-mask {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.7);
  backdrop-filter: blur(2px);
  pointer-events: auto; /* 拦截点击，跳过教程 */
}

.tutorial-spotlight {
  border: 2px solid #00d4aa;
  border-radius: 4px;
  box-shadow:
    0 0 0 9999px rgba(0, 0, 0, 0.7),
    0 0 20px rgba(0, 212, 170, 0.6),
    inset 0 0 10px rgba(0, 212, 170, 0.3);
  pointer-events: none; /* 不拦截，让高亮元素可交互 */
  z-index: 1;
  animation: spotlightPulse 2s ease-in-out infinite;
}

@keyframes spotlightPulse {
  0%, 100% { box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.7), 0 0 20px rgba(0, 212, 170, 0.6), inset 0 0 10px rgba(0, 212, 170, 0.3); }
  50% { box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.7), 0 0 30px rgba(0, 212, 170, 0.9), inset 0 0 15px rgba(0, 212, 170, 0.5); }
}

/* ========== 教程卡片 ========== */
.tutorial-card {
  position: fixed;
  width: 360px;
  max-height: calc(100vh - 24px);
  background: linear-gradient(180deg, #0d1219 0%, #0a0e14 100%);
  border: 1px solid #00d4aa;
  border-radius: 6px;
  box-shadow:
    0 0 0 1px rgba(0, 212, 170, 0.2),
    0 10px 40px rgba(0, 0, 0, 0.8),
    0 0 60px rgba(0, 212, 170, 0.15);
  z-index: 2;
  overflow: hidden;
  pointer-events: auto; /* 卡片可交互 */
  display: flex;
  flex-direction: column;
  animation: tutorialCardIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.tutorial-card-body {
  padding: 16px;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

@keyframes tutorialCardIn {
  0% { opacity: 0; transform: scale(0.9) translateY(10px); }
  100% { opacity: 1; }
}

.tutorial-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 14px;
  background: rgba(0, 212, 170, 0.08);
  border-bottom: 1px solid rgba(0, 212, 170, 0.2);
}

.tutorial-step-badge {
  font-size: 11px;
  color: #00d4aa;
  letter-spacing: 1px;
  font-weight: bold;
}

.tutorial-skip-btn {
  background: transparent;
  border: none;
  color: #6a8a9a;
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  letter-spacing: 1px;
  padding: 2px 6px;
  border-radius: 2px;
  transition: all 0.2s;
}

.tutorial-skip-btn:hover {
  color: #e74c3c;
  background: rgba(231, 76, 60, 0.1);
}

.tutorial-title {
  font-size: 15px;
  font-weight: bold;
  color: #e0f0ff;
  margin-bottom: 12px;
  letter-spacing: 1px;
  border-left: 3px solid #00d4aa;
  padding-left: 10px;
}

.tutorial-svg {
  display: flex;
  justify-content: center;
  padding: 8px 0 12px;
  background: rgba(255, 255, 255, 0.02);
  border-radius: 4px;
  margin-bottom: 12px;
}

.tutorial-content {
  font-size: 12px;
  line-height: 1.7;
  color: #c8d4e0;
  margin-bottom: 10px;
}

.tutorial-hint {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 8px 10px;
  background: rgba(243, 147, 26, 0.08);
  border-left: 2px solid #f39c12;
  border-radius: 2px;
  font-size: 11px;
  color: #f3aa47;
  line-height: 1.5;
}

.hint-icon {
  color: #f39c12;
  flex-shrink: 0;
}

.tutorial-card-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: rgba(0, 0, 0, 0.3);
  border-top: 1px solid #2a3a4a;
}

.tutorial-btn {
  background: transparent;
  border: 1px solid #2a3a4a;
  color: #c8d4e0;
  cursor: pointer;
  font-family: inherit;
  font-size: 12px;
  padding: 6px 14px;
  border-radius: 3px;
  letter-spacing: 1px;
  transition: all 0.2s;
}

.tutorial-btn:hover:not(:disabled) {
  border-color: #00d4aa;
  color: #00d4aa;
}

.tutorial-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.tutorial-btn-next {
  background: rgba(0, 212, 170, 0.15);
  border-color: #00d4aa;
  color: #00d4aa;
  font-weight: bold;
}

.tutorial-btn-next:hover:not(:disabled) {
  background: rgba(0, 212, 170, 0.3);
  box-shadow: 0 0 10px rgba(0, 212, 170, 0.4);
}

.tutorial-dots {
  display: flex;
  gap: 6px;
  align-items: center;
}

.tutorial-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #2a3a4a;
  cursor: pointer;
  transition: all 0.2s;
}

.tutorial-dot:hover {
  background: #6a8a9a;
}

.tutorial-dot.done {
  background: #6a8a9a;
}

.tutorial-dot.active {
  background: #00d4aa;
  transform: scale(1.3);
  box-shadow: 0 0 8px rgba(0, 212, 170, 0.6);
}
</style>