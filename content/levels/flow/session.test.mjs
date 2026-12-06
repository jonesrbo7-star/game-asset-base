import assert from 'node:assert/strict';
import { test } from 'node:test';
import { levelPack } from '../catalog.mjs';
import { createSession, Phase } from './session.mjs';

function idle(scoreText = '') {
  return {
    isWaveResolved: () => false,
    isShieldDepleted: () => false,
    isShieldIntact: () => true,
    readScoreText: () => scoreText,
  };
}

function resolving(scoreText = '外部分数') {
  return {
    isWaveResolved: () => true,
    isShieldDepleted: () => false,
    isShieldIntact: () => true,
    readScoreText: () => scoreText,
  };
}

test('开始后进入第 1 波，再次开始会被拒绝', () => {
  const content = structuredClone(levelPack);
  const session = createSession(content);
  content.waves[0].title = '被改掉';
  assert.equal(session.getPresentation().primaryLabel, '开始');
  assert.equal(session.start().ok, true);
  assert.equal(session.getState().phase, Phase.PLAYING);
  assert.equal(session.getState().waveNumber, 1);
  assert.equal(session.getWave().title, '左中试探');
  assert.equal(session.start().code, 'bad-phase');
});

test('暂停冻住外部快照和时钟，继续后从原值接着走', () => {
  const session = createSession(levelPack);
  session.start();
  session.tick(1, idle());
  const world = { comets: [{ x: 0.2, hp: 2 }], scoreText: '50' };
  assert.equal(session.pause(world).ok, true);
  world.comets[0].hp = 0;
  session.tick(5, { ...resolving(), isShieldDepleted: () => true });
  const frozen = session.getState();
  assert.equal(frozen.phase, Phase.PAUSED);
  assert.equal(frozen.runClock, 1);
  assert.equal(frozen.waveClock, 1);
  assert.equal(frozen.waveNumber, 1);
  assert.equal(frozen.heldWorld.comets[0].hp, 2);
  const resumed = session.resume();
  assert.equal(resumed.world.comets[0].hp, 2);
  resumed.world.comets[0].hp = 9;
  assert.equal(session.getState().heldWorld, null);
  session.tick(0.5, idle());
  assert.equal(session.getState().runClock, 1.5);
  assert.equal(session.getState().waveClock, 1.5);
  assert.equal(session.getState().waveNumber, 1);
});

test('失焦会冻结，获得焦点不会继续', () => {
  const reasons = [];
  const session = createSession(levelPack, {
    onPause: ({ reason }) => reasons.push(reason),
    onResume: ({ from }) => reasons.push(from),
  });
  session.start();
  session.tick(0.25, idle());
  assert.equal(session.notifyBlur(undefined).code, 'bad-snapshot');
  assert.equal(session.getState().phase, Phase.PLAYING);
  assert.equal(session.notifyBlur({ marker: 1 }).phase, Phase.UNFOCUSED);
  assert.deepEqual(reasons, ['blur']);
  session.tick(3, resolving());
  assert.equal(session.notifyFocus().resumed, false);
  assert.equal(session.getState().phase, Phase.UNFOCUSED);
  assert.equal(session.getState().runClock, 0.25);
  assert.equal(session.resume().from, Phase.UNFOCUSED);
  assert.equal(session.getState().phase, Phase.PLAYING);
  assert.deepEqual(reasons, ['blur', Phase.UNFOCUSED]);
});

test('用户暂停期间再失焦，仍然保持暂停和原来的快照', () => {
  const session = createSession(levelPack);
  session.start();
  session.pause({ marker: 'user' });
  const blurred = session.notifyBlur({ marker: 'blur' });
  assert.equal(blurred.unchanged, true);
  assert.equal(session.getState().phase, Phase.PAUSED);
  assert.equal(session.getState().heldWorld.marker, 'user');
  assert.equal(session.getState().focused, false);
});

test('清场逐波推进，第 10 波清完且护盾仍在才胜利', () => {
  const events = [];
  const session = createSession(levelPack, {
    onEnterWave: ({ reason, waveNumber }) => events.push(`${reason}:${waveNumber}`),
    onWaveCleared: ({ waveNumber }) => events.push(`clear:${waveNumber}`),
    onVictory: ({ waveNumber, scoreText }) => events.push(`victory:${waveNumber}:${scoreText}`),
  });
  session.start();
  for (let step = 0; step < 9; step += 1) {
    const result = session.tick(0.2, resolving('不计'));
    assert.equal(result.advanced, true);
    assert.equal(result.to, step + 2);
  }
  assert.equal(session.getState().waveNumber, 10);
  assert.equal(session.getState().phase, Phase.PLAYING);
  const won = session.tick(0.2, resolving('终局分数'));
  assert.equal(won.outcome.kind, 'victory');
  assert.equal(session.getPresentation().scoreText, '终局分数');
  assert.equal(session.getPresentation().primaryAction, 'restart');
  assert.equal(events[0], 'start:1');
  assert.equal(events.at(-1), 'victory:10:终局分数');
  assert.equal(events.filter((event) => event.startsWith('clear:')).length, 10);
  assert.equal(events.some((event) => event.startsWith('advance:11')), false);
  session.tick(1, resolving());
  assert.equal(session.getState().phase, Phase.VICTORY);
});

test('护盾归零优先于清场，失败界面带上波次和外部分数', () => {
  const session = createSession(levelPack);
  session.start();
  session.tick(0.2, resolving());
  const ended = session.tick(0.4, {
    isWaveResolved: () => true,
    isShieldDepleted: () => true,
    isShieldIntact: () => true,
    readScoreText: () => '记分板',
  });
  assert.equal(ended.outcome.kind, 'defeat');
  assert.equal(ended.outcome.waveNumber, 2);
  const screen = session.getPresentation();
  assert.equal(screen.title, '轨道静默了');
  assert.equal(screen.waveNumber, 2);
  assert.equal(screen.scoreText, '记分板');
  assert.equal(screen.resultFields.includes('wave'), true);
});

test('终波已清但护盾查询不是仍在时，不进入胜利，也没有第 11 波', () => {
  const session = createSession(levelPack);
  session.start();
  for (let step = 0; step < 9; step += 1) session.tick(0, resolving());
  const held = session.tick(0, {
    isWaveResolved: () => true,
    isShieldDepleted: () => false,
    isShieldIntact: () => false,
    readScoreText: () => '',
  });
  assert.equal(held.hold, 'shield-not-intact');
  assert.equal(session.getState().phase, Phase.PLAYING);
  assert.equal(session.getState().waveNumber, 10);
});

test('重新开始回到第 1 波并丢弃暂停快照，开始界面不能重新开始', () => {
  const session = createSession(levelPack);
  assert.equal(session.restart().code, 'use-start');
  session.start();
  session.tick(2, idle());
  session.pause({ marker: 1 });
  const again = session.restart();
  assert.equal(again.restored, false);
  assert.equal(again.playerAnchorId, 'player-start');
  assert.equal(session.getState().waveNumber, 1);
  assert.equal(session.getState().runClock, 0);
  assert.equal(session.getState().heldWorld, null);
  assert.equal(session.getState().phase, Phase.PLAYING);
});

test('非法时间增量和缺少查询都不会推进时钟', () => {
  const session = createSession(levelPack);
  session.start();
  assert.equal(session.tick(-1, idle()).code, 'bad-dt');
  assert.equal(session.tick(1, {}).code, 'bad-queries');
  assert.equal(session.getState().runClock, 0);
  session.tick(0.5, idle());
  assert.equal(session.getClocks().running, true);
  assert.equal(session.getClocks().runClock, 0.5);
});
