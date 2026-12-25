const createActiveAccountMiddleware = (userRepository) => {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: 'Authentication required'
                });
            }

            const user = await userRepository.findById(
                req.user.userId
            );

            if (
                !user ||
                !user.is_active ||
                user.role !== req.user.role
            ) {
                return res.status(401).json({
                    success: false,
                    message: 'Account is unavailable'
                });
            }

            if (
                user.token_version !== req.user.tokenVersion
            ) {
                return res.status(401).json({
                    success: false,
                    message: 'Session expired. Please log in again.'
                });
            }

            return next();

        } catch (error) {
            return next(error);
        }
    };
};

module.exports = createActiveAccountMiddleware;