// The random-tapping test with Drive connected and the PC editing the CSV. Arguments: seed, steps.
process.argv[4] = 'drive'
require('./monkey.cjs')
