
const AppError = require('../utils/appError');

class PatientService {

    constructor(patientRepository, authService) {

        this.patientRepository =
            patientRepository;

        this.authService =
            authService;
    }

    async getPatients(query, user) {

        if (!['ADMIN', 'DOCTOR'].includes(user.role)) {
            throw new AppError(
                'Access denied',
                403
            );
        }

        let isActive;

        if (query.isActive === 'true') {
            isActive = true;
        }

        if (query.isActive === 'false') {
            isActive = false;
        }

        return this.patientRepository.findAll({
            role: user.role,
            userId: user.userId,
            search: query.search || '',
            gender: query.gender,
            isActive,
            page: Number(query.page || 1),
            limit: Number(query.limit || 10),
            sortBy: query.sortBy || 'name',
            sortOrder: query.sortOrder || 'asc'
        });
    }

    async getPatientById(patientId, user) {

        const patient =
            await this.patientRepository.findById(
                patientId,
                user.role,
                user.userId
            );

        if (!patient) {
            throw new AppError(
                'Patient not found',
                404
            );
        }

        return patient;
    }

    async createPatient(data) {

        return this.authService.registerPatient(
            data
        );
    }

    async updatePatient(patientId, data) {

        await this.getPatientById(
            patientId,
            { role: 'ADMIN' }
        );

        try {

            return await this.patientRepository.update(
                patientId,
                data
            );

        } catch (error) {

            if (error.code === 'P2025') {
                throw new AppError(
                    'Patient not found',
                    404
                );
            }

            throw error;
        }
    }

    async getMyProfile(userId) {

        const patient =
            await this.patientRepository.findByUserId(
                userId
            );

        if (!patient) {
            throw new AppError(
                'Patient profile not found',
                404
            );
        }

        return patient;
    }

    async updateMyProfile(userId, data) {

        const patient =
            await this.getMyProfile(userId);

        const allowedData = {};

        for (const field of [
            'fullName',
            'phone',
            'address'
        ]) {

            if (data[field] !== undefined) {
                allowedData[field] = data[field];
            }
        }

        if (Object.keys(allowedData).length === 0) {
            throw new AppError(
                'No supported fields provided',
                400
            );
        }

        return this.patientRepository.update(
            patient.patient_id,
            allowedData
        );
    }

    async updatePatientStatus(patientId, isActive) {

        return this.patientRepository.updateStatus(
            patientId,
            isActive
        );
    }
}

module.exports = PatientService;
