import { STANDARD_ENEMIES } from './src/utils/standardEnemies.js'
import { evaluatePlayer } from './src/utils/evaluator.js'

// 空配置玩家（基准线）
const emptyPlayer = {
  speedX: 3, speedY: -2, attack: 10, hp: 100,
  bounceAngle: 0, bounceSpeed: 0.8,
  everySecondsActions: [], onKillActions: [], onDamageTakenActions: [],
  whenHpBelowActions: [], nearbyEnemyActions: [], onCollisionActions: [], onEnergyFullActions: []
}

console.log('========== 空配置玩家 vs 全部敌人 ==========')
const emptyResult = evaluatePlayer(emptyPlayer, null, (p) => process.stdout.write('.'))
console.log('\n')
for (const r of emptyResult.results) {
  console.log(`  ${r.enemyName} (${r.enemyDifficulty}): ${r.winRate}%`)
}
console.log('平均胜率:', emptyResult.avgWinRate + '%')

// 用每个标准兵作为玩家，两两对战
console.log('\n========== 标准兵两两对战 ==========')
const enemyList = Object.values(STANDARD_ENEMIES)
for (const playerEnemy of enemyList) {
  console.log(`\n--- 玩家: ${playerEnemy.name} (${playerEnemy.difficulty}) ---`)
  const result = evaluatePlayer(playerEnemy.logic, null, (p) => process.stdout.write('.'))
  console.log('')
  for (const r of result.results) {
    const tag = r.enemyName === playerEnemy.name ? ' [自打]' : ''
    console.log(`  vs ${r.enemyName} (${r.enemyDifficulty}): ${r.winRate}%${tag}`)
  }
  console.log('平均胜率:', result.avgWinRate + '%')
}
