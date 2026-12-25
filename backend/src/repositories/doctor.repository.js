const AppError = require('../utils/appError');
const publicDoctorSelect = {
    doctor_id: true,
    specialization: true,
    experience_years: true,
    bio: true,
    services: {
        where: { service: { is_active: true } },
        select: { service: { select: {
            service_id: true, name: true, duration_minutes: true, price: true
        } } },
        orderBy: { service_id: 'asc' }
    },
    user: {
        select: {
            full_name: true
        }
    }
};

const adminDoctorSelect = {
    ...publicDoctorSelect,
    license_number: true,
    user_id: true,
    user: {
        select: {
            user_id: true,
            full_name: true,
            email: true,
            phone: true,
            role: true,
            is_active: true,
            created_at: true,
            updated_at: true
        }
    }
};

class DoctorRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    getSelect(isAdmin) {
        return isAdmin
            ? adminDoctorSelect
            : publicDoctorSelect;
    }

    async findAll({
        search = '',
        specialization,
        isActive,
        page = 1,
        limit = 10,
        sortBy = 'name',
        sortOrder = 'asc',
        isAdmin = false
    } = {}) {

        const where = {};

        if (!isAdmin) {
            where.user = { is_active: true };
        } else if (typeof isActive === 'boolean') {
            where.user = { is_active: isActive };
        }

        if (specialization) {
            where.specialization = specialization;
        }

        if (search) {
            where.OR = [
                {
                    user: {
                        full_name: {
                            contains: search
                        }
                    }
                },
                {
                    specialization: {
                        contains: search
                    }
                }
            ];

            if (isAdmin) {
                where.OR.push(
                    {
                        user: {
                            email: {
                                contains: search
                            }
                        }
                    },
                    {
                        license_number: {
                            contains: search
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
            specialization: {
                specialization: sortOrder
            },
            experience: {
                experience_years: sortOrder
            }
        };

        const orderBy =
            sortFields[sortBy] || sortFields.name;

        const [doctors, total] =
            await this.prisma.$transaction([
                this.prisma.doctor.findMany({
                    where,
                    select: this.getSelect(isAdmin),
                    orderBy: [
                        orderBy,
                        { doctor_id: 'asc' }
                    ],
                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.prisma.doctor.count({
                    where
                })
            ]);

        return {
            doctors,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    async findById(doctorId, isAdmin = false) {

        const where = {
            doctor_id: doctorId
        };

        if (!isAdmin) {
            where.user = {
                is_active: true
            };
        }

        return this.prisma.doctor.findFirst({
            where,
            select: this.getSelect(isAdmin)
        });
    }

    async create(data) {

        return this.prisma.doctor.create({
            data: {
                specialization: data.specialization,
                license_number: data.licenseNumber,
                experience_years: data.experienceYears,
                bio: data.bio || null,

                user: {
                    create: {
                        full_name: data.fullName,
                        email: data.email,
                        password_hash: data.passwordHash,
                        phone: data.phone,
                        role: 'DOCTOR',
                        is_active: true
                    }
                }
            },
            select: adminDoctorSelect
        });
    }

    async update(doctorId, data) {

        const doctorData = {};
        const userData = {};

        if (data.specialization !== undefined) {
            doctorData.specialization =
                data.specialization;
        }

        if (data.licenseNumber !== undefined) {
            doctorData.license_number =
                data.licenseNumber;
        }

        if (data.experienceYears !== undefined) {
            doctorData.experience_years =
                data.experienceYears;
        }

        if (data.bio !== undefined) {
            doctorData.bio = data.bio;
        }

        if (data.fullName !== undefined) {
            userData.full_name = data.fullName;
        }

        if (data.phone !== undefined) {
            userData.phone = data.phone;
        }

        if (Object.keys(userData).length > 0) {
            doctorData.user = {
                update: userData
            };
        }

        return this.prisma.doctor.update({
            where: {
                doctor_id: doctorId
            },
            data: doctorData,
            select: adminDoctorSelect
        });
    }


async updateStatus(doctorId, isActive) {

    return this.prisma.$transaction(async tx => {

        // Lock doctor row
        const rows = await tx.$queryRaw`
            SELECT doctor_id
            FROM doctors
            WHERE doctor_id = ${doctorId}
            FOR UPDATE
        `;

        if (rows.length === 0) {
            throw new AppError(
                'Doctor not found',
                404
            );
        }

        if (!isActive) {

            const appointments =
                await tx.appointment.count({
                    where: {
                        doctor_id: doctorId,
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
                    'Doctor has active appointments',
                    409
                );
            }
        }

        return tx.doctor.update({
            where: {
                doctor_id: doctorId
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
            select: adminDoctorSelect
        });
    });
}

}

module.exports = DoctorRepository;
