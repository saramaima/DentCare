
const AppError = require('../utils/appError');

class EmailService {
    constructor(emailProvider = null) {
        this.emailProvider = emailProvider;
    }

    async sendResetOTP(email, otp) {
        if (!this.emailProvider) throw new AppError('Email unavailable',503);
        await this.emailProvider.send({
            to:email,
            subject:'DentCare - Password reset',
            text:`Your password reset code is ${otp}. It expires in 5 minutes. Never share it. If you did not request this change, ignore this email.`
        });
    }

    async sendLoginOTP(email, otp) {
        if (!this.emailProvider) {
            throw new AppError(
                'Email service is currently unavailable',
                503
            );
        }

        await this.emailProvider.send({
            to: email,
            subject: 'DentCare - Login Verification Code',
            text: `Your DentCare verification code is ${otp}. 
This code expires in 5 minutes.
Do not share this code with anyone.`
        });
    }
}

module.exports = EmailService;
