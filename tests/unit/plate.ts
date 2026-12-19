import { nameplateFields, plateFields } from '../../src/lib/machineMedia'
const plates = [
  'HP 5  RPM 1755  VOLTS 230/460  AMPS 13.2/6.6  HZ 60  PH 3  SF 1.15  FRAME 184T',
  '7.5 HP   1770 RPM\n208-230/460 V  20.6-19.4/9.7 A\n60 Hz 3 PH  S.F. 1.15',
  'MODEL CM3546  SER. NO. 12345678\nH.P. 1/2  R.P.M. 1725\nVOLTS 115/230  F.L. AMPS 9.8/4.9\nCYCLES 60  PHASE 1',
  'KW 3.7  V 400  A 7.2  50 HZ  1450 RPM',
  'PUMP TYPE 3656  GPM 120  FT HD 85',
  '',
]
for (const p of plates) console.log(JSON.stringify(p.replace(/\n/g, ' | ')), '->', JSON.stringify(plateFields(p)))
console.log(JSON.stringify(nameplateFields(plates[2].split('\n'), 'Baldor')))
console.log(JSON.stringify(plateFields('SER 1234 HP 5 RPM 3450')))
console.log(JSON.stringify(plateFields('3PH 60HZ 460V 5HP 1745RPM')))
