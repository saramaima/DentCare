
class UserRepository {

    constructor(prisma) {
        this.prisma = prisma;
    }

    async findByEmail(email) {

        return this.prisma.user.findUnique({
            where: {
                email: email.trim().toLowerCase()
            }
        });
    }

    async findById(userId) {
    return this.prisma.user.findUnique({
        where: {
            user_id: userId
        },
        select: {
            user_id: true,
            full_name: true,
            email: true,
            phone: true,
            role: true,
            is_active: true,
            token_version: true,
            created_at: true,
            updated_at: true
        }
    });
}

    async replacePasswordAtVersion(userId,tokenVersion,passwordHash) {
        const result = await this.prisma.user.updateMany({
            where: { user_id:userId, token_version:tokenVersion, is_active:true },
            data: { password_hash:passwordHash, token_version:{increment:1} }
        });
        return result.count === 1;
    }

    async emailExists(email) {

        const user = await this.prisma.user.findUnique({
            where: {
                email: email.trim().toLowerCase()
            },
            select: {
                user_id: true
            }
        });

        return Boolean(user);
    }

    async createPatient(data) {

        return this.prisma.user.create({
            data: {
                full_name: data.fullName,
                email: data.email.trim().toLowerCase(),
                password_hash: data.passwordHash,
                phone: data.phone,
                role: 'PATIENT',
                patient: {
                    create: {
                        date_of_birth: data.dateOfBirth,
                        gender: data.gender,
                        address: data.address || null
                    }
                }
            },
            select: {
                user_id: true,
                full_name: true,
                email: true,
                phone: true,
                role: true,
                is_active: true,
                patient: true
            }
        });
    }
}

module.exports = UserRepository;
