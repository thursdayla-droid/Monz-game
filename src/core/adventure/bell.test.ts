import { it, expect } from 'vitest';
import { newAdventure, stepAdventure, equipStartWeapon, rpgJabReach } from './sim';
import { RPG_SPECIES, ROLE_OF, START_WEAPON, WEAPON_LIST, ANY_WEAPON, ALL_WEAPONS } from '../rpg/roles';
it('全キャラ 鐘を 鳴らせる(近く・遠くから。2026-12-02 企画者「弓矢だと 鐘を 鳴らせない」)', () => {
  const bad: string[] = [];
  for (const sp of RPG_SPECIES) {
    const far = ['弓矢', '魔法使い', 'ネクロマンサー'].includes(ROLE_OF[sp]) || sp === 'shellz' ? 3.5 : 1.3;
    for (const dist of [1.3, far]) {
      let s = newAdventure(3, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 11, [], null, sp);
      for (let seed = 3; seed < 60 && !s.puzzles.some((z) => z.bells); seed++) s = newAdventure(seed, { hp: 10, power: 10, tough: 10, speed: 10, tech: 10 }, 11, [], null, sp);
      const role = ROLE_OF[sp];
      equipStartWeapon(s, START_WEAPON[role], ANY_WEAPON.has(sp) ? ALL_WEAPONS : WEAPON_LIST[role]);
      s.jab = role === '弓矢' ? 'arrow' : role === '魔法使い' ? 'magic' : role === '僧侶' ? 'holy' : role === 'ネクロマンサー' ? 'necro' : 'punch';
      if (sp === 'shellz') s.jab = 'magic';
      s.brawler = role === '拳闘士' && !ANY_WEAPON.has(sp);
      if (ANY_WEAPON.has(sp)) s.anyWeapon = true;
      s.jabBase = s.jabReach = rpgJabReach(sp === 'shellz' ? '魔法使い' : role, 1);
      for (const m of s.mobs) (m.hp = 0), (m.act = 'dead');
      const b = s.puzzles.find((z) => z.bells)!.bells![0];
      const p = s.player;
      for (let i = 0; i < 240 && !b.rung; i++) {
        p.x = b.x - dist;
        p.z = b.z;
        p.face = 0;
        stepAdventure(s, { mx: 0.001, mz: 0, attack: i % 20 === 0, tech: null, techDir: null }, 1 / 60);
      }
      if (!b.rung) bad.push(`${sp}(${role}) dist ${dist}`);
    }
  }
  expect(bad).toEqual([]);
});
