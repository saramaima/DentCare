
const AppError = require('../utils/appError');

const patientSelect = {
    patient_id: true,
    user_id: true,
    date_of_birth: true,
    gender: true,
    address: true,
    user: {
        select: {
            full_name: true,
            email: true,
            phone: true,
            is_active: true,
            created_at: true
        }
    }
};

const doctorPatientSelect = {
    patient_id: true,
    date_of_birth: true,
    gender: true,
    user: {
        select: {
            full_name: true
        }
    }
};

class PatientRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    getAccessFilter(role, userId) {

        if (role === 'ADMIN') {
            return {};
        }

        if (role === 'DOCTOR') {
            return {
                appointments: {
                    some: {
                        doctor: {
                            user_id: userId
                        }
                    }
                }
            };
        }

        if (role === 'PATIENT') {
            return {
                user_id: userId
            };
        }

        throw new AppError('Access denied', 403);
    }

    getSelect(role) {
        return role === 'DOCTOR'
            ? doctorPatientSelect
            : patientSelect;
    }

    async findAll({
        role,
        userId,
        search = '',
        gender,
        isActive,
        page = 1,
        limit = 10,
        sortBy = 'name',
        sortOrder = 'asc'
    }) {

        const where = this.getAccessFilter(
            role,
            userId
        );

        if (gender) {
            where.gender = gender;
        }

        if (
            role === 'ADMIN' &&
            typeof isActive === 'boolean'
        ) {
            where.user = {
                is_active: isActive
            };
        }

        if (search) {

            where.OR = [
                {
                    user: {
                        full_name: {
                            contains: search
                        }
                    }
                }
            ];

            if (role === 'ADMIN') {

                where.OR.push(
                    {
                        user: {
                            email: {
                                contains: search
                            }
                        }
                    },
                    {
                        user: {
                            phone: {
                                contains: search
                            }
                        }
                    }
                );
            }
        }

        const sortFields = {
            name: {
                user: {
                    full_name: sortOrder
                }
            },
            dateOfBirth: {
                date_of_birth: sortOrder
            },
            createdAt: {
                user: {
                    created_at: sortOrder
                }
            }
        };

        const [patients, total] =
            await this.prisma.$transaction([

                this.prisma.patient.findMany({
                    where,
                    select: this.getSelect(role),
                    orderBy: [
                        sortFields[sortBy] ||
                        sortFields.name,
                        { patient_id: 'asc' }
                    ],
                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.prisma.patient.count({
                    where
                })
            ]);

        return {
            patients,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    async findById(patientId, role, userId) {

        return this.prisma.patient.findFirst({
            where: {
                patient_id: patientId,
                ...this.getAccessFilter(
                    role,
                    userId
                )
            },
            select: this.getSelect(role)
        });
    }

    async findByUserId(userId) {

        return this.prisma.patient.findUnique({
            where: {
                user_id: userId
            },
            select: patientSelect
        });
    }

    async update(patientId, data) {

        const patientData = {};
        const userData = {};

        if (data.dateOfBirth !== undefined) {
            patientData.date_of_birth =
                new Date(data.dateOfBirth);
        }

        if (data.gender !== undefined) {
            patientData.gender = data.gender;
        }

        if (data.address !== undefined) {
            patientData.address = data.address;
        }

        if (data.fullName !== undefined) {
            userData.full_name = data.fullName;
        }

        if (data.phone !== undefined) {
            userData.phone = data.phone;
        }

        if (Object.keys(userData).length > 0) {

            patientData.user = {
                update: userData
            };
        }

        return this.prisma.patient.update({
            where: {
                patient_id: patientId
            },
            data: patientData,
            select: patientSelect
        });
    }

    async updateStatus(patientId, isActive) {

        return this.prisma.$transaction(async tx => {

            const rows = await tx.$queryRaw`
                SELECT patient_id
                FROM patients
                WHERE patient_id = ${patientId}
                FOR UPDATE
            `;

            if (rows.length === 0) {
                throw new AppError(
                    'Patient not found',
                    404
                );
            }

            if (!isActive) {

                const appointments =
                    await tx.appointment.count({
                        where: {
                            patient_id: patientId,
                            OR: [
                                {
                                    status: 'CONFIRMED',
                                    end_at: {
                                        gt: new Date()
                                    }
                                },
                                {
                                    status: 'IN_PROGRESS'
                                }
                            ]
                        }
                    });

                if (appointments > 0) {
                    throw new AppError(
                        'Patient has active appointments',
                        409
                    );
                }
            }

            return tx.patient.update({
                where: {
                    patient_id: patientId
                },
                data: {
                    user: {
                        update: {
    is_active: isActive,
    token_version: {
        increment: 1
    }
}
                    }
                },
                select: patientSelect
            });
        });
    }
}

module.exports = PatientRepository;
