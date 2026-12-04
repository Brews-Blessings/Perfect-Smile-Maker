
const router = require('express').Router();
const db = require('../db');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// GET /api/services — retrieve all services
router.get('/', authenticateToken, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT
        service_id AS id,
        service_name AS name,
        is_active
      FROM service
      ORDER BY service_id ASC
    `);

    res.status(200).json({
      success: true,
      message: 'Services retrieved successfully.',
      data: rows
    });
  } catch (error) {
    console.error('Service retrieval error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to retrieve services.'
    });
  }
});

// POST /api/services — add a service (Owner only)
router.post('/', authenticateToken, authorizeRoles('owner'), async (req, res) => {
  try {
    const { name } = req.body;

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Service name is required.'
      });
    }

    const serviceName = name.trim();

    const [existing] = await db.query(
      'SELECT service_id FROM service WHERE LOWER(service_name) = LOWER(?)',
      [serviceName]
    );

    if (existing.length) {
      return res.status(409).json({
        success: false,
        message: 'Service already exists.'
      });
    }

    const [result] = await db.query(
      'INSERT INTO service (service_name) VALUES (?)',
      [serviceName]
    );

    res.status(201).json({
      success: true,
      message: 'Service added successfully.',
      data: {
        id: result.insertId,
        name: serviceName,
        is_active: 1
      }
    });
  } catch (error) {
    console.error('Service creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to add service.'
    });
  }
});

// PUT /api/services/:id — edit a service (Owner only)
router.put('/:id', authenticateToken, authorizeRoles('owner'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name } = req.body;

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID.'
      });
    }

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Service name is required.'
      });
    }

    const serviceName = name.trim();

    const [existing] = await db.query(
      `SELECT service_id FROM service
       WHERE LOWER(service_name) = LOWER(?) AND service_id <> ?`,
      [serviceName, id]
    );

    if (existing.length) {
      return res.status(409).json({
        success: false,
        message: 'Service already exists.'
      });
    }

    const [result] = await db.query(
      'UPDATE service SET service_name = ? WHERE service_id = ?',
      [serviceName, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Service not found.'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Service updated successfully.',
      data: { id, name: serviceName }
    });
  } catch (error) {
    console.error('Service update error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to update service.'
    });
  }
});

// PATCH /api/services/:id/status — activate/deactivate (Owner only)
router.patch('/:id/status', authenticateToken, authorizeRoles('owner'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { active } = req.body;

    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID.'
      });
    }

    if (typeof active !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: 'Active status must be true or false.'
      });
    }

    const [result] = await db.query(
      'UPDATE service SET is_active = ? WHERE service_id = ?',
      [active ? 1 : 0, id]
    );

    if (!result.affectedRows) {
      return res.status(404).json({
        success: false,
        message: 'Service not found.'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Service status updated successfully.',
      data: { id, is_active: active ? 1 : 0 }
    });
  } catch (error) {
    console.error('Service status update error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to update service status.'
    });
  }
});

module.exports = router;
