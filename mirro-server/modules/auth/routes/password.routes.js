const express = require('express');
const passwordController = require('../controllers/password.controller');
const { requireAuth } = require('../middleware/auth.middleware');

const router = express.Router();

// Public password reset endpoints
router.post('/forgot-password', passwordController.forgotPassword);
router.post('/verify-reset-token', passwordController.verifyResetToken);
router.post('/reset-password', passwordController.resetPassword);

// Protected password change endpoint
router.post('/change-password', requireAuth, passwordController.changePassword);

module.exports = router;
