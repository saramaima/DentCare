
const AppError = require('../utils/appError');
const { DateTime } = require('luxon');

const {
    CLINIC_TIME_ZONE
} = require('../utils/dateTime.utils');

class DashboardService {

    constructor(dashboardRepository) {

        this.dashboardRepository =
            dashboardRepository;
    }

    async getDashboard(user) {

        switch (user.role) {

            case 'ADMIN':

                return this.dashboardRepository
                    .getAdminDashboard();

            case 'DOCTOR':

                return this.dashboardRepository
                    .getDoctorDashboard(
                        user.userId
                    );

            case 'PATIENT':

                return this.dashboardRepository
                    .getPatientDashboard(
                        user.userId
                    );

            default:

                throw new AppError(
                    'Access denied',
                    403
                );
        }
    }

    async getReport(query, user) {

        if (user.role !== 'ADMIN') {

            throw new AppError(
                'Access denied',
                403
            );
        }

        const now = DateTime.now()
            .setZone(CLINIC_TIME_ZONE);

        const fromDate =
            query.fromDate ||
            now.startOf('month').toISODate();

        const toDate =
            query.toDate ||
            now.toISODate();

        const start = DateTime.fromISO(
            fromDate,
            { zone: CLINIC_TIME_ZONE }
        ).startOf('day');

        const end = DateTime.fromISO(
            toDate,
            { zone: CLINIC_TIME_ZONE }
        ).startOf('day');

        if (
            !start.isValid ||
            !end.isValid ||
            start.toISODate() !== fromDate ||
            end.toISODate() !== toDate
        ) {

            throw new AppError(
                'Invalid report dates',
                400
            );
        }

        if (start > end) {

            throw new AppError(
                'Invalid date range',
                400
            );
        }

        if (end.diff(start, 'days').days > 365) {

            throw new AppError(
                'Report range cannot exceed 366 days',
                400
            );
        }

        const report =
            await this.dashboardRepository
                .getAdminReport(
                    start.toUTC().toJSDate(),

                    end.plus({ days: 1 })
                        .toUTC()
                        .toJSDate()
                );

        return {
            fromDate,
            toDate,
            ...report
        };
    }
}

module.exports = DashboardService;
