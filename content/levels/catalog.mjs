/**
 * 横版波次关卡的唯一数据源。
 * 布局、节奏、挑战和界面文案写在这里。
 * 伤害、生命、护盾点数、分数、生成数量、成长、难度曲线、碰撞和敌人 AI 不写在这里。
 * 运行 `node content/levels/render-diagrams.mjs` 会把本文件导出成 JSON、布局图和节奏注释。
 */

const playback = 'announce-once-then-cycle-until-quota';

function documents(id) {
  return {
    data: `waves/${id}.json`,
    layoutAndPacing: `waves/${id}.md`,
    layoutSvg: `waves/${id}.svg`,
    layoutHeading: '布局图',
    pacingHeading: '节奏注释',
  };
}

function waveShell(number, title, extra) {
  const id = `wave-${String(number).padStart(2, '0')}`;
  return {
    id,
    number,
    title,
    final: number === 10,
    camera: 'fixed',
    enemyType: 'lava-comet',
    enemyRule: 'specs/spec.md#2.7.5',
    documents: documents(id),
    ...extra,
  };
}

export const levelPack = {
  schemaVersion: 1,
  id: 'side-scroll-wave-content',
  title: '横版波次关卡内容',
  generatedFrom: 'catalog.mjs',
  outputDirectory: 'content/levels',
  outputDirectoryReason: '规格没有指定关卡输出目录，因此使用 content/levels/ 存放布局、节奏、挑战、胜负和开始、暂停、继续流程。',
  specPath: 'specs/spec.md',
  specCommit: 'c46e04299fd3e7a94dccaaffc4dea9e752568894',
  template: {
    repository: 'https://github.com/jonesrbo7-star/opengame',
    path: 'templates/games/comet-guard',
    commit: 'ea55c73cc96c466b317fcfa50458babc8d68f9dd',
    mapping: '把该模板的守点、波次、护盾与射击循环映射到固定镜头的横版单屏。本目录不含模板源代码。',
  },
  finalWaveNumber: 10,
  requiredAttackers: [
    {
      id: 'lava-comet',
      name: '熔岩彗星',
      rule: 'specs/spec.md#2.7.5',
      note: '唯一必验来袭目标。只标明类型和入口，不写生命、速度或 AI。',
    },
  ],
  ruleRefs: {
    loop: 'specs/spec.md#2.7.1',
    waves: 'specs/spec.md#2.7.2',
    outcome: 'specs/spec.md#2.7.3',
    pause: 'specs/spec.md#2.11',
    attacker: 'specs/spec.md#2.7.5',
    sideView: 'specs/spec.md#2.4',
  },
  outOfScope: [
    '碰撞检测与物理',
    '伤害、生命、护盾点数、分数、生成数量、成长和难度曲线',
    '敌人 AI',
  ],
  arena: {
    id: 'kestrel-side-arena',
    name: '横版星轨',
    camera: {
      mode: 'fixed',
      note: '整关同一取景。波次切换不移动镜头。',
    },
    space: {
      xAxis: 'right',
      yAxis: 'down',
      origin: 'top-left',
      note: '坐标是画布宽高的比例，不是像素，也不是伤害或速度。',
    },
    documents: {
      data: 'arena.json',
      layout: 'diagrams/arena.md',
      layoutSvg: 'diagrams/arena.svg',
      layoutHeading: '布局图',
    },
    regions: {
      hud: {
        x: 0.04,
        y: 0.02,
        w: 0.92,
        h: 0.1,
        role: 'hud-reserve',
        note: '留给分数、波次和护盾的显示。本包不绘制 HUD，也不写那些数值。',
      },
      playfield: {
        x: 0.08,
        y: 0.16,
        w: 0.84,
        h: 0.6,
        role: 'movement',
        note: '玩家可活动范围，宽于高。本包不实现位移。',
      },
      ground: {
        x: 0,
        y: 0.8,
        w: 1,
        h: 0.2,
        role: 'horizon',
        note: '水平参考地面。来袭目标从左右进入，而不是从地面里长出来。',
      },
    },
    anchors: {
      station: {
        id: 'station',
        role: 'protected',
        x: 0.5,
        y: 0.72,
        w: 0.14,
        h: 0.16,
        note: '被保护对象的中心。底边贴在地面线上，左右都能被来袭目标接近。碰撞不在本包。',
      },
      playerStart: {
        id: 'player-start',
        role: 'player',
        x: 0.36,
        y: 0.56,
        note: '开始和重新开始时的角色锚点。暂停、失焦和进入下一波都不回到这里。',
      },
    },
    lanes: [
      { id: 'high', name: '高空', y: 0.28 },
      { id: 'mid', name: '中层', y: 0.48 },
      { id: 'low', name: '贴地', y: 0.68 },
    ],
    gates: [
      { id: 'gate-left-high', side: 'left', lane: 'high', x: -0.04, y: 0.28, approach: 'toward-station' },
      { id: 'gate-left-mid', side: 'left', lane: 'mid', x: -0.04, y: 0.48, approach: 'toward-station' },
      { id: 'gate-left-low', side: 'left', lane: 'low', x: -0.04, y: 0.68, approach: 'toward-station' },
      { id: 'gate-right-high', side: 'right', lane: 'high', x: 1.04, y: 0.28, approach: 'toward-station' },
      { id: 'gate-right-mid', side: 'right', lane: 'mid', x: 1.04, y: 0.48, approach: 'toward-station' },
      { id: 'gate-right-low', side: 'right', lane: 'low', x: 1.04, y: 0.68, approach: 'toward-station' },
    ],
    corridor: {
      intent: 'toward-station',
      note: '每道门到空间站中心的直线只表示接近方向，不是物理轨迹，也不是敌人 AI。',
    },
  },
  copy: {
    titleScreen: {
      eyebrow: '横版守点',
      title: '彗星守卫',
      heading: '守住最后的光',
      body: '在横版星轨上拦截熔岩彗星，保护轨道空间站，从第 1 波打到第 10 波。',
      primaryLabel: '开始',
      primaryAction: 'start',
    },
    paused: {
      title: '暂停',
      body: '暂停期间不结算新的伤害、不推进波次、不改分数。射击冷却、生成计时和其余游戏内计时都冻结。来袭目标的位置与生命保持暂停前的快照。音乐和音效由音频系统在收到暂停通知后停止。',
      primaryLabel: '继续',
      primaryAction: 'resume',
      secondaryLabel: '重新开始',
      secondaryAction: 'restart',
    },
    unfocused: {
      title: '已离开',
      body: '窗口失去焦点，进度和计时已冻结。回到游戏后选择继续。获得焦点本身不会继续。',
      primaryLabel: '继续',
      primaryAction: 'resume',
      secondaryLabel: '重新开始',
      secondaryAction: 'restart',
    },
    victory: {
      title: '轨道守住了',
      body: '第 10 波的来袭目标已经全部清除，护盾仍在。',
      primaryLabel: '重新开始',
      primaryAction: 'restart',
    },
    defeat: {
      title: '轨道静默了',
      body: '护盾已归零。',
      primaryLabel: '重新开始',
      primaryAction: 'restart',
      resultFields: ['wave', 'external-score-label'],
    },
    controls: {
      pause: ['P', 'Esc', '暂停控件'],
      resume: ['继续控件'],
      start: ['开始控件'],
      restart: ['重新开始控件'],
    },
    focusRule: '获得焦点不会继续，必须再调用继续。',
  },
  waves: [
    waveShell(1, '左中试探', {
      challenge: {
        summary: '只从左侧中层进入，用来认识水平地面、空间站和单侧拦截。',
        playerTask: '守在空间站左前方，沿水平方向微调，拦住左中门进来的熔岩彗星。',
        stationExposure: '这一波只有空间站左侧中层对着入口，右侧和上下走廊没有新目标。',
        sidePattern: 'left-only',
        activeGates: ['gate-left-mid'],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w1-announce', kind: 'announce', note: '宣告第 1 波。这一拍不生成。' },
          {
            id: 'w1-spawn',
            kind: 'spawn',
            cadence: 'sparse',
            emits: 'one',
            gates: ['gate-left-mid'],
            note: '只开左中门。一架进入后留出空窗，再放下一架。循环这一拍，直到配额用尽。',
          },
          {
            id: 'w1-resolve',
            kind: 'resolve',
            note: '应生成的目标都已生成，且都已击毁或离开可碰撞状态，才进入下一波。',
          },
        ],
      },
    }),
    waveShell(2, '左翼上下', {
      challenge: {
        summary: '仍然只有左侧，但在高空和贴地之间交替，迫使玩家离开中层。',
        playerTask: '跟着入口改高度，不要停在左中。',
        stationExposure: '空间站左上和左下交替暴露，右侧没有入口。',
        sidePattern: 'left-only',
        activeGates: ['gate-left-high', 'gate-left-low'],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w2-announce', kind: 'announce', note: '宣告第 2 波。这一拍不生成。' },
          {
            id: 'w2-spawn',
            kind: 'spawn',
            cadence: 'alternating',
            emits: 'one',
            gates: ['gate-left-high', 'gate-left-low'],
            note: '高空与贴地轮流，同一时刻只有一条走廊有新入口。循环到配额用尽。',
          },
          {
            id: 'w2-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(3, '换边', {
      challenge: {
        summary: '先左中、后右中，中间有一次换边空窗。',
        playerTask: '利用空窗横穿到空间站另一侧，不要在右侧已经开始进入时还留在左边。',
        stationExposure: '前段暴露左侧，后段暴露右侧，同一拍只有一侧。',
        sidePattern: 'both',
        activeGates: ['gate-left-mid', 'gate-right-mid'],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w3-announce', kind: 'announce', note: '宣告第 3 波。这一拍不生成。' },
          {
            id: 'w3-left',
            kind: 'spawn',
            cadence: 'sparse',
            emits: 'one',
            gates: ['gate-left-mid'],
            note: '循环的前段只从左中放入一架。',
          },
          { id: 'w3-lull', kind: 'lull', note: '换边空窗。这一拍不生成，留给玩家横穿到空间站右侧。' },
          {
            id: 'w3-right',
            kind: 'spawn',
            cadence: 'sparse',
            emits: 'one',
            gates: ['gate-right-mid'],
            note: '循环的后段只从右中放入一架。然后若配额未尽，再从左中开始下一圈。',
          },
          {
            id: 'w3-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(4, '中层对进', {
      challenge: {
        summary: '左右中层成对进入，不再给换边空窗。',
        playerTask: '留在空间站附近兼顾两侧，不要追到某一侧的门外。',
        stationExposure: '左右中层同时对着空间站。',
        sidePattern: 'both',
        activeGates: ['gate-left-mid', 'gate-right-mid'],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w4-announce', kind: 'announce', note: '宣告第 4 波。这一拍不生成。' },
          {
            id: 'w4-pair',
            kind: 'spawn',
            cadence: 'paired',
            emits: 'one-per-gate-together',
            gates: ['gate-left-mid', 'gate-right-mid'],
            note: '左右中门同时各进一架，中间不留换边空窗。循环到配额用尽。',
          },
          {
            id: 'w4-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(5, '三路齐射', {
      challenge: {
        summary: '左高、右中、左低同一拍打开，是高强度战斗的取景波。',
        playerTask: '留在空间站前方处理已经靠近的目标，不要追着单一走廊离开。',
        stationExposure: '左上、左下和右中三条走廊同时指向空间站。',
        sidePattern: 'both',
        activeGates: ['gate-left-high', 'gate-right-mid', 'gate-left-low'],
        acceptanceScene: true,
        acceptanceNote: '本波是高强度战斗的取景布局：第 5 波，左高、右中、左低三条走廊在同一拍打开，使画面能够同时存在多名可攻击目标。人数由生成系统落实，本包不写人数。',
      },
      pacing: {
        playback,
        beats: [
          { id: 'w5-announce', kind: 'announce', note: '宣告第 5 波。这一拍不生成。' },
          {
            id: 'w5-volley-a',
            kind: 'spawn',
            cadence: 'volley',
            emits: 'one-per-gate-together',
            gates: ['gate-left-high', 'gate-right-mid', 'gate-left-low'],
            note: '同一拍打开左高、右中、左低。三扇门同时各进一架。',
          },
          { id: 'w5-lull', kind: 'lull', note: '短空窗，只隔开两组齐射，不改回单发。' },
          {
            id: 'w5-volley-b',
            kind: 'spawn',
            cadence: 'volley',
            emits: 'one-per-gate-together',
            gates: ['gate-left-high', 'gate-right-mid', 'gate-left-low'],
            note: '再齐射同一组三道门。配额未尽时，整段循环再来一圈。',
          },
          {
            id: 'w5-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(6, '贴地夹击', {
      challenge: {
        summary: '左右贴地走廊轮流，节奏比普通交替更密。',
        playerTask: '把拦截高度降到贴地走廊，停在高空会让底座一侧空出来。',
        stationExposure: '空间站与地面相接的左右两侧。',
        sidePattern: 'both',
        activeGates: ['gate-left-low', 'gate-right-low'],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w6-announce', kind: 'announce', note: '宣告第 6 波。这一拍不生成。' },
          {
            id: 'w6-packed',
            kind: 'spawn',
            cadence: 'packed',
            emits: 'one',
            gates: ['gate-left-low', 'gate-right-low'],
            note: '左右贴地门轮流，每次一架。门与门之间的空窗短于第 2 波的轮流。循环到配额用尽。',
          },
          {
            id: 'w6-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(7, '高空后压', {
      challenge: {
        summary: '高空走廊先单侧疏落，换边后再单侧，最后才两侧同时。',
        playerTask: '前两段利用空窗换边，最后一段回到空间站上方，同时看左右高门。',
        stationExposure: '前段只有一侧高空；最后一拍左右高空同时指向空间站顶部。',
        sidePattern: 'both',
        activeGates: ['gate-left-high', 'gate-right-high'],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w7-announce', kind: 'announce', note: '宣告第 7 波。这一拍不生成。' },
          {
            id: 'w7-left',
            kind: 'spawn',
            cadence: 'sparse',
            emits: 'one',
            gates: ['gate-left-high'],
            note: '圈首从左高放入一架。',
          },
          { id: 'w7-lull-a', kind: 'lull', note: '第一次换边空窗。这一拍不生成。' },
          {
            id: 'w7-right',
            kind: 'spawn',
            cadence: 'sparse',
            emits: 'one',
            gates: ['gate-right-high'],
            note: '右高放入一架。',
          },
          { id: 'w7-lull-b', kind: 'lull', note: '回到空间站上方的空窗。这一拍不生成。' },
          {
            id: 'w7-pair',
            kind: 'spawn',
            cadence: 'paired',
            emits: 'one-per-gate-together',
            gates: ['gate-left-high', 'gate-right-high'],
            note: '圈尾左右高门同时各进一架。配额未尽就从左高再开始一圈。',
          },
          {
            id: 'w7-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(8, '左右齐转', {
      challenge: {
        summary: '整侧三门齐射，空窗后换到另一侧，再齐射，再换回左侧齐射一次。',
        playerTask: '空窗时横移到即将齐射的一侧，齐射时不要留在没有入口的那一侧。',
        stationExposure: '每次齐射都是整侧三层对着空间站，另一侧在该拍没有新入口。',
        sidePattern: 'both',
        activeGates: [
          'gate-left-high',
          'gate-left-mid',
          'gate-left-low',
          'gate-right-high',
          'gate-right-mid',
          'gate-right-low',
        ],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w8-announce', kind: 'announce', note: '宣告第 8 波。这一拍不生成。' },
          {
            id: 'w8-left-a',
            kind: 'spawn',
            cadence: 'volley',
            emits: 'one-per-gate-together',
            gates: ['gate-left-high', 'gate-left-mid', 'gate-left-low'],
            note: '左侧高、中、低同时各进一架。',
          },
          { id: 'w8-lull-a', kind: 'lull', note: '换到右侧的空窗。这一拍不生成。' },
          {
            id: 'w8-right',
            kind: 'spawn',
            cadence: 'volley',
            emits: 'one-per-gate-together',
            gates: ['gate-right-high', 'gate-right-mid', 'gate-right-low'],
            note: '右侧高、中、低同时各进一架。',
          },
          { id: 'w8-lull-b', kind: 'lull', note: '换回左侧的空窗。这一拍不生成。' },
          {
            id: 'w8-left-b',
            kind: 'spawn',
            cadence: 'volley',
            emits: 'one-per-gate-together',
            gates: ['gate-left-high', 'gate-left-mid', 'gate-left-low'],
            note: '左侧再齐射一次。配额未尽时，整段循环再来一圈。',
          },
          {
            id: 'w8-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(9, '连续换层', {
      challenge: {
        summary: '左右成对，按中层、高空、贴地、中层连续换层，中间没有空窗。',
        playerTask: '跟着层高移动，不要等空窗。人留在空间站附近的水平范围内。',
        stationExposure: '每一拍左右同一高度同时暴露，高度逐拍改变。',
        sidePattern: 'both',
        activeGates: [
          'gate-left-high',
          'gate-left-mid',
          'gate-left-low',
          'gate-right-high',
          'gate-right-mid',
          'gate-right-low',
        ],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w9-announce', kind: 'announce', note: '宣告第 9 波。这一拍不生成。' },
          {
            id: 'w9-mid-a',
            kind: 'spawn',
            cadence: 'paired',
            emits: 'one-per-gate-together',
            gates: ['gate-left-mid', 'gate-right-mid'],
            note: '左右中层同时各进一架。这一拍后面没有空窗。',
          },
          {
            id: 'w9-high',
            kind: 'spawn',
            cadence: 'paired',
            emits: 'one-per-gate-together',
            gates: ['gate-left-high', 'gate-right-high'],
            note: '紧接着左右高空同时各进一架。',
          },
          {
            id: 'w9-low',
            kind: 'spawn',
            cadence: 'paired',
            emits: 'one-per-gate-together',
            gates: ['gate-left-low', 'gate-right-low'],
            note: '紧接着左右贴地同时各进一架。',
          },
          {
            id: 'w9-mid-b',
            kind: 'spawn',
            cadence: 'paired',
            emits: 'one-per-gate-together',
            gates: ['gate-left-mid', 'gate-right-mid'],
            note: '再回到左右中层。配额未尽就从第一组中层再循环。',
          },
          {
            id: 'w9-resolve',
            kind: 'resolve',
            note: '配额完成且场上目标都已击毁或离开可碰撞状态后，进入下一波。',
          },
        ],
      },
    }),
    waveShell(10, '终局轮转', {
      challenge: {
        summary: '六门按固定顺序轮转两轮，两轮之间只有一次空窗。清完本波且护盾仍在即胜利。',
        playerTask: '按轮转顺序提前移到下一侧，空窗时回到空间站前方。',
        stationExposure: '每一轮六条走廊都会轮到空间站，但同一时刻只有一条新入口。',
        sidePattern: 'both',
        activeGates: [
          'gate-left-high',
          'gate-left-mid',
          'gate-left-low',
          'gate-right-high',
          'gate-right-mid',
          'gate-right-low',
        ],
        acceptanceScene: false,
      },
      pacing: {
        playback,
        beats: [
          { id: 'w10-announce', kind: 'announce', note: '宣告第 10 波。这一拍不生成。没有第 11 波。' },
          {
            id: 'w10-rot-a',
            kind: 'spawn',
            cadence: 'rotating',
            emits: 'sequence',
            sequence: [
              'gate-left-mid',
              'gate-right-mid',
              'gate-left-high',
              'gate-right-low',
              'gate-left-low',
              'gate-right-high',
            ],
            note: '按这个顺序每次只开一门，走完一轮。一轮中间不插入空窗。配额若在中途用尽，就停在当前这扇门。',
          },
          { id: 'w10-lull', kind: 'lull', note: '两轮之间唯一的空窗，让玩家回到空间站前方。' },
          {
            id: 'w10-rot-b',
            kind: 'spawn',
            cadence: 'rotating',
            emits: 'sequence',
            sequence: [
              'gate-left-mid',
              'gate-right-mid',
              'gate-left-high',
              'gate-right-low',
              'gate-left-low',
              'gate-right-high',
            ],
            note: '第二轮，顺序与第一轮相同。配额未尽就再从第一轮开始循环。',
          },
          {
            id: 'w10-resolve',
            kind: 'resolve',
            note: '本波清完后不进入下一波。护盾已归零则失败；护盾仍在则胜利。',
          },
        ],
      },
    }),
  ],
};
