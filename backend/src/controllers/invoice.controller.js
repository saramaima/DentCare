
class InvoiceController {

    constructor(invoiceService) {
        this.invoiceService = invoiceService;
    }

    async getAll(req, res, next) {

        try {

            const result =
                await this.invoiceService.getInvoices(
                    req.query,
                    req.user
                );

            return res.status(200).json({
                success: true,
                data: result.invoices,
                pagination: result.pagination
            });

        } catch (error) {
            next(error);
        }
    }

    async getById(req, res, next) {

        try {

            const invoice =
                await this.invoiceService.getInvoiceById(
                    Number(req.params.id),
                    req.user
                );

            return res.status(200).json({
                success: true,
                data: invoice
            });

        } catch (error) {
            next(error);
        }
    }

    async updateDiscount(req, res, next) {

        try {

            const invoice =
                await this.invoiceService.updateDiscount(
                    Number(req.params.id),
                    req.body.discount,
                    req.user
                );

            return res.status(200).json({
                success: true,
                message: 'Invoice discount updated',
                data: invoice
            });

        } catch (error) {
            next(error);
        }
    }

    async markAsPaid(req, res, next) {

        try {

            const invoice =
                await this.invoiceService.markAsPaid(
                    Number(req.params.id),
                    req.body.confirmed,
                    req.user
                );

            return res.status(200).json({
                success: true,
                message: 'Payment recorded successfully',
                data: invoice
            });

        } catch (error) {
            next(error);
        }
    }
}

module.exports = InvoiceController;
