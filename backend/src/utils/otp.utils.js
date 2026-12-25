const crypto = require('node:crypto');

// Generate a secure 6-digit OTP
const generateOTP = () => {
    return crypto.randomInt(0, 1000000)
        .toString()
        .padStart(6, '0');
};

// Generate a unique challenge ID
const generateChallengeId = () => {
    return crypto.randomUUID();
};

// Protect the OTP before storing it
const hashOTP = (otp, challengeId) => {
    const secret = process.env.OTP_SECRET;

    if (!secret || secret.length < 64) {
        throw new Error('OTP_SECRET is missing or too short');
    }

    return crypto
        .createHmac('sha256', secret)
        .update(`${challengeId}:${otp}`)
        .digest('hex');
};

// Verify the OTP securely
const verifyOTP = (otp, challengeId, storedHash) => {
    if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) {
        return false;
    }

    if (typeof storedHash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(storedHash)) {
        return false;
    }

    const calculatedHash = hashOTP(otp, challengeId);

    return crypto.timingSafeEqual(
        Buffer.from(calculatedHash, 'hex'),
        Buffer.from(storedHash, 'hex')
    );
};

module.exports = {
    generateOTP,
    generateChallengeId,
    hashOTP,
    verifyOTP
};