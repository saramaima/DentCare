
const express = require('express');

const NotificationEventRepository =
    require('./src/repositories/notificationEvent.repository');

const NotificationEventService =
    require('./src/services/notificationEvent.service');
const Notification =
    require('./src/models/notification.model');

const NotificationRepository =
    require('./src/repositories/notification.repository');

const NotificationService =
    require('./src/services/notification.service');

const NotificationController =
    require('./src/controllers/notification.controller');

const createNotificationRouter =
    require('./src/routes/notification.routes');
const SettingsRepository =
    require('./src/repositories/settings.repository');

const SettingsService =
    require('./src/services/settings.service');

const SettingsController =
    require('./src/controllers/settings.controller');

const createSettingsRouter =
    require('./src/routes/settings.routes');

const DashboardRepository =
    require('./src/repositories/dashboard.repository');

const DashboardService =
    require('./src/services/dashboard.service');

const DashboardController =
    require('./src/controllers/dashboard.controller');

const createDashboardRouter =
    require('./src/routes/dashboard.routes');
const InvoiceRepository =
    require('./src/repositories/invoice.repository');

const InvoiceService =
    require('./src/services/invoice.service');

const InvoiceController =
    require('./src/controllers/invoice.controller');

const createInvoiceRouter =
    require('./src/routes/invoice.routes');
// Middleware
const configureSecurity =
    require('./src/middleware/security.middleware');

const requestLogger =
    require('./src/middleware/logger.middleware');

const notFound =
    require('./src/middleware/notFound.middleware');

const errorHandler =
    require('./src/middleware/error.middleware');

const createActiveAccountMiddleware =
    require('./src/middleware/activeAccount.middleware');

// MongoDB Models
const UserPreference =
    require('./src/models/userPreference.model');

const OtpChallenge =
    require('./src/models/otpChallenge.model');

const OtpRateLimit =
    require('./src/models/otpRateLimit.model');

const LoginRateLimit =
    require('./src/models/loginRateLimit.model');

// Repositories
const UserRepository =
    require('./src/repositories/user.repository');

const UserPreferenceRepository =
    require('./src/repositories/userPreference.repository');

const OtpChallengeRepository =
    require('./src/repositories/otpChallenge.repository');

const OtpRateLimitRepository =
    require('./src/repositories/otpRateLimit.repository');

const LoginRateLimitRepository =
    require('./src/repositories/loginRateLimit.repository');

const DoctorRepository =
    require('./src/repositories/doctor.repository');

const PatientRepository =
    require('./src/repositories/patient.repository');

const ServiceRepository =
    require('./src/repositories/service.repository');

const ScheduleRepository =
    require('./src/repositories/schedule.repository');
const AppointmentRepository =
    require('./src/repositories/appointment.repository');    

// Services
const HealthService =
    require('./src/services/health.service');

const AuthService =
    require('./src/services/auth.service');

const OtpService =
    require('./src/services/otp.service');

const EmailService =
    require('./src/services/email.service');

const DoctorService =
    require('./src/services/doctor.service');

const PatientService =
    require('./src/services/patient.service');

const ServiceService =
    require('./src/services/service.service');

const ScheduleService =
    require('./src/services/schedule.service');
const AppointmentService =
    require('./src/services/appointment.service');    

// Controllers
const HealthController =
    require('./src/controllers/health.controller');

const AuthController =
    require('./src/controllers/auth.controller');

const DoctorController =
    require('./src/controllers/doctor.controller');

const PatientController =
    require('./src/controllers/patient.controller');

const ServiceController =
    require('./src/controllers/service.controller');

const ScheduleController =
    require('./src/controllers/schedule.controller');
const AppointmentController =
    require('./src/controllers/appointment.controller');    

// Routes
const createHealthRouter =
    require('./src/routes/health.routes');

const createAuthRouter =
    require('./src/routes/auth.routes');

const createDoctorRouter =
    require('./src/routes/doctor.routes');

const createPatientRouter =
    require('./src/routes/patient.routes');

const createServiceRouter =
    require('./src/routes/service.routes');

const createScheduleRouter =
    require('./src/routes/schedule.routes');
const createAppointmentRouter =
    require('./src/routes/appointment.routes');    

const createApp = ({
    prisma,
    emailProvider = null,
    calendarProvider = null,
    appointmentMail = null,
    activityLogWriter = null
}) => {
    const app = express();

    app.use(requestLogger);

    configureSecurity(app);

    app.use(express.json({
        limit: '100kb'
    }));

    // Health Module
    const healthService =
        new HealthService();

    const healthController =
        new HealthController(healthService);

    // Shared Repositories
    const userRepository =
        new UserRepository(prisma);

    const userPreferenceRepository =
        new UserPreferenceRepository(UserPreference);

    // Authentication Module
    const otpChallengeRepository =
        new OtpChallengeRepository(OtpChallenge);

    const otpRateLimitRepository =
        new OtpRateLimitRepository(OtpRateLimit);

    const loginRateLimitRepository =
        new LoginRateLimitRepository(LoginRateLimit);

    const otpService = new OtpService(
        otpChallengeRepository,
        otpRateLimitRepository
    );

    const emailService =
        new EmailService(emailProvider);

    const authService = new AuthService(
        userRepository,
        userPreferenceRepository,
        otpService,
        emailService,
        loginRateLimitRepository
    );

    const authController =
        new AuthController(authService);

    const checkAccount = createActiveAccountMiddleware(userRepository);
    const activityLog = activityLogWriter
        ? require('./src/middleware/activityLog.middleware')({
            write: activityLogWriter,
            verifyToken: require('./src/utils/jwt.utils').verifyToken
        })
        : null;

    if (activityLog) {
        app.use('/api/auth', activityLog.auth);
    }
    const activeAccount = activityLog
        ? activityLog.afterActiveAccount(checkAccount)
        : checkAccount;

    // Doctors Module
    const doctorRepository =
        new DoctorRepository(prisma);

    const doctorService = new DoctorService(
        doctorRepository,
        userRepository,
        userPreferenceRepository
    );

    const doctorController =
        new DoctorController(doctorService);

    // Patients Module
    const patientRepository =
        new PatientRepository(prisma);

    const patientService = new PatientService(
        patientRepository,
        authService
    );

    const patientController =
        new PatientController(patientService);

    // Services Module
    const serviceRepository =
        new ServiceRepository(prisma);

    const serviceService =
        new ServiceService(serviceRepository);

    const serviceController =
        new ServiceController(serviceService);

    // Schedules Module
    const scheduleRepository =
        new ScheduleRepository(prisma);

    const scheduleService =
        new ScheduleService(scheduleRepository);

    const scheduleController =
        new ScheduleController(scheduleService);

   // Notifications Module

const notificationRepository =
    new NotificationRepository(
        Notification
    );

const notificationService =
    new NotificationService(
        notificationRepository
    );

const notificationController =
    new NotificationController(
        notificationService
    );

// Notification Events

const notificationEventRepository =
    new NotificationEventRepository(prisma);

const notificationEventService =
    new NotificationEventService(
        notificationEventRepository,
        notificationService,
        appointmentMail
    );

     // Appointments Module

const appointmentRepository =
    new AppointmentRepository(
        prisma,
        calendarProvider
    );

const appointmentService =
    new AppointmentService(
        appointmentRepository,
        notificationEventService
    );

const appointmentController =
    new AppointmentController(
        appointmentService
    );
    
 // Invoices Module

const invoiceRepository =
    new InvoiceRepository(prisma);

const invoiceService =
    new InvoiceService(
        invoiceRepository,
        notificationEventService
    );

const invoiceController =
    new InvoiceController(invoiceService);  
    
// Dashboard Module

const dashboardRepository =
    new DashboardRepository(prisma);

const dashboardService =
    new DashboardService(dashboardRepository);

const dashboardController =
    new DashboardController(dashboardService);    
    


    // Settings Module

const settingsRepository =
    new SettingsRepository(
        prisma,
        UserPreference
    );

const settingsService =
    new SettingsService(
        settingsRepository
    );

const settingsController =
    new SettingsController(
        settingsService
    );

 

    // API Routes
    app.use(
        '/api/health',
        createHealthRouter(healthController)
    );

    app.use(
        '/api/auth',
        createAuthRouter(authController)
    );

    app.use(
        '/api/doctors',
        createDoctorRouter(
            doctorController,
            activeAccount
        )
    );

    app.use(
        '/api/patients',
        createPatientRouter(
            patientController,
            activeAccount
        )
    );

    app.use(
        '/api/services',
        createServiceRouter(
            serviceController,
            activeAccount
        )
    );

    require('./src/routes/scheduleClosure.routes')(app, {
        prisma, activeAccount, scheduleRepository,
        appointmentRepository, notificationEventService
    });

    app.use(
        '/api/schedules',
        createScheduleRouter(
            scheduleController,
            activeAccount
        )
    );

    app.use(
    '/api/appointments',
    createAppointmentRouter(
        appointmentController,
        activeAccount
    )
);

app.use(
    '/api/invoices',
    createInvoiceRouter(
        invoiceController,
        activeAccount
    )
);

app.use(
    '/api/dashboard',
    createDashboardRouter(
        dashboardController,
        activeAccount
    )
);

app.use(
    '/api/settings',
    createSettingsRouter(
        settingsController,
        activeAccount
    )
);

app.use(
    '/api/notifications',
    createNotificationRouter(
        notificationController,
        activeAccount
    )
);
    if (process.env.DENTCARE_SERVE_UI === 'true') {
        const path = require('node:path');
        const dist = path.resolve(__dirname, '../frontend/dist');
        app.use(express.static(dist, {index: false, redirect: false, dotfiles:'ignore'}));
        app.get(/^\/(?!api(?:\/|$))[^.]*$/, (req,res,next) => {
            if (!req.accepts('html')) return next();
            res.set('Cache-Control','no-cache');
            res.sendFile(path.join(dist,'index.html'));
        });
    } else {
        app.get('/', (req,res) => res.send('DentCare Backend is running!'));
    }

    app.use(notFound);
    app.use(errorHandler);

    return app;
};

module.exports = createApp;
