
const AppError = require('../utils/appError');

const invoiceSelect = {
    invoice_id: true,
    appointment_id: true,
    total_amount: true,
    discount: true,
    final_amount: true,
    payment_status: true,
    paid_at: true,
    created_at: true,
    updated_at: true,

    appointment: {
        select: {
            appointment_id: true,
            start_at: true,
            status: true,

            patient: {
                select: {
                    patient_id: true,
                    user: {
                        select: {
                            full_name: true
                        }
                    }
                }
            },

            doctor: {
                select: {
                    doctor_id: true,
                    user: {
                        select: {
                            full_name: true
                        }
                    }
                }
            },

            service: {
                select: {
                    service_id: true,
                    name: true
                }
            }
        }
    }
};

class InvoiceRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    getAccessFilter(user) {

        if (user.role === 'ADMIN') {
            return {};
        }

        if (user.role === 'PATIENT') {
            return {
                appointment: {
                    patient: {
                        user_id: user.userId
                    }
                }
            };
        }

        throw new AppError('Access denied', 403);
    }

    async findAll({
        user,
        search,
        paymentStatus,
        page = 1,
        limit = 10,
        sortBy = 'createdAt',
        sortOrder = 'desc'
    }) {

        const filters = [
            this.getAccessFilter(user)
        ];

        if (paymentStatus) {
            filters.push({
                payment_status: paymentStatus
            });
        }

        if (search) {

            const conditions = [
                {
                    appointment: {
                        service: {
                            name: {
                                contains: search
                            }
                        }
                    }
                }
            ];

            if (user.role === 'ADMIN') {
                conditions.push({
                    appointment: {
                        patient: {
                            user: {
                                full_name: {
                                    contains: search
                                }
                            }
                        }
                    }
                });
            }

            if (
                /^\d+$/.test(search) &&
                Number(search) <= 2147483647 &&
                Number(search) > 0
            ) {
                conditions.push({
                    invoice_id: Number(search)
                });
            }

            filters.push({
                OR: conditions
            });
        }

        const where = {
            AND: filters
        };

        const sortFields = {
            createdAt: 'created_at',
            finalAmount: 'final_amount',
            totalAmount: 'total_amount',
            paidAt: 'paid_at'
        };

        const orderBy = [
            {
                [sortFields[sortBy] || 'created_at']:
                    sortOrder
            },
            {
                invoice_id: 'desc'
            }
        ];

        const [invoices, total] =
            await this.prisma.$transaction([

                this.prisma.invoice.findMany({
                    where,
                    select: invoiceSelect,
                    orderBy,
                    skip: (page - 1) * limit,
                    take: limit
                }),

                this.prisma.invoice.count({
                    where
                })
            ]);

        return {
            invoices,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        };
    }

    async findById(invoiceId, user) {

        return this.prisma.invoice.findFirst({
            where: {
                invoice_id: invoiceId,
                ...this.getAccessFilter(user)
            },
            select: invoiceSelect
        });
    }

    async getLockedInvoice(tx, invoiceId) {

        const rows = await tx.$queryRaw`
            SELECT invoice_id
            FROM invoices
            WHERE invoice_id = ${invoiceId}
            FOR UPDATE
        `;

        if (rows.length === 0) {
            throw new AppError(
                'Invoice not found',
                404
            );
        }

        return tx.invoice.findUnique({
            where: {
                invoice_id: invoiceId
            }
        });
    }

    async updateDiscount(invoiceId, discount) {

        return this.prisma.$transaction(
            async tx => {

                const invoice =
                    await this.getLockedInvoice(
                        tx,
                        invoiceId
                    );

                if (invoice.payment_status === 'PAID') {
                    throw new AppError(
                        'Paid invoice cannot be modified',
                        409
                    );
                }

                // Use Prisma Decimal arithmetic
                // instead of floating-point subtraction.

                const discountAmount =
                    invoice.total_amount
                        .minus(invoice.total_amount)
                        .plus(discount);

                if (
                    discountAmount.isNegative() ||
                    discountAmount.gt(
                        invoice.total_amount
                    )
                ) {
                    throw new AppError(
                        'Discount exceeds allowed amount',
                        400
                    );
                }

                const finalAmount =
                    invoice.total_amount.minus(
                        discountAmount
                    );

                return tx.invoice.update({
                    where: {
                        invoice_id: invoiceId
                    },
                    data: {
                        discount: discountAmount,
                        final_amount: finalAmount
                    },
                    select: invoiceSelect
                });
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }

    async markAsPaid(invoiceId) {

        return this.prisma.$transaction(
            async tx => {

                const invoice =
                    await this.getLockedInvoice(
                        tx,
                        invoiceId
                    );

                if (invoice.payment_status === 'PAID') {
                    throw new AppError(
                        'Invoice is already paid',
                        409
                    );
                }

                return tx.invoice.update({
                    where: {
                        invoice_id: invoiceId
                    },
                    data: {
                        payment_status: 'PAID',
                        paid_at: new Date()
                    },
                    select: invoiceSelect
                });
            },
            {
                isolationLevel: 'ReadCommitted'
            }
        );
    }
}

module.exports = InvoiceRepository;
