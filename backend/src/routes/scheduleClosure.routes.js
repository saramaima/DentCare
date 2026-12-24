'use strict';
const authenticate = require('../middleware/auth.middleware');
const authorize = require('../middleware/role.middleware');
const AppError = require('../utils/appError');
const ScheduleClosureService = require('../services/scheduleClosure.service');

module.exports = function mountClosures(app, dependencies) {
    const service = new ScheduleClosureService({ ...dependencies, AppError });
    const path = '/api/schedules/:id/closure';
    const guard = [authenticate, dependencies.activeAccount, authorize('ADMIN', 'DOCTOR')];
    function handler(preview) {
        return async (req, res, next) => {
            try {
                if (!/^[1-9]\d{0,9}$/.test(req.params.id)) throw new AppError('Invalid schedule ID', 400);
                const id = Number(req.params.id);
                const data = preview
                    ? await service.preview(id, req.user)
                    : await service.confirm(id, req.body, req.user);
                return res.status(200).json({ success: true, data });
            } catch (error) {
                next(error);
            }
        };
    }
    app.post(path + '/preview', ...guard, handler(true));
    app.post(path, ...guard, handler(false));
};
