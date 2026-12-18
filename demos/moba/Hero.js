/** MOBA hero definition model */
// =========================================================================
// 🩸 MOBA Hero Definition Class
// =========================================================================
export class Hero {
  constructor(name, speed, strength, agility, intelligence, energy, mana, desc, role, longDesc, index) {
    this.name = name;
    this.speed = speed;
    this.strength = strength;
    this.agility = agility;
    this.intelligence = intelligence;
    this.energy = energy; // representing Max HP
    this.mana = mana;     // representing Max MP
    this.desc = desc;
    this.role = role;
    this.longDesc = longDesc;
    this.index = index;
  }
}
