
require('dotenv').config();

const assert = require('node:assert/strict');
const request = require('supertest');


const mongoose = require('mongoose');
const connectMongoDB =
    require('../src/config/mongodb.config');

const Notification =
    require('../src/models/notification.model');

async function expectNotifications(
    type, referenceId, title, userIds
) {
    const rows = await Notification.find({
        type,
        referenceId,
        title
    }).lean();

    assert.deepEqual(
        rows.map(row => row.userId)
            .sort((a, b) => a - b),
        [...userIds].sort((a, b) => a - b)
    );

    assert.ok(
        rows.every(row => row.isRead === false)
    );
}


const getPrisma =
    require('../src/config/prisma.config');

const createApp = require('../app');

const { generateToken } =
    require('../src/utils/jwt.utils');

async function main() {

    if (process.env.NODE_ENV !== 'development') {
        throw new Error(
            'Tests allowed only in development'
        );
    }

    let prisma;
    let passed = 0;

    const appointmentIds = [];

    const pass = message => {
        passed++;
        console.log(`PASS ${passed}: ${message}`);
    };

    try {

        prisma = await getPrisma();
        await prisma.$connect();

        await connectMongoDB();
        const app = createApp({ prisma });

        const admin = await prisma.user.findFirst({
            where: {
                role: 'ADMIN',
                is_active: true
            }
        });

        const patients = await prisma.patient.findMany({
            where: {
                user: { is_active: true }
            },
            take: 2
        });

        const assignment =
            await prisma.doctorService.findFirst({
                where: {
                    doctor: {
                        user: { is_active: true }
                    },
                    service: {
                        is_active: true
                    }
                },
                include: {
                    doctor: true,
                    service: true
                }
            });

        assert.ok(admin);
        assert.ok(patients.length >= 2);
        assert.ok(assignment);

        const auth = (userId, role) =>
            `Bearer ${generateToken({ tokenVersion: 0,
                userId,
                role
            })}`;

        const adminAuth = auth(
            admin.user_id,
            'ADMIN'
        );

        const doctorAuth = auth(
            assignment.doctor.user_id,
            'DOCTOR'
        );

        const patientAuth = auth(
            patients[0].user_id,
            'PATIENT'
        );

        const otherPatientAuth = auth(
            patients[1].user_id,
            'PATIENT'
        );

        const api = '/api/invoices';

        // Create temporary invoice fixtures

        const createTestInvoice = async (
            patientId,
            amount
        ) => {

            const now = Date.now();

            const appointment =
                await prisma.appointment.create({
                    data: {
                        patient_id: patientId,

                        doctor_id:
                            assignment.doctor_id,

                        service_id:
                            assignment.service_id,

                        start_at: new Date(
                            now - 7200000
                        ),

                        end_at: new Date(
                            now - 3600000
                        ),

                        status: 'COMPLETED',
                        booked_price: amount
                    }
                });

            appointmentIds.push(
                appointment.appointment_id
            );

            return prisma.invoice.create({
                data: {
                    appointment_id:
                        appointment.appointment_id,

                    total_amount: amount,
                    discount: 0,
                    final_amount: amount,
                    payment_status: 'UNPAID'
                }
            });
        };

        const invoice = await createTestInvoice(
            patients[0].patient_id,
            '400.00'
        );

        const otherInvoice = await createTestInvoice(
            patients[1].patient_id,
            '200.00'
        );

        const invoiceId = invoice.invoice_id;

        const url = `${api}/${invoiceId}`;

        const get = (path, token) =>
            request(app)
                .get(path)
                .set('Authorization', token);

        const patch = (path, token, data) =>
            request(app)
                .patch(path)
                .set('Authorization', token)
                .send(data);

        // Test 1

        await request(app)
            .get(api)
            .expect(401);

        pass('Authentication required');

        // Test 2

        await get(api, doctorAuth)
            .expect(403);

        pass('Doctor cannot access invoices');

        // Test 3

        const adminList =
            await get(api, adminAuth)
                .expect(200);

        assert.ok(
            Array.isArray(adminList.body.data)
        );

        pass('Admin can list invoices');

        // Test 4

        const details =
            await get(url, adminAuth)
                .expect(200);

        assert.equal(
            details.body.data.invoice_id,
            invoiceId
        );

        pass('Admin can view invoice details');

        // Test 5

        await get(url, patientAuth)
            .expect(200);

        pass('Patient can view own invoice');

        // Test 6

        await get(url, otherPatientAuth)
            .expect(404);

        pass('Other patient cannot view invoice');

        // Test 7

        const ownList =
            await get(api, patientAuth)
                .query({
                    search: String(invoiceId)
                })
                .expect(200);

        assert.ok(
            ownList.body.data.some(
                item =>
                    item.invoice_id === invoiceId
            )
        );

        assert.ok(
            ownList.body.data.every(
                item =>
                    item.appointment.patient.patient_id
                    === patients[0].patient_id
            )
        );

        pass('Patient invoice list protects ownership');

        // Test 8

        const search =
            await get(api, adminAuth)
                .query({
                    search: String(invoiceId)
                })
                .expect(200);

        assert.ok(
            search.body.data.some(
                item =>
                    item.invoice_id === invoiceId
            )
        );

        pass('Invoice search works');

        // Test 9

        const filtered =
            await get(api, adminAuth)
                .query({
                    paymentStatus: 'UNPAID'
                })
                .expect(200);

        assert.ok(
            filtered.body.data.every(
                item =>
                    item.payment_status === 'UNPAID'
            )
        );

        pass('Payment status filtering');

        // Test 10

        const sorted =
            await get(api, adminAuth)
                .query({
                    sortBy: 'finalAmount',
                    sortOrder: 'asc',
                    limit: 100
                })
                .expect(200);

        const amounts = sorted.body.data.map(
            item => Number(item.final_amount)
        );

        assert.deepEqual(
            amounts,
            [...amounts].sort((a, b) => a - b)
        );

        pass('Invoice sorting works');

        // Test 11

        const paginated =
            await get(api, adminAuth)
                .query({
                    page: 1,
                    limit: 1
                })
                .expect(200);

        assert.equal(
            paginated.body.data.length,
            1
        );

        assert.equal(
            paginated.body.pagination.limit,
            1
        );

        pass('Invoice pagination works');

        // Test 12

        await patch(
            `${url}/discount`,
            patientAuth,
            { discount: 50 }
        ).expect(403);

        pass('Patient cannot modify discount');

        // Test 13

        await patch(
            `${url}/discount`,
            doctorAuth,
            { discount: 50 }
        ).expect(403);

        pass('Doctor cannot modify discount');

        // Test 14

        await patch(
            `${url}/discount`,
            adminAuth,
            { discount: -10 }
        ).expect(400);

        pass('Negative discount rejected');

        // Test 15

        await patch(
            `${url}/discount`,
            adminAuth,
            { discount: 401 }
        ).expect(400);

        pass('Discount above total rejected');

        // Test 16

        await patch(
            `${url}/discount`,
            adminAuth,
            { discount: '10.555' }
        ).expect(400);

        pass('Invalid decimal precision rejected');

        // Test 17

        const discounted = await patch(
            `${url}/discount`,
            adminAuth,
            { discount: '50.25' }
        ).expect(200);

        assert.equal(
            Number(discounted.body.data.discount),
            50.25
        );

        assert.equal(
            Number(discounted.body.data.final_amount),
            349.75
        );

        assert.equal(
            Number(discounted.body.data.total_amount),
            400
        );

        pass('Discount calculated accurately');

        // Test 18

        const fullDiscount = await patch(
            `${url}/discount`,
            adminAuth,
            { discount: 400 }
        ).expect(200);

        assert.equal(
            Number(fullDiscount.body.data.final_amount),
            0
        );

        pass('Full discount supported');

        // Test 19

        const resetDiscount = await patch(
            `${url}/discount`,
            adminAuth,
            { discount: 0 }
        ).expect(200);

        assert.equal(
            Number(resetDiscount.body.data.final_amount),
            400
        );

        pass('Discount can be reset');

        // Test 20

        await patch(
            `${url}/discount`,
            adminAuth,
            {
                discount: 50,
                totalAmount: 1
            }
        ).expect(400);

        pass('Client cannot manipulate invoice total');

        // Test 21

        await patch(
            `${url}/pay`,
            patientAuth,
            { confirmed: true }
        ).expect(403);

        pass('Patient cannot record payment');

        // Test 22

        await patch(
            `${url}/pay`,
            adminAuth,
            { confirmed: false }
        ).expect(400);

        pass('Payment confirmation required');

        // Test 23

        await patch(
            `${url}/pay`,
            adminAuth,
            { confirmed: 'true' }
        ).expect(400);

        pass('Strict boolean confirmation required');

        // Apply final discount before payment

        await patch(
            `${url}/discount`,
            adminAuth,
            { discount: 50 }
        ).expect(200);

        // Test 24

        const paid = await patch(
            `${url}/pay`,
            adminAuth,
            { confirmed: true }
        ).expect(200);

        assert.equal(
            paid.body.data.payment_status,
            'PAID'
        );

        assert.equal(
            Number(paid.body.data.final_amount),
            350
        );

        assert.ok(
            paid.body.data.paid_at
        );

        pass('Payment recorded successfully');


        await expectNotifications(
            'INVOICE',
            invoiceId,
            'Invoice paid',
            [patients[0].user_id]
        );

        pass('Payment notification reaches patient');
    

        // Test 25

        await patch(
            `${url}/pay`,
            adminAuth,
            { confirmed: true }
        ).expect(409);

        pass('Duplicate payment rejected');


        await expectNotifications(
            'INVOICE',
            invoiceId,
            'Invoice paid',
            [patients[0].user_id]
        );

        pass('Rejected payment does not duplicate notification');
    

        // Test 26

        await patch(
            `${url}/discount`,
            adminAuth,
            { discount: 100 }
        ).expect(409);

        pass('Paid invoice cannot be modified');

        // Test 27

        const stored =
            await prisma.invoice.findUnique({
                where: {
                    invoice_id: invoiceId
                }
            });

        assert.equal(stored.payment_status, 'PAID');
        assert.equal(Number(stored.discount), 50);
        assert.equal(Number(stored.final_amount), 350);
        assert.ok(stored.paid_at);

        pass('Payment persisted in database');

        // Test 28

        const patientPaid =
            await get(url, patientAuth)
                .expect(200);

        assert.equal(
            patientPaid.body.data.payment_status,
            'PAID'
        );

        pass('Patient can view updated payment status');

        // Test 29: Concurrent payments

        const otherUrl =
            `${api}/${otherInvoice.invoice_id}`;

        const results = await Promise.all([
            patch(
                `${otherUrl}/pay`,
                adminAuth,
                { confirmed: true }
            ),
            patch(
                `${otherUrl}/pay`,
                adminAuth,
                { confirmed: true }
            )
        ]);

        assert.deepEqual(
            results
                .map(result => result.status)
                .sort((a, b) => a - b),
            [200, 409]
        );

        pass('Concurrent duplicate payment prevented');


        await expectNotifications(
            'INVOICE',
            otherInvoice.invoice_id,
            'Invoice paid',
            [patients[1].user_id]
        );

        pass('Concurrent payment creates exactly one notification');
    

        // Test 30

        await get(`${api}/abc`, adminAuth)
            .expect(400);

        pass('Invalid invoice ID rejected');

        // Test 31

        await get(api, adminAuth)
            .query({
                paymentStatus: 'INVALID'
            })
            .expect(400);

        pass('Invalid payment filter rejected');

        // Test 32: Concurrent discount and payment

        const raceInvoice =
            await createTestInvoice(
                patients[0].patient_id,
                '100.00'
            );

        const raceUrl =
            `${api}/${raceInvoice.invoice_id}`;

        const [discountResult, paymentResult] =
            await Promise.all([

                patch(
                    `${raceUrl}/discount`,
                    adminAuth,
                    { discount: 20 }
                ),

                patch(
                    `${raceUrl}/pay`,
                    adminAuth,
                    { confirmed: true }
                )
            ]);

        assert.equal(
            paymentResult.status,
            200
        );

        assert.ok(
            [200, 409].includes(
                discountResult.status
            )
        );

        const finalInvoice =
            await prisma.invoice.findUnique({
                where: {
                    invoice_id: raceInvoice.invoice_id
                }
            });

        const expectedDiscount =
            discountResult.status === 200
                ? 20
                : 0;

        assert.equal(
            finalInvoice.payment_status,
            'PAID'
        );

        assert.equal(
            Number(finalInvoice.discount),
            expectedDiscount
        );

        assert.equal(
            Number(finalInvoice.final_amount),
            100 - expectedDiscount
        );

        assert.equal(
            Number(paymentResult.body.data.final_amount),
            100 - expectedDiscount
        );

        pass('Concurrent discount and payment remain consistent');

    } finally {

        if (prisma) {

            try {

                const testInvoices =
                    await prisma.invoice.findMany({
                        where: {
                            appointment_id: {
                                in: appointmentIds
                            }
                        },
                        select: {
                            invoice_id: true
                        }
                    });

                if (mongoose.connection.readyState === 1) {
                    await Notification.deleteMany({
                        $or: [
                            {
                                type: 'APPOINTMENT',
                                referenceId: {
                                    $in: appointmentIds
                                }
                            },
                            {
                                type: 'INVOICE',
                                referenceId: {
                                    $in: testInvoices.map(
                                        item => item.invoice_id
                                    )
                                }
                            }
                        ]
                    });
                }

                await prisma.$transaction([

                    prisma.invoice.deleteMany({
                        where: {
                            appointment_id: {
                                in: appointmentIds
                            }
                        }
                    }),

                    prisma.appointment.deleteMany({
                        where: {
                            appointment_id: {
                                in: appointmentIds
                            }
                        }
                    })
                ]);

                console.log(
                    'Test invoices and appointments cleaned up'
                );

            } finally {

                try {
                    await prisma.$disconnect();
                } finally {
                    await mongoose.disconnect();
                }
            }
        }
    }

    assert.equal(passed, 35);

    console.log(
        '\nAll 35 invoice API tests passed'
    );
}

main().catch(error => {

    console.error('Test failed:', error);

    process.exitCode = 1;
});
