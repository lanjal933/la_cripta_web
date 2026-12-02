const jwt = require('jsonwebtoken');

const TOKEN_TTL = '7d';

function signUserToken(user) {
  return jwt.sign({ userId: user.id, tv: user.tokenVersion }, process.env.JWT_SECRET, {
    expiresIn: TOKEN_TTL
  });
}

module.exports = { signUserToken };
