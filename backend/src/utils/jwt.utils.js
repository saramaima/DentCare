const jwt = require('jsonwebtoken');

const getSecret = () => {
    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 64) {
        throw new Error('JWT_SECRET is missing or too short');
    }

    return secret;
};

const generateToken = (user) => {
    if (
        !Number.isSafeInteger(user.tokenVersion) ||
        user.tokenVersion < 0
    ) {
        throw new Error('Invalid token version');
    }

    return jwt.sign(
        {
            userId: user.userId,
            role: user.role,
            tokenVersion: user.tokenVersion
        },
        getSecret(),
        {
            algorithm: 'HS256',
            expiresIn: process.env.JWT_EXPIRES_IN || '1h',
            issuer: 'dentcare-api',
            audience: 'dentcare-app'
        }
    );
};

const verifyToken = (token) => {
    return jwt.verify(token, getSecret(), {
        algorithms: ['HS256'],
        issuer: 'dentcare-api',
        audience: 'dentcare-app'
    });
};

module.exports = {
    generateToken,
    verifyToken
};