
const { DateTime } = require('luxon');
const AppError = require('./appError');

const CLINIC_TIME_ZONE = 'Asia/Gaza';

const clinicDateTimeToUTC = (date, time) => {

    const value = DateTime.fromISO(
        `${date}T${time}`,
        { zone: CLINIC_TIME_ZONE }
    );

    if (
        !value.isValid ||
        value.toFormat('yyyy-MM-dd HH:mm') !==
            `${date} ${time}` ||
        value.getPossibleOffsets().length !== 1
    ) {
        throw new AppError(
            'Invalid or ambiguous clinic date and time',
            400
        );
    }

    return value.toUTC().toJSDate();
};

const getClinicToday = () => {
    return DateTime.now()
        .setZone(CLINIC_TIME_ZONE)
        .toISODate();
};

module.exports = {
    CLINIC_TIME_ZONE,
    clinicDateTimeToUTC,
    getClinicToday
};
