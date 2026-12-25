
const AppError = require('../utils/appError');

const publicServiceSelect = {
    service_id: true,
    name: true,
    description: true,
    price: true,
    duration_minutes: true
};

const adminServiceSelect = {
    ...publicServiceSelect,
    is_active: true,
    created_at: true,
    updated_at: true
};

class ServiceRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    getSelect(isAdmin) {
        return isAdmin
            ? adminServiceSelect
            : publicServiceSelect;
    }

    async findAll({
        search = '',
        isActive,
        minPrice,
        maxPrice,
        page = 1,
        limit = 10,
        sortBy = 'name',
        sortOrder = 'asc',
        isAdmin = false
    } = {}) {

        const where = {};

        if (!isAdmin) {
            where.is_active = true;
        } else if (typeof isActive === 'boolean') {
            where.is_active = isActive;
        }

        if (search) {
            where.OR = [
                {
                    name: {
                        contains: search
                    }
                },
                {
                    description: {
                        contains: search
                    }
                }
            ];
        }

        if (
            minPrice !== undefined ||
            maxPrice !== undefined
        ) {
            where.price = {};

            if (minPrice !== undefined) {
                where.price.gte = minPrice;
            }

            if (maxPrice !== undefined) {
                where.price.lte = maxPrice;
            }
        }

        const sortFields = {
            name: {
                name: sortOrder
            },
            price: {
                price: sortOrder
            },
            duration: {
                duration_minutes: sortOrder
            },
            createdAt: {
                created_at: sortOrder
            }
        };

        const [services, total] =
            await this.prisma.$transaction([

                this.prisma.service.findMany({
                    where,
                    select: this.getSelect(isAdmin),
                    orderBy: [
                        sortFields[sortBy] ||
                        sortFields.name,
                        { service_id: 'asc' }
                    ],
                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.prisma.service.count({
                    where
                })
            ]);

        return {
            services,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    async findById(serviceId, isAdmin = false) {

        const where = {
            service_id: serviceId
        };

        if (!isAdmin) {
            where.is_active = true;
        }

        return this.prisma.service.findFirst({
            where,
            select: this.getSelect(isAdmin)
        });
    }

    async create(data) {

        return this.prisma.service.create({
            data: {
                name: data.name,
                description: data.description ?? null,
                price: data.price,
                duration_minutes: data.durationMinutes,
                is_active: true
            },
            select: adminServiceSelect
        });
    }

    async update(serviceId, data) {

        const serviceData = {};

        if (data.name !== undefined) {
            serviceData.name = data.name;
        }

        if (data.description !== undefined) {
            serviceData.description =
                data.description;
        }

        if (data.price !== undefined) {
            serviceData.price = data.price;
        }

        if (data.durationMinutes !== undefined) {
            serviceData.duration_minutes =
                data.durationMinutes;
        }

        return this.prisma.service.update({
            where: {
                service_id: serviceId
            },
            data: serviceData,
            select: adminServiceSelect
        });
    }

    async updateStatus(serviceId, isActive) {

        return this.prisma.$transaction(async tx => {

            const rows = await tx.$queryRaw`
                SELECT service_id
                FROM services
                WHERE service_id = ${serviceId}
                FOR UPDATE
            `;

            if (rows.length === 0) {
                throw new AppError(
                    'Service not found',
                    404
                );
            }

            if (!isActive) {

                const appointments =
                    await tx.appointment.count({
                        where: {
                            service_id: serviceId,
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
                        'Service has active appointments',
                        409
                    );
                }
            }

            return tx.service.update({
                where: {
                    service_id: serviceId
                },
                data: {
                    is_active: isActive
                },
                select: adminServiceSelect
            });
        });
    }

    async findDoctors(serviceId, isAdmin = false) {

        const where = {
            service_id: serviceId
        };

        if (!isAdmin) {
            where.doctor = {
                user: {
                    is_active: true
                }
            };

            where.service = {
                is_active: true
            };
        }

        const records =
            await this.prisma.doctorService.findMany({
                where,
                select: {
                    doctor: {
                        select: {
                            doctor_id: true,
                            specialization: true,
                            experience_years: true,
                            user: {
                                select: {
                                    full_name: true,
                                    ...(isAdmin
                                        ? { is_active: true }
                                        : {})
                                }
                            }
                        }
                    }
                },
                orderBy: {
                    doctor_id: 'asc'
                }
            });

        return records.map(
            record => record.doctor
        );
    }

    async replaceDoctors(serviceId, doctorIds) {

        return this.prisma.$transaction(async tx => {

            const rows = await tx.$queryRaw`
                SELECT service_id
                FROM services
                WHERE service_id = ${serviceId}
                FOR UPDATE
            `;

            if (rows.length === 0) {
                throw new AppError(
                    'Service not found',
                    404
                );
            }

            const existing =
                await tx.doctorService.findMany({
                    where: {
                        service_id: serviceId
                    },
                    select: {
                        doctor_id: true
                    }
                });

            const existingIds = existing.map(
                item => item.doctor_id
            );

            const addedIds = doctorIds.filter(
                id => !existingIds.includes(id)
            );

            const removedIds = existingIds.filter(
                id => !doctorIds.includes(id)
            );

            if (addedIds.length > 0) {

                const validDoctors =
                    await tx.doctor.count({
                        where: {
                            doctor_id: {
                                in: addedIds
                            },
                            user: {
                                is_active: true
                            }
                        }
                    });

                if (
                    validDoctors !== addedIds.length
                ) {
                    throw new AppError(
                        'One or more doctors are invalid or inactive',
                        400
                    );
                }
            }

            if (removedIds.length > 0) {

                const appointments =
                    await tx.appointment.count({
                        where: {
                            service_id: serviceId,
                            doctor_id: {
                                in: removedIds
                            },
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
                        'Cannot remove doctors with active appointments for this service',
                        409
                    );
                }

                await tx.doctorService.deleteMany({
                    where: {
                        service_id: serviceId,
                        doctor_id: {
                            in: removedIds
                        }
                    }
                });
            }

            if (addedIds.length > 0) {

                await tx.doctorService.createMany({
                    data: addedIds.map(doctorId => ({
                        doctor_id: doctorId,
                        service_id: serviceId
                    }))
                });
            }

            return {
                serviceId,
                doctorIds,
                addedCount: addedIds.length,
                removedCount: removedIds.length
            };
        });
    }
}

module.exports = ServiceRepository;
