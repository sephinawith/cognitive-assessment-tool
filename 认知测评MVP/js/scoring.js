(() => {
function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function mean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr) {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  const v = mean(arr.map((x) => (x - m) ** 2));
  return Math.sqrt(v);
}

function median(arr) {
  if (!arr.length) return 0;
  const a = [...arr].sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

function scoreAttention(rawTrials, ageBand) {
  const targetTrials = rawTrials.filter((t) => t.stimType === "target");
  const distractorTrials = rawTrials.filter((t) => t.stimType === "distractor");
  const hits = targetTrials.filter((t) => t.clicked).length;
  const falseAlarms = distractorTrials.filter((t) => t.clicked).length;
  const hitRate = targetTrials.length ? hits / targetTrials.length : 0;
  const falseAlarmRate = distractorTrials.length ? falseAlarms / distractorTrials.length : 0;

  const rts = targetTrials.filter((t) => t.clicked && Number.isFinite(t.rtMs)).map((t) => t.rtMs);
  const rtMean = Math.round(mean(rts));
  const rtStd = Math.round(std(rts));

  const lapseThreshold = ageBand === "A" ? 1400 : ageBand === "B" ? 1250 : 1100;
  const lapseCount = targetTrials.filter((t) => t.clicked && (t.rtMs ?? 0) > lapseThreshold).length;

  // 调研版：不用常模，先用启发式归一化
  const rtStdNorm = clamp01(rtStd / 420); // 420ms 视作“波动偏大”
  const score = Math.round(
    100 * (0.55 * hitRate + 0.25 * (1 - falseAlarmRate) + 0.20 * (1 - rtStdNorm)),
  );

  // 恢复力：后2/3明显更好
  const third = Math.floor(rawTrials.length / 3);
  const early = rawTrials.slice(0, third);
  const late = rawTrials.slice(third);
  const earlyTargets = early.filter((t) => t.stimType === "target");
  const lateTargets = late.filter((t) => t.stimType === "target");
  const earlyHit = earlyTargets.length ? earlyTargets.filter((t) => t.clicked).length / earlyTargets.length : 0;
  const lateHit = lateTargets.length ? lateTargets.filter((t) => t.clicked).length / lateTargets.length : 0;

  let label = "均衡型";
  if (lateHit - earlyHit >= 0.15 && hitRate >= 0.65) label = "恢复力强型";
  else if (hitRate >= 0.82 && falseAlarmRate <= 0.12 && rtStd <= 180) label = "沉浸型";
  else if (falseAlarmRate >= 0.20 || rtStd >= 260) label = "易分心型";

  return {
    score: clampScore(score),
    label,
    metrics: { hitRate: round2(hitRate), falseAlarmRate: round2(falseAlarmRate), rtMean, rtStd, lapseCount },
  };
}

function scoreThinking(rawItems, ageBand) {
  const acc = rawItems.length ? rawItems.filter((i) => i.correct).length / rawItems.length : 0;
  const rts = rawItems.filter((i) => Number.isFinite(i.rtMs)).map((i) => i.rtMs);
  const rtMedian = Math.round(median(rts));

  const slowRef = ageBand === "A" ? 3300 : ageBand === "B" ? 3000 : 2700; // 简单参考值
  const speedNorm = clamp01(1 - rtMedian / slowRef);
  const score = Math.round(100 * (0.60 * acc + 0.40 * speedNorm));

  let label = "均衡型";
  if (rtMedian <= (ageBand === "A" ? 1500 : 1250) && acc <= 0.72) label = "冲动型";
  else if (rtMedian >= (ageBand === "A" ? 2600 : 2300) && acc >= 0.82) label = "审慎型";

  return {
    score: clampScore(score),
    label,
    metrics: { acc: round2(acc), rtMedian },
  };
}

function scoreSensory(rawItems) {
  const byRound = { auditory: [], visual: [], kinesthetic: [] };
  for (const it of rawItems) {
    if (byRound[it.round]) byRound[it.round].push(it);
  }

  const roundScore = (arr) => (arr.length ? Math.round((arr.filter((x) => x.correct).length / arr.length) * 100) : 0);
  const auditory = roundScore(byRound.auditory);
  const visual = roundScore(byRound.visual);
  const kinesthetic = roundScore(byRound.kinesthetic);

  const pairs = [
    ["听觉型", auditory],
    ["视觉型", visual],
    ["动觉型", kinesthetic],
  ];
  pairs.sort((a, b) => b[1] - a[1]);
  const top = pairs[0];
  const second = pairs[1];

  let label = top[0];
  if (top[1] - second[1] < 10) label = `混合型（${top[0].replace("型", "")}+${second[0].replace("型", "")}）`;

  const score = top[1];
  return {
    score: clampScore(score),
    label,
    metrics: { auditory, visual, kinesthetic },
  };
}

function buildKidMessage(scores) {
  const a = scores.attention.label;
  const t = scores.thinking.label;
  const s = scores.sensory.label;

  const animal = a === "沉浸型" ? "猫头鹰" : a === "恢复力强型" ? "小海豚" : "小松鼠";
  const styleLine =
    t === "冲动型"
      ? "你反应很快，像闪电一样！我们一起练习“先看清再出手”。"
      : t === "审慎型"
        ? "你做事很认真，像小侦探！慢一点也没关系，关键是想明白。"
        : "你又快又稳，像小队长！继续保持节奏就很好。";

  const channelLine =
    s.includes("视觉")
      ? "你很会用眼睛记图形。学习时多用图卡、示意图。"
      : s.includes("听觉")
        ? "你很会用耳朵抓重点。学习时可以多听、多跟读。"
        : s.includes("动觉")
          ? "你更喜欢动手做。学习时用积木/画一画会更快懂。"
          : "你三种方式都不错，可以按任务选择最舒服的方法。";

  return {
    title: `你像一只${animal}！`,
    line1: styleLine,
    line2: channelLine,
  };
}

function buildParentAdvice(scores) {
  const advice = [];

  // 注意力
  const a = scores.attention;
  if (a.label === "沉浸型") {
    advice.push({
      k: "注意力模式",
      v: "更容易进入专注状态。建议学习时保持相对稳定的环境，减少频繁打断。",
    });
  } else if (a.label === "恢复力强型") {
    advice.push({
      k: "注意力模式",
      v: "刚开始会慢热，但越做越进入状态。建议先做 1–2 分钟“热身题”，再进入正式学习。",
    });
  } else {
    advice.push({
      k: "注意力模式",
      v: "更容易被干扰。建议把任务拆短（5–8 分钟一段），用“完成一小段就奖励一下”的方式维持专注。",
    });
  }

  // 思维风格
  const t = scores.thinking;
  if (t.label === "冲动型") {
    advice.push({ k: "思维风格", v: "速度优先、容易抢答。建议用“先看 2 秒再点”的规则训练抑制冲动。".trim() });
  } else if (t.label === "审慎型") {
    advice.push({ k: "思维风格", v: "准确优先、做题更谨慎。建议给充足时间，不用催；用“讲出思路”来巩固。".trim() });
  } else {
    advice.push({ k: "思维风格", v: "速度与准确较均衡。建议保持节奏，同时逐步增加题目变化来提升迁移能力。".trim() });
  }

  // 感官通道
  const s = scores.sensory;
  if (s.label.includes("视觉")) advice.push({ k: "优势通道", v: "更偏视觉。建议多用图解、思维导图、颜色标记。".trim() });
  else if (s.label.includes("听觉")) advice.push({ k: "优势通道", v: "更偏听觉。建议多跟读、复述，家长可用口头提问帮助巩固。".trim() });
  else if (s.label.includes("动觉")) advice.push({ k: "优势通道", v: "更偏动觉。建议用操作类材料（摆一摆、画一画、做实验）来理解新知识。".trim() });
  else advice.push({ k: "优势通道", v: "通道较均衡。建议根据内容灵活选择：记图用看、记规则用听、理解用动手。".trim() });

  return advice;
}

function clampScore(x) {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(100, x));
}

function round2(x) {
  return Math.round((x + Number.EPSILON) * 100) / 100;
}

const COG = (window.COG = window.COG || {});
COG.scoring = { scoreAttention, scoreThinking, scoreSensory, buildKidMessage, buildParentAdvice, clampScore, round2 };
})();
