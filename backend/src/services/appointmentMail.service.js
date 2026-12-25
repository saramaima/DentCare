'use strict';
const { DateTime } = require('luxon');
const { CLINIC_TIME_ZONE } = require('../utils/dateTime.utils');

const labels = {
    CREATED: ['Appointment confirmed', 'تأكيد الموعد'],
    RESCHEDULED: ['Appointment rescheduled', 'تعديل الموعد'],
    CANCELLED: ['Appointment cancelled', 'إلغاء الموعد'],
    REMINDER: ['Appointment reminder', 'تذكير بالموعد']
};

// Optional delivery, independent of OTP and in-app notifications.
// The recipient always comes from the saved appointment, never the HTTP body.
class AppointmentMail {
    constructor({db, preferences, deliveries, provider}) {
        Object.assign(this, {db, preferences, deliveries, provider});
    }

    async send(id, event, expectedStart) {
        if (!Object.hasOwn(labels, event)) return;
        const visit = await this.db.appointment.findUnique({
            where: {appointment_id:id},
            select: {status:true, start_at:true, patient:{select:{user:{select:{
                user_id:true, email:true, is_active:true
            }}}}}
        });
        if (!visit || visit.status !== (event === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED')) return;
        const patient = visit.patient.user;
        if (!patient.is_active) return;
        const prefs = await this.preferences.findOne({userId:patient.user_id});
        if (!prefs?.emailReminders) return;
        if (event === 'REMINDER') {
            if (+expectedStart !== +visit.start_at || visit.start_at <= new Date()) return;
            // Single atomic claim across restarts and multiple servers.
            try {
                await this.deliveries.create({
                    _id: id + '-' + visit.start_at.getTime(),
                    expiresAt: new Date(+visit.start_at + 86400000)
                });
            } catch (error) {
                if (error.code === 11000) return;
                throw error;
            }
        }
        const arabic = prefs.language === 'ar';
        const label = labels[event][arabic ? 1 : 0];
        const when = DateTime.fromJSDate(visit.start_at, {zone:CLINIC_TIME_ZONE}).toFormat('yyyy-MM-dd HH:mm');
        await this.provider.send({to:patient.email,subject:'DentCare - '+label,
            text:[label,when+' (Asia/Gaza)',arabic ? 'راجعي حسابك في DentCare للتفاصيل.' : 'Open your DentCare account for details.'].join('\n')});
    }

    async remind(now = Date.now()) {
        // Look for confirmed visits due in the next 23–24 hours. A missed
        // window is not replayed. Never send a reminder for a cancelled visit.
        const visits = await this.db.appointment.findMany({
            where: {status:'CONFIRMED', start_at:{gt:new Date(now+23*3600000),lte:new Date(now+24*3600000)}},
            select: {appointment_id:true, start_at:true}
        });
        for (const visit of visits) {
            try { await this.send(visit.appointment_id,'REMINDER',visit.start_at); }
            catch { console.warn('Appointment reminder was not delivered'); }
        }
    }

    start() {
        const tick = async () => {
            try { await this.remind(); }
            catch { console.warn('Could not check appointment reminders'); }
            setTimeout(tick, 10*60000).unref();
        };
        void tick();
    }
}
module.exports = AppointmentMail;
