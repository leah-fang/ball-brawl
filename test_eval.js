import { evaluatePlayer } from './src/utils/evaluator.js'

const playerLogic = {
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
  onCollisionActions: [],
  onEnergyFullActions: []
}

console.log('开始评测...')
const result = evaluatePlayer(playerLogic, null, (p) => {
  console.log(p.message)
})

console.log('\n=== 评测结果 ===')
console.log('平均胜率:', result.avgWinRate + '%')
console.log('总场次:', result.totalMatches)
for (const r of result.results) {
  console.log(`  ${r.enemyName} (${r.enemyDifficulty}): ${r.winRate}% (${r.wins}胜 ${r.losses}负 ${r.draws}平)`)
}
