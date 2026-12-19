// Story data for the roadside: who says what, the item table (names mirror the 2D game's
// ITEMS so they read the same, but nothing is imported from the 2D modules), and how the
// demon king reacts to each thing you try on him. Only the potion fails.

export const POTION = 'normal_potion';

export const ITEM_INFO = {
  iron_sword: { name: '평범한 검', color: '#c9ced6' },
  village_pig: { name: '우살이', color: '#f2a7b5' },
  iron_pot: { name: '무쇠 냄비', color: '#55565c' },
  dentures: { name: '촌장님 틀니', color: '#f4f1e6' },
  beehive: { name: '벌집', color: '#e8b33c' },
  normal_hat: { name: '평범한 모자', color: '#9a6b3f' },
  normal_shoes: { name: '평범한 신발', color: '#6b4a32' },
  haybale: { name: '건초 더미', color: '#e3c766' },
  bucket: { name: '양동이', color: '#8aa0b4' },
  [POTION]: { name: '평범한 치료 물약', color: '#ff6f7d' },
};

export function itemName(id) {
  return (ITEM_INFO[id] && ITEM_INFO[id].name) || id;
}

const SLOT = { head: '머리에 착용 중', weapon: '손에 든 것', boots: '발에 착용 중' };

// Every item the hero carries out of Act 2 (worn + bag), potion first.
export function healList(gameState) {
  const list = [];
  const seen = new Set();
  const push = (id, slot) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const info = ITEM_INFO[id] || { name: id, color: '#bbb' };
    list.push({ id, name: info.name, color: info.color, slot: slot ? SLOT[slot] : '' });
  };
  push(POTION);
  if (gameState) {
    const eq = gameState.equipment || {};
    for (const s of ['head', 'weapon', 'boots']) push(eq[s], s);
    for (const id of gameState.inventory || []) push(id);
  } else {
    // Straight-to-this-scene test entry: carry the whole Act 1 haul.
    push('iron_pot', 'head');
    push('iron_sword', 'weapon');
    push('haybale', 'boots');
    for (const id of ['village_pig', 'dentures', 'beehive', 'normal_hat', 'normal_shoes']) push(id);
  }
  // Nothing but the potion (shouldn't happen after Act 2): bare hands still work.
  if (list.length === 1) list.push({ id: 'hands', name: '맨손 응급처치', color: '#f1c7a1', slot: '' });
  const p = list[0];
  p.tag = 'NEW';
  return list;
}

export const REACT = {
  [POTION]: { ok: false, sys: '[효과 없음. 유통기한 지남]', line: '...맹물이다. 다른 걸 내와라.' },
  village_pig: { ok: true, sys: '[우살이를 옆에 눕혔다 — 체온이 돈다]', line: '온기는 제법이군. 당분간 거기 두어라.' },
  haybale: { ok: true, sys: '[건초를 상처에 덮었다 — 지혈 완료]', line: '피는 멎었다. 그대로 두거라.' },
  dentures: { ok: true, sys: '[틀니를 코앞에 들이밀었다]', line: '거두어라. 정신이 드는군.' },
  beehive: { ok: true, sys: '[벌집을 귓가에 댔다 — 윙윙윙]', line: '일어났다. 당장 치워라.' },
  iron_pot: { ok: true, sys: '[냄비를 머리맡에서 두들겼다 — 깡!]', line: '눈은 떠졌다. 거친 처치로군.' },
  bucket: { ok: true, sys: '[양동이를 머리맡에서 두들겼다 — 텅!]', line: '눈은 떠졌다. 거친 처치로군.' },
  default: { ok: true, sys: '[응급처치 완료]', line: '영문은 모르겠으나 몸이 움직인다. 묘한 재주로군.' },
};

export function reaction(id) {
  return REACT[id] || REACT.default;
}

export const WANDRAGON_LINES = [
  '어, 왔냐. 얘 이제 내 건데.',
  '비켜. 아까 성에서 떨어진 거 내가 먼저 주웠어.',
  '안 준다고, 얘 내가—',
];

export const NAMES = {
  wan: { name: '완드래곤', color: '#2e5a3c' },
  oro: { name: '오로팜', color: '#3b2350' },
};
