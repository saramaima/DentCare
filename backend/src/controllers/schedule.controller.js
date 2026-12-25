
class ScheduleController {

    constructor(scheduleService) {
        this.scheduleService =
            scheduleService;
    }

    async getAll(req, res, next) {

        try {

            const result =
                await this.scheduleService.getSchedules(
                    req.query,
                    req.user
                );

            return res.status(200).json({
                success: true,
                data: result.schedules,
                pagination: result.pagination
            });

        } catch (error) {
            next(error);
        }
    }

    async getById(req, res, next) {

        try {

            const schedule =
                await this.scheduleService.getScheduleById(
                    Number(req.params.id),
                    req.user
                );

            return res.status(200).json({
                success: true,
                data: schedule
            });

        } catch (error) {
            next(error);
        }
    }

    async create(req, res, next) {

        try {

            const schedule =
                await this.scheduleService.createSchedule(
                    req.body
                );

            return res.status(201).json({
                success: true,
                message: 'Schedule created successfully',
                data: schedule
            });

        } catch (error) {
            next(error);
        }
    }

    async previewBulk(req, res, next) {

        try {

            const result =
                await this.scheduleService.previewBulk(
                    req.body
                );

            return res.status(200).json({
                success: true,
                data: result
            });

        } catch (error) {
            next(error);
        }
    }

    async confirmBulk(req, res, next) {

        try {

            const result =
                await this.scheduleService.confirmBulk(
                    req.body
                );

            return res.status(201).json({
                success: true,
                message: 'Bulk schedules created successfully',
                data: result
            });

        } catch (error) {
            next(error);
        }
    }


    async update(req, res, next) {

        try {

            const schedule =
                await this.scheduleService.updateSchedule(
                    Number(req.params.id),
                    req.body
                );

            return res.status(200).json({
                success: true,
                message: 'Schedule updated successfully',
                data: schedule
            });

        } catch (error) {
            next(error);
        }
    }

    async updateStatus(req, res, next) {

        try {

            const schedule =
                await this.scheduleService.updateScheduleStatus(
                    Number(req.params.id),
                    req.body.isAvailable
                );

            return res.status(200).json({
                success: true,

                message: req.body.isAvailable
                    ? 'Schedule activated successfully'
                    : 'Schedule deactivated successfully',

                data: schedule
            });

        } catch (error) {
            next(error);
        }
    }

}

module.exports = ScheduleController;
