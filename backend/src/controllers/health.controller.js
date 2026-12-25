
class HealthController {
    constructor(healthService) {
        this.healthService = healthService;
    }

    getHealth(req, res) {
        const result = this.healthService.getStatus();
        res.status(200).json(result);
    }
}

module.exports = HealthController;
