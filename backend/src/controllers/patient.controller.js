
class PatientController {

    constructor(patientService) {
        this.patientService = patientService;
    }

    async getAll(req, res, next) {

        try {

            const result =
                await this.patientService.getPatients(
                    req.query,
                    req.user
                );

            return res.status(200).json({
                success: true,
                data: result.patients,
                pagination: result.pagination
            });

        } catch (error) {
            next(error);
        }
    }

    async getById(req, res, next) {

        try {

            const patient =
                await this.patientService.getPatientById(
                    Number(req.params.id),
                    req.user
                );

            return res.status(200).json({
                success: true,
                data: patient
            });

        } catch (error) {
            next(error);
        }
    }

    async create(req, res, next) {

        try {

            const result =
                await this.patientService.createPatient(
                    req.body
                );

            return res.status(201).json({
                success: true,
                message: 'Patient created successfully',
                data: result
            });

        } catch (error) {
            next(error);
        }
    }

    async update(req, res, next) {

        try {

            const patient =
                await this.patientService.updatePatient(
                    Number(req.params.id),
                    req.body
                );

            return res.status(200).json({
                success: true,
                message: 'Patient updated successfully',
                data: patient
            });

        } catch (error) {
            next(error);
        }
    }

    async getMe(req, res, next) {

        try {

            const patient =
                await this.patientService.getMyProfile(
                    req.user.userId
                );

            return res.status(200).json({
                success: true,
                data: patient
            });

        } catch (error) {
            next(error);
        }
    }

    async updateMe(req, res, next) {

        try {

            const patient =
                await this.patientService.updateMyProfile(
                    req.user.userId,
                    req.body
                );

            return res.status(200).json({
                success: true,
                message: 'Profile updated successfully',
                data: patient
            });

        } catch (error) {
            next(error);
        }
    }

    async updateStatus(req, res, next) {

        try {

            const patient =
                await this.patientService.updatePatientStatus(
                    Number(req.params.id),
                    req.body.isActive
                );

            return res.status(200).json({
                success: true,
                message: req.body.isActive
                    ? 'Patient activated successfully'
                    : 'Patient deactivated successfully',
                data: patient
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = PatientController;
