const pool = require('../../db')
const helpers = require('./helpers')

const API = {
  ...require('./user')({ pool, ...helpers }),
  ...require('./message')({ pool, ...helpers }),
  ...require('./post')({ pool, ...helpers }),
  ...require('./comment')({ pool, ...helpers }),
  ...require('./friendship')({ pool, ...helpers }),
  ...require('./randomBattle')({ pool, ...helpers }),
}

module.exports = API
