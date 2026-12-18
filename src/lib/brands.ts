/** Common maintenance / MRO brands. Any manufacturer you've typed into a part is added to this automatically. */
export const BRANDS = [
  'SKF', 'NSK', 'NTN', 'FAG', 'Timken', 'Koyo', 'INA', 'Dodge', 'Sealmaster', 'Browning', 'McGill', 'IKO', 'THK',
  'Gates', 'Dayco', 'Optibelt', 'Continental', 'Bando', 'Fenner',
  'Baldor', 'WEG', 'Leeson', 'Marathon', 'Regal', 'Nidec', 'US Motors', 'Siemens', 'ABB', 'Toshiba', 'Hitachi', 'Lincoln Motors',
  'Allen-Bradley', 'Rockwell', 'Schneider', 'Square D', 'Telemecanique', 'Eaton', 'Cutler-Hammer', 'GE', 'Mitsubishi', 'Omron',
  'Keyence', 'Banner', 'IFM', 'Turck', 'Pepperl+Fuchs', 'SICK', 'Balluff', 'Honeywell', 'Phoenix Contact', 'Weidmuller', 'Wago',
  'Hubbell', 'Leviton', 'Bussmann', 'Littelfuse', 'Mersen', 'Ferraz Shawmut', 'Hoffman', 'Rittal', 'Automation Direct', 'Red Lion',
  'Yaskawa', 'Lenze', 'SEW-Eurodrive', 'Danfoss', 'Fuji', 'Watlow', 'Chromalox', 'Omega', 'Fluke', 'Dwyer', 'Ashcroft',
  'WIKA', 'Endress+Hauser', 'Rosemount', 'Emerson', 'Fisher', 'Yokogawa', 'Magnetrol', 'Gems', 'Mettler Toledo', 'Ohaus',
  'Festo', 'SMC', 'Parker', 'Bimba', 'Norgren', 'Numatics', 'ASCO', 'Aventics', 'Rexroth', 'Bosch Rexroth', 'Vickers', 'Hydac',
  'Sun Hydraulics', 'Swagelok', 'Watts', 'Apollo', 'Nibco', 'Spirax Sarco', 'Armstrong', 'Jamesbury', 'Keystone', 'Bray', 'Hayward',
  'Grundfos', 'Goulds', 'Viking', 'Graco', 'Wilden', 'Little Giant', 'Moyno', 'Netzsch', 'Watson-Marlow', 'Masterflex',
  'Sumitomo', 'Boston Gear', 'Falk', 'Rexnord', 'Lovejoy', 'Martin', 'Tsubaki', 'Renold', 'Ruland', 'Hub City',
  'Donaldson', 'Pall', 'Camfil', 'Baldwin', 'Fleetguard', 'Wix', 'Flanders', 'Chesterton', 'Garlock', 'John Crane', 'Victaulic',
  'Dixon', 'Kuriyama', 'Thermon', 'Nordson', 'Loctite', '3M', 'Brady', 'Mobil', 'Klüber', 'Lubriplate', 'Dynisco', 'Gefran',
]

/** Brand names that are also ordinary words: only trusted when printed in capitals, as on a logo. */
export const STRICT_BRANDS = new Set(['GE', 'INA', 'SICK', 'Martin', 'Omega', 'Regal', 'Continental', 'Fisher', 'Apollo', 'Viking', 'Keystone', 'Watts', 'Gems', 'Banner', 'Fuji', 'Parker', 'Armstrong', 'Emerson'])
