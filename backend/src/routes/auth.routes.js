
const express = require('express');

const {
    registerValidator
} = require('../validators/auth.validator');

const validate = require('../middleware/validation.middleware');

const createAuthRouter = (authController) => {

    const router = express.Router();

    router.post(
        '/register',
        registerValidator,
        validate,
        (req, res, next) =>
            authController.register(req, res, next)
    );

    return router;
};

module.exports = createAuthRouter;
