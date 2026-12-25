const mongoose = require('mongoose');
const reminder = new mongoose.Schema({
    _id: {type:String, required:true},
    expiresAt: {type:Date, required:true, expires:0}
}, {collection:'appointment_reminder_claims', versionKey:false});
module.exports = mongoose.model('AppointmentReminder',reminder);
