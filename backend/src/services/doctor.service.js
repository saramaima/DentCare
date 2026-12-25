
const AppError = require('../utils/appError');

const {
    hashPassword
} = require('../utils/password.utils');

class DoctorService {

    constructor(
        doctorRepository,
        userRepository,
        userPreferenceRepository
    ) {
        this.doctorRepository =
            doctorRepository;

        this.userRepository =
            userRepository;

        this.userPreferenceRepository =
            userPreferenceRepository;
    }

    async getDoctors(query, role) {

        const isAdmin = role === 'ADMIN';

        const page = Number(query.page || 1);
        const limit = Number(query.limit || 10);

        let isActive;

        if (isAdmin) {
            if (query.isActive === 'true') {
                isActive = true;
            }

            if (query.isActive === 'false') {
                isActive = false;
            }
        }

        return this.doctorRepository.findAll({
            search: query.search || '',
            specialization: query.specialization,
            isActive,
            page,
            limit,
            sortBy: query.sortBy || 'name',
            sortOrder: query.sortOrder || 'asc',
            isAdmin
        });
    }

    async getDoctorById(doctorId, role) {

        const doctor =
            await this.doctorRepository.findById(
                doctorId,
                role === 'ADMIN'
            );

        if (!doctor) {
            throw new AppError(
                'Doctor not found',
                404
            );
        }

        return doctor;
    }

    async createDoctor(data) {

        const email =
            data.email.trim().toLowerCase();

        const emailExists =
            await this.userRepository.emailExists(
                email
            );

        if (emailExists) {
            throw new AppError(
                'Email already exists',
                409
            );
        }

        const passwordHash =
            await hashPassword(data.password);

        let doctor;

        try {

            doctor =
                await this.doctorRepository.create({
                    fullName: data.fullName,
                    email,
                    passwordHash,
                    phone: data.phone,
                    specialization: data.specialization,
                    licenseNumber: data.licenseNumber,
                    experienceYears: data.experienceYears,
                    bio: data.bio
                });

        } catch (error) {

            if (error.code === 'P2002') {
                throw new AppError(
                    'Email or license number already exists',
                    409
                );
            }

            throw error;
        }

        try {

            await this.userPreferenceRepository
                .ensureForUser(doctor.user_id);

        } catch (error) {

            console.warn(
                'Failed to initialize doctor preferences:',
                doctor.user_id
            );
        }

        return doctor;
    }

    async updateDoctor(doctorId, data) {

        await this.getDoctorById(
            doctorId,
            'ADMIN'
        );

        try {

            return await this.doctorRepository.update(
                doctorId,
                data
            );

        } catch (error) {

            if (error.code === 'P2002') {
                throw new AppError(
                    'License number already exists',
                    409
                );
            }

            if (error.code === 'P2025') {
                throw new AppError(
                    'Doctor not found',
                    404
                );
            }

            throw error;
        }
    }
    async updateDoctorStatus(doctorId, isActive) {

    return this.doctorRepository.updateStatus(
        doctorId,
        isActive
    );
}
}

module.exports = DoctorService;
