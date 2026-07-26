import { STANDARD_ENEMIES } from './src/utils/standardEnemies.js'
import { evaluatePlayer } from './src/utils/evaluator.js'

const playerLogic = {
  speedX: 3, speedY: -2, attack: 10, hp: 100,
  bounceAngle: 0, bounceSpeed: 0.8,
  everySecondsActions: [], onKillActions: [], onDamageTakenActions: [],
  whenHpBelowActions: [], nearbyEnemyActions: [], onCollisionActions: [], onEnergyFullActions: []
}

console.log('测试单场战斗 - 守卫...')
const result = evaluatePlayer(playerLogic, 'guardian', (p) => {
  console.log(p.message)
})
console.log('\n结果:')
console.log(JSON.stringify(result.results[0], null, 2))
