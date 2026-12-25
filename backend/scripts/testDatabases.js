
require('dotenv').config();

const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const getPrisma = require('../src/config/prisma.config');
const connectMongoDB = require('../src/config/mongodb.config');

const Notification = require('../src/models/notification.model');
const UserPreference = require('../src/models/userPreference.model');
const ActivityLog = require('../src/models/activityLog.model');
const OtpChallenge = require('../src/models/otpChallenge.model');

async function main() {

    const prisma = await getPrisma();

    try {

        await prisma.$connect();
        console.log('PASS: SQL connection');

        await connectMongoDB();
        console.log('PASS: MongoDB connection');

        // Read SQL users

        const users = await prisma.user.findMany({
            select: {
                user_id: true,
                role: true
            }
        });

        const userIds = new Set(
            users.map(user => user.user_id)
        );

        // Read MongoDB documents

        const preferences = await UserPreference.find().lean();
        const notifications = await Notification.find().lean();
        const logs = await ActivityLog.find().lean();

        // Verify cross-database user references

        for (const document of [
            ...preferences,
            ...notifications,
            ...logs
        ]) {
            assert.ok(
                userIds.has(document.userId),
                'Invalid SQL user reference: ' + document.userId
            );
        }

        console.log('PASS: Cross-database user references');

        // Verify one preference document per user

        for (const user of users) {

            const count = preferences.filter(
                preference =>
                    preference.userId === user.user_id
            ).length;

            assert.equal(count, 1);
        }

        console.log('PASS: User preferences relationship');

        // Verify notification references

        for (const notification of notifications) {

            if (notification.type === 'APPOINTMENT') {

                const appointment =
                    await prisma.appointment.findUnique({
                        where: {
                            appointment_id:
                                notification.referenceId
                        },
                        include: {
                            patient: true,
                            doctor: true
                        }
                    });

                assert.ok(appointment);

                assert.ok(
                    appointment.patient.user_id ===
                        notification.userId ||
                    appointment.doctor.user_id ===
                        notification.userId
                );
            }

            if (notification.type === 'INVOICE') {

                const invoice =
                    await prisma.invoice.findUnique({
                        where: {
                            invoice_id:
                                notification.referenceId
                        },
                        include: {
                            appointment: {
                                include: {
                                    patient: true
                                }
                            }
                        }
                    });

                assert.ok(invoice);

                assert.equal(
                    invoice.appointment.patient.user_id,
                    notification.userId
                );
            }
        }

        console.log('PASS: Notification references');

        // Verify invoice business rules

        const invoices = await prisma.invoice.findMany({
            include: {
                appointment: true
            }
        });

        for (const invoice of invoices) {

            assert.equal(
                invoice.appointment.status,
                'COMPLETED'
            );

            assert.ok(
                invoice.total_amount.equals(
                    invoice.appointment.booked_price
                )
            );

            assert.ok(
                invoice.discount.greaterThanOrEqualTo(0)
            );

            assert.ok(
                invoice.final_amount.greaterThanOrEqualTo(0)
            );

            assert.ok(
                invoice.final_amount.equals(
                    invoice.total_amount.minus(invoice.discount)
                )
            );

            assert.equal(
                Boolean(invoice.paid_at),
                invoice.payment_status === 'PAID'
            );
        }

        console.log('PASS: Invoice business rules');

        // Verify important MongoDB indexes

        const otpIndexes =
            await OtpChallenge.collection.indexes();

        assert.ok(
            otpIndexes.some(index =>
                index.key.expiresAt === 1 &&
                index.expireAfterSeconds === 0
            )
        );

        assert.ok(
            otpIndexes.some(index =>
                index.key.challengeId === 1 &&
                index.unique === true
            )
        );

        const preferenceIndexes =
            await UserPreference.collection.indexes();

        assert.ok(
            preferenceIndexes.some(index =>
                index.key.userId === 1 &&
                index.unique === true
            )
        );

        console.log('PASS: MongoDB security and unique indexes');

        console.log('\nAll database integration tests passed');

    } finally {

        await Promise.allSettled([
            prisma.$disconnect(),
            mongoose.disconnect()
        ]);
    }
}

main().catch(error => {
    console.error('TEST FAILED:', error.message);
    process.exitCode = 1;
});
