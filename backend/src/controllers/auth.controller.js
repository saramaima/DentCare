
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

    async login(req, res, next) {
        try {
            const { email, password } = req.body;

            const result = await this.authService.login(
                email,
                password
            );

            return res.status(200).json({
                success: true,
                message: result.message,
                data: {
                    challengeId: result.challengeId,
                    expiresAt: result.expiresAt,
                    requiresOtp: result.requiresOtp
                }
            });

        } catch (error) {
            next(error);
        }
    }

    async beginRecovery(req,res,next) {
        try {
            const challengeId=await this.authService.beginRecovery(req.body.email);
            return res.status(202).json({success:true,data:{challengeId}});
        } catch (error) { next(error); }
    }

    async finishRecovery(req,res,next) {
        try {
            await this.authService.finishRecovery(req.body);
            return res.status(200).json({success:true,data:{changed:true}});
        } catch (error) { next(error); }
    }

    async verifyOTP(req, res, next) {
        try {
            const { challengeId, otp } = req.body;

            const result =
                await this.authService.verifyLoginOTP(
                    challengeId,
                    otp
                );

            return res.status(200).json({
                success: true,
                message: result.message,
                data: {
                    token: result.token,
                    user: result.user
                }
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = AuthController;
