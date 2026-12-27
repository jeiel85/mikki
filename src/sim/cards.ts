import type { Rng } from './rng.ts';

/** What the cards picked during a run add up to. */
export interface Mods {
  windowMul: number;   // strike window
  perfectMul: number;  // the narrow part of the window
  noticeMul: number;   // how far hunters notice the bait
  drainMul: number;    // how fast the bait tires
  jaw: number;         // mouth radius on the way up
  magnet: number;      // how far the mouth pulls small fish
  coin: number;        // everything is worth more
  grazeMul: number;    // reward for a near miss
  perfectHeal: number; // chance that a perfect strike repairs the line
  shield: number;      // hits taken without losing line
  skip: number;        // chance that a hunter two sizes up comes instead
  goldMul: number;     // golden fish
  frenzy: number;      // extra seconds of frenzy
  slowLast: boolean;   // time slows when the line hangs by its last strand
}
export const baseMods = (): Mods => ({
  windowMul: 1, perfectMul: 1, noticeMul: 1, drainMul: 1, jaw: 1, magnet: 1, coin: 1, grazeMul: 1,
  perfectHeal: 0, shield: 0, skip: 0, goldMul: 1, frenzy: 0, slowLast: false,
});

export interface Card {
  id: string; ko: string; en: string; koDo: string; enDo: string; rare?: boolean;
  apply: (m: Mods, run: { hp: number; maxHp: number }) => void;
}

export const CARDS: readonly Card[] = [
  { id: 'steel', ko: '강철 목줄', en: 'Steel Leader', koDo: '줄 한 가닥을 더 잇는다', enDo: 'One more strand of line', apply: (_m, r) => { r.maxHp += 1; r.hp = Math.min(r.maxHp, r.hp + 1); } },
  { id: 'barb', ko: '큰 미늘', en: 'Wide Barb', koDo: '챔질 여유 +25%', enDo: 'Strike window +25%', apply: (m) => { m.windowMul *= 1.25; } },
  { id: 'needle', ko: '바늘 끝', en: 'Needle Point', koDo: '완벽한 챔질 폭 +50%', enDo: 'Perfect window +50%', apply: (m) => { m.perfectMul *= 1.5; } },
  { id: 'blood', ko: '피 냄새', en: 'Blood Trail', koDo: '더 멀리서 알아채고, 두 단계 큰 놈이 자주 온다', enDo: 'Noticed from afar, and by fish two sizes up', apply: (m) => { m.noticeMul *= 1.35; m.skip += 0.22; } },
  { id: 'lung', ko: '질긴 숨', en: 'Long Breath', koDo: '미끼가 30% 천천히 지친다', enDo: 'Bait tires 30% slower', apply: (m) => { m.drainMul *= 0.7; } },
  { id: 'jaw', ko: '빠진 턱', en: 'Unhinged Jaw', koDo: '올라갈 때 입이 35% 커진다', enDo: 'Mouth 35% wider on the way up', apply: (m) => { m.jaw *= 1.35; } },
  { id: 'eddy', ko: '소용돌이', en: 'Undertow', koDo: '올라갈 때 물고기를 두 배 멀리서 빨아들인다', enDo: 'Pulls fish in from twice as far on the way up', apply: (m) => { m.magnet *= 2; } },
  { id: 'scales', ko: '금비늘', en: 'Gold Scales', koDo: '황금 물고기가 세 배 자주 나온다', enDo: 'Golden fish three times as often', apply: (m) => { m.goldMul *= 3; } },
  { id: 'nerve', ko: '담력', en: 'Nerve', koDo: '아슬아슬하게 피하면 숨이 두 배 찬다', enDo: 'Near misses refill twice as much breath', apply: (m) => { m.grazeMul *= 2; } },
  { id: 'knot', ko: '옭매듭', en: 'Blood Knot', koDo: '완벽하게 채면 절반은 줄이 이어진다', enDo: 'Half of all perfect strikes mend the line', apply: (m) => { m.perfectHeal = Math.min(1, m.perfectHeal + 0.5); } },
  { id: 'shell', ko: '소라 껍데기', en: 'Conch Shell', koDo: '다음 충격 두 번을 막는다', enDo: 'Blocks the next two hits', apply: (m) => { m.shield += 2; } },
  { id: 'hold', ko: '넓은 어창', en: 'Deep Hold', koDo: '이번 출조의 값 +40%', enDo: 'This trip pays 40% more', apply: (m) => { m.coin *= 1.4; } },
  { id: 'rage', ko: '광란', en: 'Feeding Frenzy', koDo: '광란이 3초 길어진다', enDo: 'Frenzy lasts 3 seconds longer', apply: (m) => { m.frenzy += 3; } },
  { id: 'thread', ko: '마지막 가닥', en: 'Last Strand', koDo: '줄이 한 가닥 남으면 공격이 느려 보인다', enDo: 'Attacks slow down on your last strand', rare: true, apply: (m) => { m.slowLast = true; } },
];

export function deal(rng: Rng, taken: readonly string[], n = 3): Card[] {
  const pool = CARDS.filter((c) => !(c.rare && taken.includes(c.id)));
  const out: Card[] = [];
  while (out.length < n && pool.length) {
    const c = rng.weighted(pool, (x) => (x.rare ? 0.45 : taken.includes(x.id) ? 0.6 : 1));
    out.push(c);
    pool.splice(pool.indexOf(c), 1);
  }
  return out;
}
