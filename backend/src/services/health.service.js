class HealthService {
    getStatus() {
        return {
            status: 'OK',
            message: 'DentCare API is running'
        };
    }
}

module.exports = HealthService;