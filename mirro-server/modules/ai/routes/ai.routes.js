const express = require('express');
const aiController = require('../controllers/ai.controller');
const { requireAuth } = require('../../auth/middleware/auth.middleware');

const router = express.Router();

router.use(requireAuth);

router.post('/:boardId/ai/jobs', aiController.createJob);
router.get('/:boardId/ai/jobs', aiController.listJobs);
router.get('/:boardId/ai/jobs/:jobId', aiController.getJob);
router.post('/:boardId/ai/jobs/:jobId/cancel', aiController.cancelJob);
router.post('/:boardId/ai/jobs/:jobId/applied', aiController.markApplied);
router.post('/:boardId/ai/jobs/:jobId/undo', aiController.undoJob);

module.exports = router;
