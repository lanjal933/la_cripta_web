const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const auth = require('../middleware/auth');


// Get notifications
router.get('/notifications', auth, async (req, res) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(notifications);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Mark notification as read
router.put('/notifications/:id/read', auth, async (req, res) => {
  try {
    const notification = await prisma.notification.update({
      where: { 
        id: req.params.id,
        userId: req.user.id 
      },
      data: { isRead: true }
    });
    res.json(notification);
  } catch (error) {
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Delete notification
router.delete('/notifications/:id', auth, async (req, res) => {
  try {
    await prisma.notification.delete({
      where: { 
        id: req.params.id,
        userId: req.user.id 
      }
    });
    res.json({ message: 'Notification deleted' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// ─── Reseña de la página (llega al panel ADMIN) ───
const REVIEW_FIELDS = ['opinion', 'impression', 'improve'];
const REVIEW_SELECT = { opinion: true, impression: true, improve: true, updatedAt: true };

router.get('/review', auth, async (req, res, next) => {
  try {
    res.json({ review: await prisma.review.findUnique({ where: { userId: req.user.id }, select: REVIEW_SELECT }) });
  } catch (error) { next(error); }
});

router.put('/review', auth, async (req, res, next) => {
  try {
    const data = Object.fromEntries(REVIEW_FIELDS.map((k) => [k, typeof req.body?.[k] === 'string' ? req.body[k].trim().slice(0, 1000) : '']));
    if (!REVIEW_FIELDS.some((k) => data[k])) return res.status(400).json({ error: 'Contestá al menos una pregunta.' });
    const review = await prisma.review.upsert({
      where: { userId: req.user.id }, create: { userId: req.user.id, ...data }, update: data, select: REVIEW_SELECT
    });
    res.json({ review });
  } catch (error) { next(error); }
});

module.exports = router;
