const express = require('express');
const controller = require('../controllers/academic.controller');
const proactive = require('../controllers/proactive.controller');

const router = express.Router();

router.get('/system/status', controller.getSystemStatus);

router.get('/simulation', controller.getSimulation);
router.post('/simulation/advance', controller.advanceSimulation);
router.post('/simulation/next-event', controller.nextSimulationEvent);
router.post('/simulation/reset', controller.resetSimulation);
router.post('/simulation/prepare-demo', controller.prepareDemo);

router.get('/classes', controller.listClasses);
router.get('/classes/:classId/dashboard', controller.getDashboard);
router.get('/classes/:classId/clusters', controller.getClusters);
router.get('/students/:studentId/profile', controller.getStudentProfile);
router.patch('/students/:studentId/subjects/:subjectId', controller.updateSubject);
router.get('/students/:studentId/notifications/preview', controller.previewNotifications);
router.get('/notifications', controller.listNotifications);
router.post('/notifications', controller.generateNotification);
router.post('/notifications/:notificationId/review', controller.reviewNotification);
router.get('/reviews', controller.listReviews);

router.get('/students/:studentId/ava-weekly', controller.getStudentAvaWeekly);
router.get('/classes/:classId/ava-overview', controller.getClassAvaOverview);
router.get('/ava/events', controller.listAvaEvents);
router.get('/ava/events/demo-csv', controller.demoCsv);
router.post('/ava/events/import', controller.importAvaEvents);

// v7 — proatividade em níveis, IA e apoio ao aluno
router.get('/policy', proactive.getPolicy);
router.get('/settings', proactive.getSettings);
router.patch('/settings', proactive.updateSettings);
router.post('/notifications/review-batch', proactive.reviewBatch);
router.post('/notifications/:notificationId/draft', proactive.draftNotification);
router.get('/outbox', proactive.getOutbox);
router.get('/tutor-digest', proactive.tutorDigestPreview);
router.patch('/students/:studentId/preferences', proactive.updatePreferences);
router.get('/students/:studentId/portal', proactive.getPortal);
router.post('/students/:studentId/assistant', proactive.askAssistant);
router.get('/classes/:classId/study-groups', proactive.getStudyGroups);
router.get('/ai/risk', proactive.getRiskModel);
router.get('/ai/acceptance', proactive.getAcceptanceModel);
router.get('/impact', proactive.getImpact);
router.post('/demo/simulate-reviews', proactive.simulateReviews);

module.exports = router;
