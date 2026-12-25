
const { PrismaMariaDb } = require('@prisma/adapter-mariadb');

let prismaPromise;

const getPrisma = async () => {
    if (!prismaPromise) {
        prismaPromise = (async () => {
            if (!process.env.DATABASE_URL) {
                throw new Error('DATABASE_URL is missing');
            }

            const { PrismaClient } = await import(
                '../generated/prisma/client.mts'
            );

            const url = new URL(process.env.DATABASE_URL);

            const adapter = new PrismaMariaDb({
                host: url.hostname,
                port: Number(url.port || 3306),
                user: decodeURIComponent(url.username),
                password: decodeURIComponent(url.password),
                database: decodeURIComponent(url.pathname.slice(1)),
                connectionLimit: 5
            });

            return new PrismaClient({ adapter });
        })().catch(error => {
            prismaPromise = undefined;
            throw error;
        });
    }

    return prismaPromise;
};

module.exports = getPrisma;
