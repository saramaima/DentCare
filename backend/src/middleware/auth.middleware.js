const { verifyToken } = require('../utils/jwt.utils');

const authenticate = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            success: false,
            message: 'Authentication required'
        });
    }

    const token = authHeader.slice(7).trim();

    try {
        const decoded = verifyToken(token);

        if (
            !Number.isSafeInteger(decoded.userId) ||
            decoded.userId <= 0 ||
            !Number.isSafeInteger(decoded.tokenVersion) ||
            decoded.tokenVersion < 0 ||
            !['ADMIN', 'DOCTOR', 'PATIENT'].includes(decoded.role)
        ) {
            return res.status(401).json({
                success: false,
                message: 'Invalid token payload'
            });
        }

        req.user = {
            userId: decoded.userId,
            role: decoded.role,
            tokenVersion: decoded.tokenVersion
        };

        return next();

    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                message: 'Token expired'
            });
        }

        if (
            error.name === 'JsonWebTokenError' ||
            error.name === 'NotBeforeError'
        ) {
            return res.status(401).json({
                success: false,
                message: 'Invalid token'
            });
        }

        return next(error);
    }
};

module.exports = authenticate;