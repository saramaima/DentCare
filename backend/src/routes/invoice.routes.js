
const express = require('express');

const authenticate =
    require('../middleware/auth.middleware');

const authorize =
    require('../middleware/role.middleware');

const validate =
    require('../middleware/validation.middleware');

const {
    invoiceIdValidator,
    invoiceListValidator,
    updateDiscountValidator,
    paymentValidator
} = require('../validators/invoice.validator');

const createInvoiceRouter = (
    invoiceController,
    activeAccount
) => {

    const router = express.Router();

    router.use(authenticate);
    router.use(activeAccount);

    router.get(
        '/',
        authorize('ADMIN', 'PATIENT'),
        invoiceListValidator,
        validate,
        (req, res, next) =>
            invoiceController.getAll(
                req, res, next
            )
    );

    router.get(
        '/:id',
        authorize('ADMIN', 'PATIENT'),
        invoiceIdValidator,
        validate,
        (req, res, next) =>
            invoiceController.getById(
                req, res, next
            )
    );

    router.patch(
        '/:id/discount',
        authorize('ADMIN'),
        invoiceIdValidator,
        updateDiscountValidator,
        validate,
        (req, res, next) =>
            invoiceController.updateDiscount(
                req, res, next
            )
    );

    router.patch(
        '/:id/pay',
        authorize('ADMIN'),
        invoiceIdValidator,
        paymentValidator,
        validate,
        (req, res, next) =>
            invoiceController.markAsPaid(
                req, res, next
            )
    );

    return router;
};

module.exports = createInvoiceRouter;
