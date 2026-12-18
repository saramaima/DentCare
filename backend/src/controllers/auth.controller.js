
class AuthController {

    constructor(authService) {
        this.authService = authService;
    }

    async register(req, res, next) {

        try {

            const result =
                await this.authService.registerPatient(req.body);

            return res.status(201).json({
                success: true,
                message: result.message,
                data: result.user
            });

        } catch (error) {

            next(error);
        }
    }
}

module.exports = AuthController;
