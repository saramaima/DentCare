
const AppError = require('../utils/appError');

class InvoiceService {

    constructor(
        invoiceRepository,
        notificationEventService = null
    ) {

        this.invoiceRepository =
            invoiceRepository;

        this.notificationEventService =
            notificationEventService;
    }

    ensureAdmin(user) {

        if (user.role !== 'ADMIN') {

            throw new AppError(
                'Access denied',
                403
            );
        }
    }

    async getInvoices(query, user) {

        return this.invoiceRepository.findAll({

            user,

            search: query.search,

            paymentStatus: query.paymentStatus,

            page: Number(query.page || 1),

            limit: Number(query.limit || 10),

            sortBy: query.sortBy || 'createdAt',

            sortOrder: query.sortOrder || 'desc'
        });
    }

    async getInvoiceById(invoiceId, user) {

        const invoice =
            await this.invoiceRepository.findById(
                invoiceId,
                user
            );

        if (!invoice) {

            throw new AppError(
                'Invoice not found',
                404
            );
        }

        return invoice;
    }

    async updateDiscount(
        invoiceId,
        discount,
        user
    ) {

        this.ensureAdmin(user);

        if (
            !['number', 'string'].includes(
                typeof discount
            ) ||
            !/^\d{1,8}(\.\d{1,2})?$/.test(
                String(discount)
            )
        ) {

            throw new AppError(
                'Invalid discount amount',
                400
            );
        }

        return this.invoiceRepository.updateDiscount(
            invoiceId,
            String(discount)
        );
    }

    async markAsPaid(
        invoiceId,
        confirmed,
        user
    ) {

        this.ensureAdmin(user);

        if (confirmed !== true) {

            throw new AppError(
                'Payment confirmation is required',
                400
            );
        }

        const invoice =
            await this.invoiceRepository.markAsPaid(
                invoiceId
            );

        if (this.notificationEventService) {

            await this.notificationEventService
                .invoicePaid(invoiceId);
        }

        return invoice;
    }
}

module.exports = InvoiceService;
