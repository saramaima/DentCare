
class DashboardController {

    constructor(dashboardService) {

        this.dashboardService =
            dashboardService;
    }

    async getDashboard(req, res, next) {

        try {

            const dashboard =
                await this.dashboardService
                    .getDashboard(req.user);

            return res.status(200).json({
                success: true,
                data: dashboard
            });

        } catch (error) {

            next(error);
        }
    }

    async getReport(req, res, next) {

        try {

            const report =
                await this.dashboardService
                    .getReport(
                        req.query,
                        req.user
                    );

            return res.status(200).json({
                success: true,
                data: report
            });

        } catch (error) {

            next(error);
        }
    }
}

module.exports = DashboardController;
