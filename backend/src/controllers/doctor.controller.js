
class DoctorController {

    constructor(doctorService) {
        this.doctorService = doctorService;
    }

    async getAll(req, res, next) {

        try {

            const result =
                await this.doctorService.getDoctors(
                    req.query,
                    req.user.role
                );

            return res.status(200).json({
                success: true,
                data: result.doctors,
                pagination: result.pagination
            });

        } catch (error) {
            next(error);
        }
    }

    async getById(req, res, next) {

        try {

            const doctor =
                await this.doctorService.getDoctorById(
                    Number(req.params.id),
                    req.user.role
                );

            return res.status(200).json({
                success: true,
                data: doctor
            });

        } catch (error) {
            next(error);
        }
    }

    async create(req, res, next) {

        try {

            const doctor =
                await this.doctorService.createDoctor(
                    req.body
                );

            return res.status(201).json({
                success: true,
                message: 'Doctor created successfully',
                data: doctor
            });

        } catch (error) {
            next(error);
        }
    }

    async update(req, res, next) {

        try {

            const doctor =
                await this.doctorService.updateDoctor(
                    Number(req.params.id),
                    req.body
                );

            return res.status(200).json({
                success: true,
                message: 'Doctor updated successfully',
                data: doctor
            });

        } catch (error) {
            next(error);
        }
    }


async updateStatus(req, res, next) {

    try {

        const doctor =
            await this.doctorService.updateDoctorStatus(
                Number(req.params.id),
                req.body.isActive
            );

        return res.status(200).json({
            success: true,
            message: req.body.isActive
                ? 'Doctor activated successfully'
                : 'Doctor deactivated successfully',
            data: doctor
        });

    } catch (error) {
        next(error);
    }
}

}

module.exports = DoctorController;
