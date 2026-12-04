
process.env.JWT_SECRET = 'psm-test-secret-only';

const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const db = require('../src/db');

function createTestToken() {
    return jwt.sign(
        { user_id: 1, role: 'Owner', name: 'Test Owner' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
    );
}

async function withServer(fn) {
    const server = app.listen(0);

    try {
        await fn('http://localhost:' + server.address().port);
    } finally {
        await new Promise((resolve, reject) => {
            server.close(error => {
                if (error) reject(error);
                else resolve();
            });
        });
    }
}

// HEALTH TEST
test('health endpoint works', () => withServer(async (base) => {
    const r = await fetch(base + '/api/health');
    const body = await r.json();

    assert.equal(r.status, 200);
    assert.equal(body.data.status, 'ok');
}));

// AUTHENTICATION TESTS
test('holidays endpoint needs login', () => withServer(async (base) => {
    const r = await fetch(base + '/api/holidays/2026');

    assert.equal(r.status, 401);
}));

test('patients endpoint needs login', () => withServer(async (base) => {
    const r = await fetch(base + '/api/patients');

    assert.equal(r.status, 401);
}));

test('dashboard endpoint needs login', () => withServer(async (base) => {
    const r = await fetch(base + '/api/dashboard/summary');

    assert.equal(r.status, 401);
}));

// HOLIDAY TESTS
test('holidays endpoint rejects invalid year', () => withServer(async (base) => {
    const token = createTestToken();

    const r = await fetch(base + '/api/holidays/1800', {
        headers: {
            Authorization: 'Bearer ' + token
        }
    });

    const body = await r.json();

    assert.equal(r.status, 400);
    assert.equal(body.success, false);
    assert.equal(body.message, 'Invalid year');
}));

test('holidays endpoint handles external API failure', () => withServer(async (base) => {
    const token = createTestToken();
    const originalFetch = global.fetch;

    global.fetch = async (url, options) => {
        if (String(url).startsWith('https://date.nager.at/')) {
            throw new Error('Simulated holiday API outage');
        }

        return originalFetch(url, options);
    };

    try {
        const r = await fetch(base + '/api/holidays/2026', {
            headers: {
                Authorization: 'Bearer ' + token
            }
        });

        const body = await r.json();

        assert.equal(r.status, 502);
        assert.equal(body.success, false);
        assert.deepEqual(body.data, []);
        assert.equal(body.message, 'Holiday service unavailable');
    } finally {
        global.fetch = originalFetch;
    }
}));

// PATIENT RECORDS VALIDATION TESTS
test('patients endpoint rejects invalid pagination', () => withServer(async (base) => {
    const token = createTestToken();

    const r = await fetch(base + '/api/patients?page=0', {
        headers: {
            Authorization: 'Bearer ' + token
        }
    });

    assert.equal(r.status, 400);
}));

test('patients endpoint rejects invalid registration date', () => withServer(async (base) => {
    const token = createTestToken();

    const r = await fetch(
        base + '/api/patients?registrationFrom=invalid-date',
        {
            headers: {
                Authorization: 'Bearer ' + token
            }
        }
    );

    assert.equal(r.status, 400);
}));
// PATIENT RECORDS LISTING TEST
test('patients endpoint includes inactive patients but excludes archived patients', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        const inactivePatient = {
            patient_id: 2,
            full_name: 'Inactive Test Patient',
            phone_number: '09179999999',
            birthday: '1990-05-10',
            address: 'Test Address',
            occupation: 'Student',
            civil_status: 'Single',
            guardian_full_name: null,
            guardian_relationship: null,
            guardian_contact_number: null,
            retention_until: null,
            is_active: 0,
            is_archived: 0,
            archived_at: null,
            created_at: '2026-01-01 10:00:00',
            updated_at: '2026-01-01 10:00:00',
            created_by: 1,
            retention_status: 'Not set',
            last_completed_visit: null
        };

        db.query = async (sql) => {
            assert.ok(sql.includes('p.is_archived = 0'));
            assert.ok(!sql.includes('p.is_active = 1'));

            if (sql.includes('SELECT COUNT(*) AS total')) {
                return [[{ total: 1 }], []];
            }

            if (sql.includes('ORDER BY p.full_name ASC')) {
                return [[inactivePatient], []];
            }

            throw new Error('Unexpected database query in patient listing test.');
        };

        try {
            const r = await fetch(base + '/api/patients', {
                headers: {
                    Authorization: 'Bearer ' + token
                }
            });

            const body = await r.json();

            assert.equal(r.status, 200);
            assert.equal(body.success, true);
            assert.equal(body.data.length, 1);
            assert.equal(body.data[0].patient_id, 2);
            assert.equal(body.data[0].status, 'Inactive');
            assert.equal(body.data[0].isActive, false);
            assert.equal(body.data[0].isArchived, false);

        } finally {
            db.query = originalQuery;
        }
    })
);
// DUPLICATE PATIENT REGISTRATION TEST
test('patient registration rejects duplicate records without inserting a new patient', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        let queryCalls = 0;
        let insertCalls = 0;

        const existingPatient = {
            patient_id: 1,
            full_name: 'Test Existing Patient',
            phone_number: '09171234567',
            birthday: '1990-05-10',
            address: 'Test Address',
            occupation: 'Student',
            civil_status: 'Single',
            guardian_full_name: null,
            guardian_relationship: null,
            guardian_contact_number: null,
            retention_until: null,
            is_active: 1,
            is_archived: 0,
            archived_at: null,
            created_at: '2026-01-01 10:00:00',
            updated_at: '2026-01-01 10:00:00',
            created_by: 1,
            last_completed_visit: null
        };

        db.query = async (sql, params) => {
            queryCalls++;

            if (sql.includes('INSERT INTO patient')) {
                insertCalls++;
                throw new Error('INSERT should not execute for duplicate patients.');
            }

            if (sql.includes('WHERE LOWER(TRIM(p.full_name))')) {
                return [[existingPatient], []];
            }

            throw new Error('Unexpected database query in duplicate test.');
        };

        try {
            const r = await fetch(base + '/api/patients', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token
                },
                body: JSON.stringify({
                    full_name: 'Test Existing Patient',
                    phone_number: '09171234567',
                    birthday: '1990-05-10'
                })
            });

            const body = await r.json();

            assert.equal(r.status, 409);
            assert.equal(body.success, false);
            assert.equal(body.existing, true);
            assert.equal(
                body.message,
                'This patient is already registered. Please check the existing patient record.'
            );
            assert.equal(body.data.patient_id, 1);
            assert.equal(queryCalls, 1);
            assert.equal(insertCalls, 0);

        } finally {
            db.query = originalQuery;
        }
    })
);
// DUPLICATE PATIENT UPDATE TEST
test('patient update rejects duplicate name and phone number', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        let updateCalls = 0;

        const existingPatient = {
            patient_id: 1,
            full_name: 'Patient One',
            phone_number: '09171111111',
            birthday: '1990-05-10',
            address: 'Old Address',
            occupation: 'Student',
            civil_status: 'Single',
            guardian_full_name: null,
            guardian_relationship: null,
            guardian_contact_number: null,
            retention_until: null,
            is_active: 1,
            is_archived: 0,
            archived_at: null,
            created_at: '2026-01-01 10:00:00',
            updated_at: '2026-01-01 10:00:00',
            created_by: 1,
            last_completed_visit: null
        };

        db.query = async (sql, params) => {
            if (sql.includes('WHERE p.patient_id = ?')) {
                return [[existingPatient], []];
            }

            if (sql.includes('patient_id <> ?')) {
                return [[{ patient_id: 2 }], []];
            }

            if (sql.includes('UPDATE patient')) {
                updateCalls++;
                return [{ affectedRows: 1 }, []];
            }

            throw new Error('Unexpected database query in update test.');
        };

        try {
            const r = await fetch(base + '/api/patients/1', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token
                },
                body: JSON.stringify({
                    full_name: 'Patient Two',
                    phone_number: '09172222222'
                })
            });

            const body = await r.json();

            assert.equal(r.status, 409);
            assert.equal(body.success, false);
            assert.equal(body.existing, true);
            assert.equal(body.duplicatePatientId, 2);
            assert.equal(updateCalls, 0);

        } finally {
            db.query = originalQuery;
        }
    })
);
// ARCHIVED PATIENT UPDATE TEST
test('archived patients cannot be edited until restored', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        let updateCalls = 0;
        let duplicateCheckCalls = 0;

        const archivedPatient = {
            patient_id: 1,
            full_name: 'Archived Patient',
            phone_number: '09171111111',
            birthday: '1990-05-10',
            address: 'Old Address',
            occupation: 'Student',
            civil_status: 'Single',
            guardian_full_name: null,
            guardian_relationship: null,
            guardian_contact_number: null,
            retention_until: null,
            is_active: 0,
            is_archived: 1,
            archived_at: '2026-12-03 10:00:00',
            created_at: '2026-01-01 10:00:00',
            updated_at: '2026-01-01 10:00:00',
            created_by: 1,
            last_completed_visit: null
        };

        db.query = async (sql, params) => {
            if (sql.includes('WHERE p.patient_id = ?')) {
                return [[archivedPatient], []];
            }

            if (sql.includes('patient_id <> ?')) {
                duplicateCheckCalls++;
            }

            if (sql.includes('UPDATE patient')) {
                updateCalls++;
            }

            throw new Error(
                'Unexpected database query in archived patient update test.'
            );
        };

        try {
            const r = await fetch(base + '/api/patients/1', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: 'Bearer ' + token
                },
                body: JSON.stringify({
                    full_name: 'Updated Patient',
                    phone_number: '09172222222'
                })
            });

            const body = await r.json();

            assert.equal(r.status, 409);
            assert.equal(body.success, false);
            assert.equal(
                body.message,
                'Archived patients must be restored before editing.'
            );
            assert.equal(updateCalls, 0);
            assert.equal(duplicateCheckCalls, 0);

        } finally {
            db.query = originalQuery;
        }
    })
);
// PATIENT ARCHIVE AND RESTORE TESTS

test('patient archive saves the previous active status', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        const patient = {
            patient_id: 1,
            full_name: 'Test Patient',
            phone_number: '09171234567',
            is_active: 1,
            previous_is_active: null,
            is_archived: 0,
            archived_at: null
        };

        let updateCalls = 0;

        db.query = async (sql, params) => {
            if (sql.includes('UPDATE patient')) {
                updateCalls++;

                assert.deepEqual(params, [1]);
                assert.ok(sql.includes('previous_is_active = is_active'));

                patient.previous_is_active = patient.is_active;
                patient.is_active = 0;
                patient.is_archived = 1;
                patient.archived_at = '2026-12-03 10:00:00';

                return [{ affectedRows: 1 }, []];
            }

            if (sql.includes('WHERE p.patient_id = ?')) {
                return [[{ ...patient }], []];
            }

            throw new Error('Unexpected database query in archive test.');
        };

        try {
            const r = await fetch(base + '/api/patients/1/archive', {
                method: 'PATCH',
                headers: {
                    Authorization: 'Bearer ' + token
                }
            });

            const body = await r.json();

            assert.equal(r.status, 200);
            assert.equal(body.success, true);
            assert.equal(body.message, 'Patient archived successfully.');
            assert.equal(patient.previous_is_active, 1);
            assert.equal(patient.is_active, 0);
            assert.equal(patient.is_archived, 1);
            assert.equal(updateCalls, 1);

        } finally {
            db.query = originalQuery;
        }
    })
);

test('restoring a previously active patient makes the patient active again', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        const patient = {
            patient_id: 1,
            full_name: 'Test Patient',
            phone_number: '09171234567',
            is_active: 0,
            previous_is_active: 1,
            is_archived: 1,
            archived_at: '2026-12-03 10:00:00'
        };

        let updateCalls = 0;

        db.query = async (sql, params) => {
            if (sql.includes('UPDATE patient')) {
                updateCalls++;

                assert.deepEqual(params, [1]);
                assert.ok(sql.includes('COALESCE(previous_is_active, 0)'));

                patient.is_active = patient.previous_is_active ?? 0;
                patient.previous_is_active = null;
                patient.is_archived = 0;
                patient.archived_at = null;

                return [{ affectedRows: 1 }, []];
            }

            if (sql.includes('WHERE p.patient_id = ?')) {
                return [[{ ...patient }], []];
            }

            throw new Error('Unexpected database query in restore test.');
        };

        try {
            const r = await fetch(base + '/api/patients/1/restore', {
                method: 'PATCH',
                headers: {
                    Authorization: 'Bearer ' + token
                }
            });

            const body = await r.json();

            assert.equal(r.status, 200);
            assert.equal(body.success, true);
            assert.equal(body.message, 'Patient restored successfully.');
            assert.equal(patient.is_active, 1);
            assert.equal(patient.previous_is_active, null);
            assert.equal(patient.is_archived, 0);
            assert.equal(patient.archived_at, null);
            assert.equal(updateCalls, 1);

        } finally {
            db.query = originalQuery;
        }
    })
);

test('restoring a previously inactive patient keeps the patient inactive', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        const patient = {
            patient_id: 1,
            full_name: 'Test Patient',
            phone_number: '09171234567',
            is_active: 0,
            previous_is_active: 0,
            is_archived: 1,
            archived_at: '2026-12-03 10:00:00'
        };

        db.query = async (sql, params) => {
            if (sql.includes('UPDATE patient')) {
                assert.deepEqual(params, [1]);

                patient.is_active = patient.previous_is_active ?? 0;
                patient.previous_is_active = null;
                patient.is_archived = 0;
                patient.archived_at = null;

                return [{ affectedRows: 1 }, []];
            }

            if (sql.includes('WHERE p.patient_id = ?')) {
                return [[{ ...patient }], []];
            }

            throw new Error('Unexpected database query in inactive restore test.');
        };

        try {
            const r = await fetch(base + '/api/patients/1/restore', {
                method: 'PATCH',
                headers: {
                    Authorization: 'Bearer ' + token
                }
            });

            const body = await r.json();

            assert.equal(r.status, 200);
            assert.equal(body.success, true);
            assert.equal(patient.is_active, 0);
            assert.equal(patient.previous_is_active, null);
            assert.equal(patient.is_archived, 0);

        } finally {
            db.query = originalQuery;
        }
    })
);

test('restoring a legacy archived patient without previous status keeps it inactive', () =>
    withServer(async (base) => {
        const token = createTestToken();
        const originalQuery = db.query;

        const patient = {
            patient_id: 1,
            full_name: 'Legacy Patient',
            phone_number: '09171234567',
            is_active: 0,
            previous_is_active: null,
            is_archived: 1,
            archived_at: '2026-12-03 10:00:00'
        };

        db.query = async (sql, params) => {
            if (sql.includes('UPDATE patient')) {
                assert.deepEqual(params, [1]);

                patient.is_active = patient.previous_is_active ?? 0;
                patient.previous_is_active = null;
                patient.is_archived = 0;
                patient.archived_at = null;

                return [{ affectedRows: 1 }, []];
            }

            if (sql.includes('WHERE p.patient_id = ?')) {
                return [[{ ...patient }], []];
            }

            throw new Error('Unexpected database query in legacy restore test.');
        };

        try {
            const r = await fetch(base + '/api/patients/1/restore', {
                method: 'PATCH',
                headers: {
                    Authorization: 'Bearer ' + token
                }
            });

            const body = await r.json();

            assert.equal(r.status, 200);
            assert.equal(body.success, true);
            assert.equal(patient.is_active, 0);
            assert.equal(patient.previous_is_active, null);
            assert.equal(patient.is_archived, 0);

        } finally {
            db.query = originalQuery;
        }
    })
);
