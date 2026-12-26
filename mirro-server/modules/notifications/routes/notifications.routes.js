const express = require('express');
const notificationsController = require('../controllers/notifications.controller');
const { requireAuth } = require('../../auth/middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

router.get('/stream', notificationsController.streamNotifications);
router.get('/unread-count', notificationsController.getUnreadCount);
router.get('/', notificationsController.listNotifications);
router.post('/read-all', notificationsController.markAllRead);
router.patch('/:notificationId/read', notificationsController.markRead);

module.exports = router;
