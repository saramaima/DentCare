
const AppError = require('../utils/appError');

class ServiceService {

    constructor(serviceRepository) {
        this.serviceRepository =
            serviceRepository;
    }

    async getServices(query, role) {

        const isAdmin = role === 'ADMIN';

        let isActive;

        if (query.isActive === 'true') {
            isActive = true;
        }

        if (query.isActive === 'false') {
            isActive = false;
        }

        const minPrice =
            query.minPrice !== undefined
                ? Number(query.minPrice)
                : undefined;

        const maxPrice =
            query.maxPrice !== undefined
                ? Number(query.maxPrice)
                : undefined;

        if (
            minPrice !== undefined &&
            maxPrice !== undefined &&
            minPrice > maxPrice
        ) {
            throw new AppError(
                'Minimum price cannot exceed maximum price',
                400
            );
        }

        return this.serviceRepository.findAll({
            search: query.search || '',
            isActive,
            minPrice,
            maxPrice,
            page: Number(query.page || 1),
            limit: Number(query.limit || 10),
            sortBy: query.sortBy || 'name',
            sortOrder: query.sortOrder || 'asc',
            isAdmin
        });
    }

    async getServiceById(serviceId, role) {

        const service =
            await this.serviceRepository.findById(
                serviceId,
                role === 'ADMIN'
            );

        if (!service) {
            throw new AppError(
                'Service not found',
                404
            );
        }

        return service;
    }

    async createService(data) {

        try {

            return await this.serviceRepository.create(
                data
            );

        } catch (error) {

            if (error.code === 'P2002') {
                throw new AppError(
                    'Service name already exists',
                    409
                );
            }

            throw error;
        }
    }

    async updateService(serviceId, data) {

        await this.getServiceById(
            serviceId,
            'ADMIN'
        );

        try {

            return await this.serviceRepository.update(
                serviceId,
                data
            );

        } catch (error) {

            if (error.code === 'P2002') {
                throw new AppError(
                    'Service name already exists',
                    409
                );
            }

            if (error.code === 'P2025') {
                throw new AppError(
                    'Service not found',
                    404
                );
            }

            throw error;
        }
    }

    async updateServiceStatus(
        serviceId,
        isActive
    ) {

        return this.serviceRepository.updateStatus(
            serviceId,
            isActive
        );
    }

    async getServiceDoctors(serviceId, role) {

        await this.getServiceById(
            serviceId,
            role
        );

        return this.serviceRepository.findDoctors(
            serviceId,
            role === 'ADMIN'
        );
    }

    async updateServiceDoctors(
        serviceId,
        doctorIds
    ) {

        if (
            new Set(doctorIds).size !==
            doctorIds.length
        ) {
            throw new AppError(
                'Duplicate doctor IDs are not allowed',
                400
            );
        }

        return this.serviceRepository.replaceDoctors(
            serviceId,
            doctorIds
        );
    }
}

module.exports = ServiceService;
