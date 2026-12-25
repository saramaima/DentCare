'use strict';

const { actor, operation, facts, record } = require('../services/activityLog.service');
const observed = Symbol('activityLogObserved');

function createActivityLog({ write, verifyToken }) {
    if (typeof write !== 'function' || typeof verifyToken !== 'function') {
        throw new TypeError('Provide an activity writer and a token verifier');
    }
    const warn = () => console.warn('Activity log unavailable');

    function observe(req, res, publicAuth) {
        const op = operation(req.method, req.originalUrl);
        if (!op || op.publicAuth !== publicAuth || res[observed]) return;
        const authenticated = publicAuth ? null : actor(req.user);
        if (!publicAuth && !authenticated) return;
        res[observed] = true;
        let captured;
        const json = res.json;
        // Preserve Express's synchronous return value. Do not retain the body.
        res.json = function activityJson(body) {
            if (this.statusCode >= 200 && this.statusCode < 300) {
                try {
                    captured = facts(op, body?.data, verifyToken);
                } catch {
                    warn();
                }
            }
            return json.call(this, body);
        };
        // Logging is best effort. A failed write must not undo a business operation.
        res.once('finish', () => {
            try {
                const item = record(op, authenticated, captured, res.statusCode);
                if (item) Promise.resolve(write(item)).catch(warn);
            } catch {
                warn();
            }
        });
    }

    return {
        auth(req, res, next) {
            observe(req, res, true);
            return next();
        },
        afterActiveAccount(checkAccount) {
            return (req, res, next) => checkAccount(req, res, error => {
                if (error) return next(error);
                observe(req, res, false);
                return next();
            });
        }
    };
}

module.exports = createActivityLog;
