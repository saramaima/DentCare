
class ServiceController {

    constructor(serviceService) {
        this.serviceService =
            serviceService;
    }

    async getAll(req, res, next) {

        try {

            const result =
                await this.serviceService.getServices(
                    req.query,
                    req.user.role
                );

            return res.status(200).json({
                success: true,
                data: result.services,
                pagination: result.pagination
            });

        } catch (error) {
            next(error);
        }
    }

    async getById(req, res, next) {

        try {

            const service =
                await this.serviceService.getServiceById(
                    Number(req.params.id),
                    req.user.role
                );

            return res.status(200).json({
                success: true,
                data: service
            });

        } catch (error) {
            next(error);
        }
    }

    async create(req, res, next) {

        try {

            const service =
                await this.serviceService.createService(
                    req.body
                );

            return res.status(201).json({
                success: true,
                message: 'Service created successfully',
                data: service
            });

        } catch (error) {
            next(error);
        }
    }

    async update(req, res, next) {

        try {

            const service =
                await this.serviceService.updateService(
                    Number(req.params.id),
                    req.body
                );

            return res.status(200).json({
                success: true,
                message: 'Service updated successfully',
                data: service
            });

        } catch (error) {
            next(error);
        }
    }

    async updateStatus(req, res, next) {

        try {

            const service =
                await this.serviceService.updateServiceStatus(
                    Number(req.params.id),
                    req.body.isActive
                );

            return res.status(200).json({
                success: true,
                message: req.body.isActive
                    ? 'Service activated successfully'
                    : 'Service deactivated successfully',
                data: service
            });

        } catch (error) {
            next(error);
        }
    }

    async getDoctors(req, res, next) {

        try {

            const doctors =
                await this.serviceService.getServiceDoctors(
                    Number(req.params.id),
                    req.user.role
                );

            return res.status(200).json({
                success: true,
                data: doctors
            });

        } catch (error) {
            next(error);
        }
    }

    async updateDoctors(req, res, next) {

        try {

            const result =
                await this.serviceService.updateServiceDoctors(
                    Number(req.params.id),
                    req.body.doctorIds
                );

            return res.status(200).json({
                success: true,
                message: 'Service doctors updated successfully',
                data: result
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = ServiceController;
