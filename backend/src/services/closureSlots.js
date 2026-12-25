'use strict';

const STEP = 5 * 60 * 1000;
const LIMIT = 3;
const overlaps = (a, b) => a.startAt < b.endAt && b.startAt < a.endAt;
const interval = row => ({ startAt: row.start_at, endAt: row.end_at });
const duration = row => row.end_at - row.start_at;

// Allocate one primary time to each visit before offering additional choices.
// Options are suggestions only. No slots are reserved by a preview.
function suggest(affected, shifts, commonBusy, patientBusy, now) {
    const primary = [];
    const plans = affected.map(row => {
        const length = duration(row);
        if (!(length > 0)) throw new Error('Invalid appointment duration');
        const busy = [...commonBusy, ...(patientBusy.get(row.patient_id) || [])]
            .sort((a, b) => a.startAt - b.startAt);
        const candidates = [];
        let i = 0;
        for (const shift of shifts) {
            let t = Math.ceil(Math.max(+shift.startAt, +now + 1) / STEP) * STEP;
            while (t + length <= +shift.endAt) {
                while (busy[i] && +busy[i].endAt <= t) i++;
                if (busy[i] && +busy[i].startAt < t + length) {
                    t = Math.ceil(+busy[i].endAt / STEP) * STEP;
                    continue;
                }
                candidates.push(t);
                t += STEP;
            }
        }
        candidates.sort((x, y) =>
            Math.abs(x - row.start_at) - Math.abs(y - row.start_at) || x - y
        );
        return { row, length, candidates, alternatives: [] };
    });
    // Prioritize visits with fewer available times. A manual plan can still
    // succeed if the greedy assignment leaves a visit without a default.
    const ordered = [...plans].sort((a, b) =>
        a.candidates.length - b.candidates.length || b.length - a.length
    );
    for (const plan of ordered) {
        for (const t of plan.candidates) {
            const slot = { startAt: new Date(t), endAt: new Date(t + plan.length) };
            if (primary.some(other => overlaps(slot, other))) continue;
            primary.push(slot);
            plan.alternatives.push(slot);
            break;
        }
    }
    return plans.map(({ row, length, candidates, alternatives }) => {
        const suggested = alternatives[0] || null;
        for (const t of candidates) {
            if (alternatives.length >= LIMIT) break;
            const slot = { startAt: new Date(t), endAt: new Date(t + length) };
            if (!alternatives.some(other => overlaps(slot, other))) alternatives.push(slot);
        }
        return {
            appointment: {
                appointmentId: row.appointment_id,
                patientId: row.patient_id,
                serviceId: row.service_id,
                startAt: row.start_at,
                endAt: row.end_at
            },
            suggested, alternatives
        };
    });
}

module.exports = { suggest, overlaps, interval, duration };
