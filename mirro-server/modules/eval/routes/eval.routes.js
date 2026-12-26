const express = require('express');
const evalController = require('../controllers/eval.controller');
const { requireAuth } = require('../../auth/middleware/auth.middleware');

const evalSessionRoutes = express.Router();
evalSessionRoutes.post('/session', evalController.createSession);

const evalObjectsRoutes = express.Router();
evalObjectsRoutes.get('/:boardId/objects', requireAuth, evalController.listObjects);
evalObjectsRoutes.post('/:boardId/objects', requireAuth, evalController.createObject);
evalObjectsRoutes.patch('/:boardId/objects/:id', requireAuth, evalController.updateObject);

module.exports = {
  evalSessionRoutes,
  evalObjectsRoutes,
};
