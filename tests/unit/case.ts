import { normalCase } from '../../src/lib/caseText'
for (const s of ['BEARING, BALL 6205-2RS SEALED', 'BELT, V A42', 'MOTOR 5HP 184TC 1800RPM TEFC', 'O-RING -214 BUNA-N', 'FITTING, 1/2 NPT X 3/8 JIC SS', 'Already normal case', 'PB', 'HOSE -8 100R2AT, PER FT', "GREASE EP2 14 OZ CARTRIDGE", ''])
  console.log(JSON.stringify(s), '->', JSON.stringify(normalCase(s)))
